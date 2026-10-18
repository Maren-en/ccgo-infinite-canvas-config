#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const adapterRoot = resolve(scriptDir, "..");
const targetRoot = resolve(process.argv[2] || ".");
const changed = [];

const paths = {
    imageApi: resolve(targetRoot, "web/src/services/api/image.ts"),
    imageAdapter: resolve(targetRoot, "web/src/services/ccgo-image-adapter.ts"),
    initialConfig: resolve(targetRoot, "web/src/services/ccgo-initial-config.ts"),
    configStore: resolve(targetRoot, "web/src/stores/use-config-store.ts"),
    viteConfig: resolve(targetRoot, "web/vite.config.ts"),
    viteProxy: resolve(targetRoot, "web/ccgo-vite-proxy.ts"),
    nginx: resolve(targetRoot, "nginx.conf"),
    rootVercel: resolve(targetRoot, "vercel.json"),
    webVercel: resolve(targetRoot, "web/vercel.json"),
    userConfig: resolve(targetRoot, "ccgo-infinite-canvas-user-config.json"),
    manifest: resolve(targetRoot, ".ccgo-adapter/manifest.json"),
};

async function read(path) {
    try {
        return await readFile(path, "utf8");
    } catch (error) {
        if (error?.code === "ENOENT") throw new Error(`找不到 Infinite Canvas 文件：${path}`);
        throw error;
    }
}

async function writeChanged(path, before, after) {
    if (before !== after) {
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, after);
        changed.push(path);
    }
}

async function optionalRead(path) {
    try {
        return await readFile(path, "utf8");
    } catch (error) {
        if (error?.code === "ENOENT") return null;
        throw error;
    }
}

function replaceExpected(source, before, after, expected, label) {
    const beforeCount = source.split(before).length - 1;
    const afterCount = source.split(after).length - 1;
    if (beforeCount === 0 && afterCount === expected) return source;
    if (beforeCount !== expected || afterCount !== 0) {
        throw new Error(`${label} 接入点状态异常：原始 ${beforeCount} 处，已适配 ${afterCount} 处。请更新 ccgo 适配包，不要强行安装。`);
    }
    return source.split(before).join(after);
}

