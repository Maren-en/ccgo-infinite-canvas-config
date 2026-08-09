import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../src/ccgo-initial-config.ts", import.meta.url), "utf8");
const match = source.match(/export function shouldInitializeCcgoConfig\(config: Partial<AiConfig>\) \{([\s\S]*?)\n\}/);
if (!match) throw new Error("Cannot extract shouldInitializeCcgoConfig");

const shouldInitializeCcgoConfig = new Function(
    `const OPENAI_BASE_URL = "https://api.openai.com";
const OFFICIAL_DEFAULT_MODELS = new Set(["gpt-image-2", "grok-imagine-video", "gpt-5.5", "gpt-4o-mini-tts"]);
return function shouldInitializeCcgoConfig(config) {${match[1]}
};`,
)();

function officialDefaultConfig(overrides = {}) {
    return {
        baseUrl: "https://api.openai.com",
        apiKey: "",
        channels: [
            {
                id: "default",
                name: "默认渠道",
                baseUrl: "https://api.openai.com",
                apiKey: "",
                apiFormat: "openai",
                models: ["gpt-image-2", "grok-imagine-video", "gpt-5.5", "gpt-4o-mini-tts"].map((name) => ({ name, capability: "image" })),
            },
        ],
        ...overrides,
    };
}

test("fresh or untouched official config receives ccgo channels", () => {
    assert.equal(shouldInitializeCcgoConfig({}), true);
    assert.equal(shouldInitializeCcgoConfig(officialDefaultConfig()), true);
    assert.equal(shouldInitializeCcgoConfig(officialDefaultConfig({ quality: "high" })), true);
});

test("existing user channels and credentials are never replaced", () => {
    assert.equal(shouldInitializeCcgoConfig(officialDefaultConfig({ apiKey: "user-secret" })), false);
    assert.equal(shouldInitializeCcgoConfig({ ...officialDefaultConfig(), channels: [{ ...officialDefaultConfig().channels[0], apiKey: "user-secret" }] }), false);
    assert.equal(shouldInitializeCcgoConfig({ ...officialDefaultConfig(), channels: [{ ...officialDefaultConfig().channels[0], id: "user-channel" }] }), false);
    assert.equal(shouldInitializeCcgoConfig({ quality: "high", channels: [] }), false);
});
