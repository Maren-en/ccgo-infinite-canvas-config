import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const originalStoreImport = 'import { buildApiUrl, resolveModelRequestConfig, resolveModelScript, type AiConfig, type ModelChannel } from "@/stores/use-config-store";';
const currentStoreImport = originalStoreImport.replace("resolveModelScript,", "resolveModelScript, withLocalProxy,");

async function fixture(storeImport = originalStoreImport) {
    const target = await mkdtemp(resolve(tmpdir(), "ccgo-adapter-"));
    await mkdir(resolve(target, "web/src/services/api"), { recursive: true });
    await mkdir(resolve(target, "web/src/stores"), { recursive: true });
    await writeFile(resolve(target, "VERSION"), "v0.15.1\n");
    await writeFile(
        resolve(target, "web/src/services/api/image.ts"),
        `${storeImport}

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
        resolve(target, "web/src/stores/use-config-store.ts"),
        `import i18n from "@/i18n";

export const defaultConfig = {};

export const useConfigStore = create(
    persist(
        () => ({
            config: defaultConfig,
        }),
        {
            merge: (persisted) => {
                const persistedConfig = persisted.config || {};
                const config = { ...defaultConfig, ...persistedConfig };
                if (!Array.isArray(persistedConfig.channels)) config.channels = [];
                return { config };
            },
        },
    ),
);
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
        const configStore = await readFile(resolve(target, "web/src/stores/use-config-store.ts"), "utf8");
        const initialConfig = await readFile(resolve(target, "web/src/services/ccgo-initial-config.ts"), "utf8");
        assert.equal(image.match(/@\/services\/ccgo-image-adapter/g)?.length, 1);
        assert.equal(image.match(/resolveCcgoImageModelScript/g)?.length, 3);
        assert.equal(configStore.match(/@\/services\/ccgo-initial-config/g)?.length, 1);
        assert.equal(configStore.includes("config: createCcgoInitialConfig(defaultConfig)"), true);
        assert.equal(configStore.includes("const shouldInitializeCcgo = shouldInitializeCcgoConfig(persistedConfig)"), true);
        assert.equal(configStore.includes("if (!shouldInitializeCcgo && !Array.isArray(persistedConfig.channels))"), true);
        assert.equal(initialConfig.includes("ccgo-adobe"), true);
        assert.equal(initialConfig.includes("ccgo-azure"), true);
        assert.equal(initialConfig.includes("ccgo-gemini"), true);
        assert.equal(JSON.parse(await readFile(userConfigPath, "utf8")).config.channels[0].apiKey, "local-test-secret");

        execFileSync(process.execPath, [resolve(root, "scripts/uninstall.mjs"), target]);
        const restored = await readFile(resolve(target, "web/src/services/api/image.ts"), "utf8");
        const restoredConfigStore = await readFile(resolve(target, "web/src/stores/use-config-store.ts"), "utf8");
        assert.equal(restored.includes("ccgo-image-adapter"), false);
        assert.equal(restored.match(/const script = resolveModelScript/g)?.length, 2);
        assert.equal(restoredConfigStore.includes("ccgo-initial-config"), false);
        assert.equal(restoredConfigStore.includes("config: defaultConfig"), true);
        assert.equal(restoredConfigStore.includes("if (!Array.isArray(persistedConfig.channels)) config.channels = []"), true);
        await assert.rejects(readFile(resolve(target, "web/src/services/ccgo-initial-config.ts"), "utf8"), (error) => error?.code === "ENOENT");
        assert.equal(JSON.parse(await readFile(userConfigPath, "utf8")).config.channels[0].apiKey, "local-test-secret");
    } finally {
        await rm(target, { recursive: true, force: true });
    }
});

test("public config passes the security and model checks", () => {
    execFileSync(process.execPath, [resolve(root, "scripts/check-config.mjs")], { stdio: "pipe" });
});

test("new upstream imports survive installation, repeated installation and uninstall", async () => {
    for (const storeImport of [
        currentStoreImport,
        `import {
    type ModelChannel, withLocalProxy, resolveModelScript,
    type AiConfig, buildApiUrl, resolveModelRequestConfig,
} from '@/stores/use-config-store';`,
    ]) {
        const target = await fixture(storeImport);
        try {
            const imagePath = resolve(target, "web/src/services/api/image.ts");
            const before = await readFile(imagePath, "utf8");
            execFileSync(process.execPath, [resolve(root, "scripts/install.mjs"), target]);
            execFileSync(process.execPath, [resolve(root, "scripts/check.mjs"), target]);
            const installed = await readFile(imagePath, "utf8");
            assert.ok(installed.includes(storeImport));
            assert.equal(installed.match(/@\/services\/ccgo-image-adapter/g)?.length, 1);
            execFileSync(process.execPath, [resolve(root, "scripts/install.mjs"), target]);
            assert.equal(await readFile(imagePath, "utf8"), installed);
            execFileSync(process.execPath, [resolve(root, "scripts/uninstall.mjs"), target]);
            assert.equal(await readFile(imagePath, "utf8"), before);
        } finally {
            await rm(target, { recursive: true, force: true });
        }
    }
});

async function snapshot(directory) {
    const files = {};
    for (const entry of await readdir(directory, { withFileTypes: true })) {
        const file = resolve(directory, entry.name);
        files[entry.name] = entry.isDirectory() ? await snapshot(file) : (await readFile(file)).toString("base64");
    }
    return files;
}

test("changed or ambiguous hooks fail before writing any target files", async () => {
    for (const [storeImport, breakHook] of [
        [currentStoreImport.replace("resolveModelScript,", ""), false],
        [currentStoreImport.replace("resolveModelScript,", "resolveModelScript as renamedScript,"), false],
        [`${currentStoreImport}\nimport { anotherBinding } from "@/stores/use-config-store";`, false],
        [currentStoreImport, true],
    ]) {
        const target = await fixture(storeImport);
        try {
            if (breakHook) {
                const imagePath = resolve(target, "web/src/services/api/image.ts");
                const image = await readFile(imagePath, "utf8");
                await writeFile(imagePath, image.replace("const script = resolveModelScript(config, config.model || config.imageModel);", "const script = changedUpstreamHook(config);"));
            }
            const before = await snapshot(target);
            const result = spawnSync(process.execPath, [resolve(root, "scripts/install.mjs"), target], { encoding: "utf8" });
            assert.equal(result.status, 1);
            assert.match(result.stderr, breakHook ? /文生图\/改图脚本 接入点状态异常/ : /image.ts 的配置导入入口已变化/);
            assert.deepEqual(await snapshot(target), before);
        } finally {
            await rm(target, { recursive: true, force: true });
        }
    }
});