function patchImageApi(source) {
    // Preserve upstream additions (for example v0.20.0's withLocalProxy), but
    // require the bindings used by our hooks and a unique insertion point.
    const storeImports = [...source.matchAll(/^import\s+\{([^{};]+)\}\s+from\s+(["'])@\/stores\/use-config-store\2;/gm)];
    const requiredBindings = ["buildApiUrl", "resolveModelRequestConfig", "resolveModelScript", "type AiConfig", "type ModelChannel"];
    const bindings = storeImports[0]?.[1].split(",").map((binding) => binding.trim().replace(/\s+/g, " ")) || [];
    if (storeImports.length !== 1 || !requiredBindings.every((binding) => bindings.includes(binding))) {
        throw new Error("image.ts 的配置导入入口已变化，无法安全安装 ccgo 适配包。");
    }
    const storeImport = storeImports[0][0];
    const adapterImport = 'import { filterCcgoFetchedModelNames, isCcgoImageBaseUrl, resolveCcgoImageModelScript, resolveCcgoProxyBaseUrl } from "@/services/ccgo-image-adapter"; // ccgo-adapter';
    if (!source.includes(adapterImport)) {
        source = source.replace(storeImport, `${storeImport}\n${adapterImport}`);
    }

    source = replaceExpected(
        source,
        "const script = resolveModelScript(config, config.model || config.imageModel);",
        "const script = resolveCcgoImageModelScript(requestConfig.baseUrl, resolveModelScript(config, config.model || config.imageModel));",
        2,
        "文生图/改图脚本",
    );

    const originalFetch = `export async function fetchChannelModels(channel: ModelChannel) {
    return fetchImageModels({ baseUrl: channel.baseUrl, apiKey: channel.apiKey, apiFormat: channel.apiFormat });
}`;
    const adaptedFetch = `export async function fetchChannelModels(channel: ModelChannel) {
    const models = await fetchImageModels({ baseUrl: resolveCcgoProxyBaseUrl(channel.baseUrl), apiKey: channel.apiKey, apiFormat: channel.apiFormat });
    return isCcgoImageBaseUrl(channel.baseUrl) ? filterCcgoFetchedModelNames(channel, models) : models;
}`;
    return replaceExpected(source, originalFetch, adaptedFetch, 1, "模型列表");
}

function patchConfigStore(source) {
    const i18nImport = 'import i18n from "@/i18n";';
    const initialConfigImport = 'import { createCcgoInitialConfig, shouldInitializeCcgoConfig } from "@/services/ccgo-initial-config"; // ccgo-adapter';
    if (!source.includes(initialConfigImport)) {
        if (!source.includes(i18nImport)) throw new Error("use-config-store.ts 的配置导入入口已变化，无法安全安装 ccgo 初始渠道。");
        source = source.replace(i18nImport, `${i18nImport}\n${initialConfigImport}`);
    }

    source = replaceExpected(source, "            config: defaultConfig,", "            config: createCcgoInitialConfig(defaultConfig),", 1, "首次配置");
    const originalMerge = `                const config = { ...defaultConfig, ...persistedConfig };
                if (!Array.isArray(persistedConfig.channels)) config.channels = [];`;
    const previousAdapterMerge = `                const baseConfig = { ...defaultConfig, ...persistedConfig };
                const config = shouldInitializeCcgoConfig(persistedConfig) ? createCcgoInitialConfig(baseConfig) : baseConfig;
                if (!Array.isArray(persistedConfig.channels)) config.channels = [];`;
    const adaptedMerge = `                const baseConfig = { ...defaultConfig, ...persistedConfig };
                const shouldInitializeCcgo = shouldInitializeCcgoConfig(persistedConfig);
                const config = shouldInitializeCcgo ? createCcgoInitialConfig(baseConfig) : baseConfig;
                if (!shouldInitializeCcgo && !Array.isArray(persistedConfig.channels)) config.channels = [];`;
    if (!source.includes(adaptedMerge)) {
        if (source.includes(previousAdapterMerge)) source = source.replace(previousAdapterMerge, adaptedMerge);
        else source = replaceExpected(source, originalMerge, adaptedMerge, 1, "持久化配置兼容");
    }
    return source;
}

function patchViteConfig(source) {
    const viteImport = 'import { defineConfig, type Plugin } from "vite";';
    const adapterImport = 'import { ccgoProxyPlugin } from "./ccgo-vite-proxy"; // ccgo-adapter';
    if (!source.includes(adapterImport)) {
        if (!source.includes(viteImport)) throw new Error("vite.config.ts 的 Vite 导入入口已变化，无法安全安装代理插件。");
        source = source.replace(viteImport, `${viteImport}\n${adapterImport}`);
    }

    if (!source.includes("ccgoProxyPlugin()")) {
        const pattern = /plugins:\s*\[([^\]\n]*)\],/;
        const match = source.match(pattern);
        if (!match) throw new Error("vite.config.ts 的 plugins 配置已变化，无法安全安装代理插件。");
        source = source.replace(pattern, `plugins: [${match[1].trim()}, ccgoProxyPlugin()],`);
    }
    return source;
}

const nginxBlock = `
    # ccgo-adapter:start
    client_max_body_size 320m;

    location /ccgo-api/ {
        proxy_pass https://www.ccgoai.com/;
        proxy_ssl_server_name on;
        proxy_set_header Host www.ccgoai.com;
        proxy_http_version 1.1;
        proxy_request_buffering off;
        proxy_buffering off;
        proxy_read_timeout 1800s;
        proxy_send_timeout 1800s;
    }

    location /ccgo-club-api/ {
        proxy_pass https://ccgoai.club/;
        proxy_ssl_server_name on;
        proxy_set_header Host ccgoai.club;
        proxy_http_version 1.1;
        proxy_request_buffering off;
        proxy_buffering off;
        proxy_read_timeout 1800s;
        proxy_send_timeout 1800s;
    }
    # ccgo-adapter:end
`;

function patchNginx(source) {
    if (source.includes("# ccgo-adapter:start")) return source;
    const anchor = "    index index.html;\n";
    if (!source.includes(anchor)) throw new Error("nginx.conf 的 server 入口已变化，无法安全安装代理配置。");
    return source.replace(anchor, `${anchor}${nginxBlock}`);
}

function patchVercel(source) {
    const config = JSON.parse(source);
    const rewrites = Array.isArray(config.rewrites) ? config.rewrites : [];
    const additions = [
        { source: "/ccgo-api/:path*", destination: "https://www.ccgoai.com/:path*" },
        { source: "/ccgo-club-api/:path*", destination: "https://ccgoai.club/:path*" },
    ];
    const existing = new Set(rewrites.map((rule) => rule?.source));
    const missing = additions.filter((rule) => !existing.has(rule.source));
    if (!missing.length) return source;
    config.rewrites = [...missing, ...rewrites];
    return `${JSON.stringify(config, null, 2)}\n`;
}

function containsCredentials(source) {
    try {
        const visit = (value) => {
            if (Array.isArray(value)) return value.some(visit);
            if (!value || typeof value !== "object") return false;
            return Object.entries(value).some(([key, item]) => {
                if (/^(apiKey|password|secret|token)$/i.test(key) && typeof item === "string" && item.trim()) return true;
                return visit(item);
            });
        };
        return visit(JSON.parse(source));
    } catch {
        return true;
    }
}

const [imageBefore, configStoreBefore, viteBefore, nginxBefore, rootVercelBefore, webVercelBefore, imageAdapterNext, initialConfigNext, viteProxyNext, userConfigNext, imageAdapterBefore, initialConfigBefore, viteProxyBefore, userConfigBefore] = await Promise.all([
    read(paths.imageApi),
    read(paths.configStore),
    read(paths.viteConfig),
    read(paths.nginx),
    optionalRead(paths.rootVercel),
    optionalRead(paths.webVercel),
    readFile(resolve(adapterRoot, "src/ccgo-image-adapter.ts"), "utf8"),
    readFile(resolve(adapterRoot, "src/ccgo-initial-config.ts"), "utf8"),
    readFile(resolve(adapterRoot, "src/ccgo-vite-proxy.ts"), "utf8"),
    readFile(resolve(adapterRoot, "config/ccgo-infinite-canvas-user-config.json"), "utf8"),
    optionalRead(paths.imageAdapter),
    optionalRead(paths.initialConfig),
    optionalRead(paths.viteProxy),
    optionalRead(paths.userConfig),
]);

// Compute every edit before writing anything. If an upstream anchor changed,
// installation stops without leaving a partially patched source tree.
const staged = [
    [paths.imageAdapter, imageAdapterBefore, imageAdapterNext],
    [paths.initialConfig, initialConfigBefore, initialConfigNext],
    [paths.viteProxy, viteProxyBefore, viteProxyNext],
    [paths.userConfig, userConfigBefore, userConfigBefore !== null && containsCredentials(userConfigBefore) ? userConfigBefore : userConfigNext],
    [paths.imageApi, imageBefore, patchImageApi(imageBefore)],
    [paths.configStore, configStoreBefore, patchConfigStore(configStoreBefore)],
    [paths.viteConfig, viteBefore, patchViteConfig(viteBefore)],
    [paths.nginx, nginxBefore, patchNginx(nginxBefore)],
];
if (rootVercelBefore !== null) staged.push([paths.rootVercel, rootVercelBefore, patchVercel(rootVercelBefore)]);
if (webVercelBefore !== null) staged.push([paths.webVercel, webVercelBefore, patchVercel(webVercelBefore)]);

for (const [path, before, after] of staged) await writeChanged(path, before, after);

await mkdir(dirname(paths.manifest), { recursive: true });
await writeFile(
    paths.manifest,
    `${JSON.stringify(
        {
            adapter: "ccgo-infinite-canvas-adapter",
            adapterVersion: (await readFile(resolve(adapterRoot, "VERSION"), "utf8")).trim(),
            installedAt: new Date().toISOString(),
            targetVersion: (await readFile(resolve(targetRoot, "VERSION"), "utf8")).trim(),
            managedFiles: ["web/src/services/ccgo-image-adapter.ts", "web/src/services/ccgo-initial-config.ts", "web/ccgo-vite-proxy.ts"],
            userConfig: "ccgo-infinite-canvas-user-config.json",
        },
        null,
        2,
    )}\n`,
);

console.log(`ccgo 适配包安装完成：${targetRoot}`);
console.log(changed.length ? `本次更新 ${changed.length} 个文件。` : "当前已经是最新适配状态，无需重复修改。");
if (userConfigBefore !== null && containsCredentials(userConfigBefore)) console.log("检测到目标目录的用户配置含本地凭据，安装器已保留该文件，未用公开空配置覆盖。");
console.log("下一步：进入 web 目录安装依赖并构建。首次打开会自动显示空 Key 的 ccgo 渠道，只需在页面中填写自己的 Key。");
