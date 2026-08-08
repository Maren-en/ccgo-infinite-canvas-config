#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const path = resolve(root, "config/ccgo-infinite-canvas-user-config.json");
const source = await readFile(path, "utf8");
const payload = JSON.parse(source);
const channels = payload?.config?.channels;

function inspectSecrets(value, path = []) {
    if (Array.isArray(value)) return value.flatMap((item, index) => inspectSecrets(item, [...path, String(index)]));
    if (!value || typeof value !== "object") return [];
    return Object.entries(value).flatMap(([key, item]) => {
        const nextPath = [...path, key];
        const sensitive = /^(apiKey|password|secret|token)$/i.test(key);
        const exposed = sensitive && typeof item === "string" && item.trim() ? [nextPath.join(".")] : [];
        return [...exposed, ...inspectSecrets(item, nextPath)];
    });
}

if (!Array.isArray(channels) || channels.length !== 3) throw new Error("配置必须包含 Adobe、Azure、Gemini 三个独立渠道。");
const exposedSecrets = inspectSecrets(payload);
if (exposedSecrets.length) throw new Error(`公开配置中存在凭据：${exposedSecrets.join(", ")}`);
if (source.includes("response_format")) throw new Error("兼容脚本不能向 ccgo 异步接口发送 response_format。");
if (channels.some((channel) => !["https://www.ccgoai.com/v1", "https://ccgoai.club/v1"].includes(channel.baseUrl))) {
    throw new Error("配置中出现了不受支持的 ccgo 地址。");
}
if (payload?.config?.baseUrl !== "https://ccgoai.club/v1" || channels.some((channel) => channel.baseUrl !== "https://ccgoai.club/v1")) {
    throw new Error("公开配置必须默认使用 https://ccgoai.club/v1；.com 仅作为用户手动备用线路。");
}

const models = channels.flatMap((channel) => channel.models.map((model) => model.name));
const expected = ["gpt-image-2", "gpt-image-2", "gemini-3.1-flash-image", "gemini-3-pro-image"];
if (JSON.stringify(models) !== JSON.stringify(expected)) throw new Error(`公开模型不符合预期：${models.join(", ")}`);
if (channels.flatMap((channel) => channel.models).some((model) => !model.script?.includes("ccgo-image-adapter:v3"))) {
    throw new Error("所有公开图片模型都必须携带 ccgo v3 兼容脚本。");
}

console.log("配置检查通过：无 API Key、无 response_format，渠道和模型均符合公开规范。");
