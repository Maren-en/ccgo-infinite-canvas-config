#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const files = [
    "config/ccgo-infinite-canvas-user-config.json",
    "src/ccgo-image-adapter.ts",
    "src/ccgo-initial-config.ts",
    "src/ccgo-vite-proxy.ts",
    "scripts/install.mjs",
];

const lines = [];
for (const file of files) {
    const data = await readFile(resolve(root, file));
    lines.push(`${createHash("sha256").update(data).digest("hex")}  ${file}`);
}
const expected = `${lines.join("\n")}\n`;
const checksumPath = resolve(root, "SHA256SUMS");

if (process.argv.includes("--write")) {
    await writeFile(checksumPath, expected);
    console.log("SHA256SUMS 已更新。");
} else {
    const current = await readFile(checksumPath, "utf8");
    if (current !== expected) throw new Error("SHA256SUMS 已过期，请运行 npm run update:checksums。");
    console.log("SHA256SUMS 校验通过。");
}
