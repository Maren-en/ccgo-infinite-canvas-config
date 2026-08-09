#!/usr/bin/env node

import { readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const targetRoot = resolve(process.argv[2] || ".");

async function update(path, transform, optional = false) {
    let before;
    try {
        before = await readFile(path, "utf8");
    } catch (error) {
        if (optional && error?.code === "ENOENT") return;
        throw error;
    }
    const after = transform(before);
    if (after !== before) await writeFile(path, after);
}

await update(resolve(targetRoot, "web/src/services/api/image.ts"), (source) => {
    source = source.replace(
        'import { filterCcgoFetchedModelNames, isCcgoImageBaseUrl, resolveCcgoImageModelScript, resolveCcgoProxyBaseUrl } from "@/services/ccgo-image-adapter"; // ccgo-adapter\n',
        "",
    );
    source = source.replaceAll(
        "const script = resolveCcgoImageModelScript(requestConfig.baseUrl, resolveModelScript(config, config.model || config.imageModel));",
        "const script = resolveModelScript(config, config.model || config.imageModel);",
    );
    source = source.replace(
        `export async function fetchChannelModels(channel: ModelChannel) {
    const models = await fetchImageModels({ baseUrl: resolveCcgoProxyBaseUrl(channel.baseUrl), apiKey: channel.apiKey, apiFormat: channel.apiFormat });
    return isCcgoImageBaseUrl(channel.baseUrl) ? filterCcgoFetchedModelNames(channel, models) : models;
}`,
        `export async function fetchChannelModels(channel: ModelChannel) {
    return fetchImageModels({ baseUrl: channel.baseUrl, apiKey: channel.apiKey, apiFormat: channel.apiFormat });
}`,
    );
    return source;
});

await update(resolve(targetRoot, "web/src/stores/use-config-store.ts"), (source) =>
    source
        .replace('import { createCcgoInitialConfig, shouldInitializeCcgoConfig } from "@/services/ccgo-initial-config"; // ccgo-adapter\n', "")
        .replace("            config: createCcgoInitialConfig(defaultConfig),", "            config: defaultConfig,")
        .replace(
            "                const baseConfig = { ...defaultConfig, ...persistedConfig };\n                const shouldInitializeCcgo = shouldInitializeCcgoConfig(persistedConfig);\n                const config = shouldInitializeCcgo ? createCcgoInitialConfig(baseConfig) : baseConfig;\n                if (!shouldInitializeCcgo && !Array.isArray(persistedConfig.channels)) config.channels = [];",
            "                const config = { ...defaultConfig, ...persistedConfig };\n                if (!Array.isArray(persistedConfig.channels)) config.channels = [];",
        )
        .replace(
            "                const baseConfig = { ...defaultConfig, ...persistedConfig };\n                const config = shouldInitializeCcgoConfig(persistedConfig) ? createCcgoInitialConfig(baseConfig) : baseConfig;",
            "                const config = { ...defaultConfig, ...persistedConfig };",
        ),
);

await update(resolve(targetRoot, "web/vite.config.ts"), (source) =>
    source
        .replace('import { ccgoProxyPlugin } from "./ccgo-vite-proxy"; // ccgo-adapter\n', "")
        .replace(/,\s*ccgoProxyPlugin\(\)(?=\s*\])/, ""),
);

await update(
    resolve(targetRoot, "nginx.conf"),
    (source) => source.replace(/\n    # ccgo-adapter:start[\s\S]*?    # ccgo-adapter:end\n/, "\n"),
    true,
);

for (const file of ["vercel.json", "web/vercel.json"]) {
    const path = resolve(targetRoot, file);
    await update(
        path,
        (source) => {
            const config = JSON.parse(source);
            if (Array.isArray(config.rewrites)) {
                config.rewrites = config.rewrites.filter((rule) => !["/ccgo-api/:path*", "/ccgo-club-api/:path*"].includes(rule?.source));
            }
            return `${JSON.stringify(config, null, 2)}\n`;
        },
        true,
    );
}

await rm(resolve(targetRoot, "web/src/services/ccgo-image-adapter.ts"), { force: true });
await rm(resolve(targetRoot, "web/src/services/ccgo-initial-config.ts"), { force: true });
await rm(resolve(targetRoot, "web/ccgo-vite-proxy.ts"), { force: true });
await rm(resolve(targetRoot, ".ccgo-adapter"), { recursive: true, force: true });

console.log("ccgo 适配代码已卸载。用户配置 JSON 被保留，避免误删用户可能填写过的本地配置。");
