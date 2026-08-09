#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const targetRoot = resolve(process.argv[2] || ".");

async function requireText(relative, fragments) {
    const path = resolve(targetRoot, relative);
    const source = await readFile(path, "utf8");
    for (const fragment of fragments) {
        if (!source.includes(fragment)) throw new Error(`${relative} 缺少适配标记：${fragment}`);
    }
}

await requireText("web/src/services/api/image.ts", [
    "@/services/ccgo-image-adapter",
    "resolveCcgoImageModelScript(requestConfig.baseUrl",
    "resolveCcgoProxyBaseUrl(channel.baseUrl)",
    "filterCcgoFetchedModelNames(channel, models)",
]);
await requireText("web/src/services/ccgo-image-adapter.ts", ["ccgo-image-adapter:v3", "/images/generations/async", "/images/edits/async"]);
await requireText("web/src/services/ccgo-initial-config.ts", ["createCcgoInitialConfig", "shouldInitializeCcgoConfig", "ccgo-adobe", "ccgo-azure", "ccgo-gemini"]);
await requireText("web/src/stores/use-config-store.ts", [
    "@/services/ccgo-initial-config",
    "config: createCcgoInitialConfig(defaultConfig)",
    "const shouldInitializeCcgo = shouldInitializeCcgoConfig(persistedConfig)",
    "if (!shouldInitializeCcgo && !Array.isArray(persistedConfig.channels))",
]);
await requireText("web/vite.config.ts", ["ccgoProxyPlugin()"]);
await requireText("web/ccgo-vite-proxy.ts", ["/ccgo-api", "/ccgo-club-api"]);
await requireText("nginx.conf", ["# ccgo-adapter:start", "proxy_read_timeout 1800s"]);
await requireText("ccgo-infinite-canvas-user-config.json", ["ccgo-image-adapter:v3"]);

for (const relative of ["vercel.json", "web/vercel.json"]) {
    const config = JSON.parse(await readFile(resolve(targetRoot, relative), "utf8"));
    const sources = new Set((config.rewrites || []).map((rule) => rule.source));
    if (!sources.has("/ccgo-api/:path*") || !sources.has("/ccgo-club-api/:path*")) throw new Error(`${relative} 缺少 ccgo 代理规则。`);
}

console.log(`适配安装检查通过：${targetRoot}`);
