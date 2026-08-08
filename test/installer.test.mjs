import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function fixture() {
    const target = await mkdtemp(resolve(tmpdir(), "ccgo-adapter-"));
    await mkdir(resolve(target, "web/src/services/api"), { recursive: true });
    await writeFile(resolve(target, "VERSION"), "v0.15.1\n");
    await writeFile(
        resolve(target, "web/src/services/api/image.ts"),
        `import { buildApiUrl, resolveModelRequestConfig, resolveModelScript, type AiConfig, type ModelChannel } from "@/stores/use-config-store";

export async function requestGeneration(config: AiConfig) {
    const requestConfig = resolveModelRequestConfig(config, config.model || config.imageModel);
    const script = resolveModelScript(config, config.model || config.imageModel);
    return { requestConfig, script };
}

export async function requestEdit(config: AiConfig) {
    const requestConfig = resolveModelRequestConfig(config, config.model || config.imageModel);
    const script = resolveModelScript(config, config.model || config.imageModel);
    return { requestConfig, script };
}

export async function fetchChannelModels(channel: ModelChannel) {
    return fetchImageModels({ baseUrl: channel.baseUrl, apiKey: channel.apiKey, apiFormat: channel.apiFormat });
}
`,
    );
    await writeFile(
        resolve(target, "web/vite.config.ts"),
        `import { defineConfig, type Plugin } from "vite";
export default defineConfig({
    plugins: [react(), localPluginsManifest()],
});
`,
    );
    await writeFile(
        resolve(target, "nginx.conf"),
        `server {
    listen 3000;
    index index.html;
    location / {}
}
`,
    );
    const vercel = `${JSON.stringify({ rewrites: [{ source: "/(.*)", destination: "/index.html" }] }, null, 2)}\n`;
    await writeFile(resolve(target, "vercel.json"), vercel);
    await writeFile(resolve(target, "web/vercel.json"), vercel);
    return target;
}

test("installer is idempotent and uninstall removes only adapter hooks", async () => {
    const target = await fixture();
    try {
        execFileSync(process.execPath, [resolve(root, "scripts/install.mjs"), target]);
        execFileSync(process.execPath, [resolve(root, "scripts/check.mjs"), target]);

        const userConfigPath = resolve(target, "ccgo-infinite-canvas-user-config.json");
        const userConfig = JSON.parse(await readFile(userConfigPath, "utf8"));
        userConfig.config.channels[0].apiKey = "local-test-secret";
        await writeFile(userConfigPath, `${JSON.stringify(userConfig, null, 2)}\n`);
        execFileSync(process.execPath, [resolve(root, "scripts/install.mjs"), target]);

        const image = await readFile(resolve(target, "web/src/services/api/image.ts"), "utf8");
        assert.equal(image.match(/@\/services\/ccgo-image-adapter/g)?.length, 1);
        assert.equal(image.match(/resolveCcgoImageModelScript/g)?.length, 3);
        assert.equal(JSON.parse(await readFile(userConfigPath, "utf8")).config.channels[0].apiKey, "local-test-secret");

        execFileSync(process.execPath, [resolve(root, "scripts/uninstall.mjs"), target]);
        const restored = await readFile(resolve(target, "web/src/services/api/image.ts"), "utf8");
        assert.equal(restored.includes("ccgo-image-adapter"), false);
        assert.equal(restored.match(/const script = resolveModelScript/g)?.length, 2);
        assert.equal(JSON.parse(await readFile(userConfigPath, "utf8")).config.channels[0].apiKey, "local-test-secret");
    } finally {
        await rm(target, { recursive: true, force: true });
    }
});

test("public config passes the security and model checks", () => {
    execFileSync(process.execPath, [resolve(root, "scripts/check-config.mjs")], { stdio: "pipe" });
});
