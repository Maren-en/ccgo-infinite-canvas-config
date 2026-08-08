import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../src/ccgo-image-adapter.ts", import.meta.url), "utf8");
const scriptMatch = source.match(/export const CCGO_IMAGE_MODEL_SCRIPT = `([\s\S]*?)`;\n/);
if (!scriptMatch) throw new Error("Cannot extract CCGO_IMAGE_MODEL_SCRIPT");
const script = new Function(`return \`${scriptMatch[1]}\`;`)();
const baseUrl = "https://www.ccgoai.com/v1";

function jsonResponse(payload, status = 200, headers = {}) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: { "content-type": "application/json", ...headers },
    });
}

function successfulTaskFetch(onCreate, onReference) {
    return async (input, init = {}) => {
        const url = String(input);
        if (url.startsWith("data:")) {
            onReference?.(url);
            return new Response(new Blob(["reference"], { type: "image/png" }));
        }
        if (init.method === "POST") {
            onCreate(url, init);
            return jsonResponse({ id: "task-1", poll_after_ms: 1 }, 202);
        }
        if (url.endsWith("/images/tasks/task-1")) {
            return jsonResponse({ id: "task-1", status: "succeeded", result_url: "/v1/images/tasks/task-1/result" });
        }
        if (url.endsWith("/images/tasks/task-1/result")) {
            return new Response(new Blob(["image"], { type: "image/png" }), {
                status: 200,
                headers: { "content-type": "image/png" },
            });
        }
        throw new Error(`Unexpected request: ${init.method || "GET"} ${url}`);
    };
}

async function runScript({ model, params, images = [], fetchImpl, baseUrlValue = baseUrl }) {
    const runner = new Function(
        "prompt",
        "images",
        "messages",
        "params",
        "model",
        "baseUrl",
        "apiKey",
        "systemPrompt",
        "reasoningEffort",
        "http",
        "request",
        "poll",
        "sleep",
        "signal",
        "onDelta",
        "fetch",
        `"use strict"; return (async () => {\n${script}\n})();`,
    );
    const http = {
        url(path) {
            if (/^https?:/i.test(path)) return path;
            return `${baseUrlValue}${path.startsWith("/") ? path : `/${path}`}`;
        },
    };
    return runner("未来主义都市天际线", images, [], params, model, baseUrlValue, "sk-test", "", "auto", http, undefined, undefined, async () => {}, new AbortController().signal, undefined, fetchImpl);
}

test("Adobe and Azure submit async tasks and default missing quality to medium", async () => {
    let request;
    const result = await runScript({
        model: "gpt-image-2",
        params: { size: "2048x2048", count: 1 },
        fetchImpl: successfulTaskFetch((url, init) => {
            request = { url, init };
        }),
    });

    assert.equal(request.url, "/ccgo-api/v1/images/generations/async");
    assert.deepEqual(JSON.parse(request.init.body), {
        model: "gpt-image-2",
        prompt: "未来主义都市天际线",
        n: 1,
        quality: "medium",
        size: "2048x2048",
    });
    assert.equal(request.init.body.includes("response_format"), false);
    assert.deepEqual(result, ["data:image/png;base64,aW1hZ2U="]);
});

test("deprecated aliases are normalized before submission", async () => {
    let body;
    await runScript({
        model: "gpt-image-2-token",
        params: { size: "3840x2160", quality: "high", count: 1 },
        fetchImpl: successfulTaskFetch((_url, init) => {
            body = JSON.parse(init.body);
        }),
    });
    assert.equal(body.model, "gpt-image-2");
    assert.equal(body.quality, "high");
});

test("conflicting model suffix and quality stop before any request", async () => {
    let requests = 0;
    await assert.rejects(
        runScript({
            model: "gpt-image-2-high",
            params: { size: "1024x1024", quality: "low", count: 1 },
            fetchImpl: async () => {
                requests += 1;
                throw new Error("fetch must not run");
            },
        }),
        /模型后缀指定了 high.*质量选择了 low.*请求未发送/,
    );
    assert.equal(requests, 0);
});

test("banana converts workbench quality and pixels into Gemini parameters", async () => {
    let body;
    await runScript({
        model: "gemini-3-pro-image",
        params: { size: "3840x2160", quality: "high", count: 1 },
        fetchImpl: successfulTaskFetch((_url, init) => {
            body = JSON.parse(init.body);
        }),
    });
    assert.deepEqual(body, {
        model: "gemini-3-pro-image",
        prompt: "未来主义都市天际线",
        n: 1,
        size: "4K",
        aspectRatio: "16:9",
    });
});

test("multi-image edits preserve reference order and omit response_format", async () => {
    let request;
    const references = ["data:image/png;base64,Zmlyc3Q=", "data:image/png;base64,c2Vjb25k"];
    const seen = [];
    await runScript({
        model: "gpt-image-2",
        params: { size: "2048x2048", quality: "high", count: 1 },
        images: references,
        fetchImpl: successfulTaskFetch(
            (url, init) => {
                request = { url, init };
            },
            (url) => seen.push(url),
        ),
    });

    assert.equal(request.url, "/ccgo-api/v1/images/edits/async");
    assert.equal(request.init.body.get("quality"), "high");
    assert.equal(request.init.body.has("response_format"), false);
    assert.equal(request.init.body.getAll("image").length, 2);
    assert.deepEqual(seen, references);
});

test("supported domains select independent same-origin proxies", async () => {
    for (const [configured, prefix] of [
        ["https://www.ccgoai.com/v1", "/ccgo-api"],
        ["https://ccgoai.club/v1", "/ccgo-club-api"],
    ]) {
        const urls = [];
        const upstream = successfulTaskFetch(() => {});
        await runScript({
            model: "gpt-image-2",
            params: { size: "1024x1024", quality: "medium", count: 1 },
            baseUrlValue: configured,
            fetchImpl: async (...args) => {
                urls.push(String(args[0]));
                return upstream(...args);
            },
        });
        assert.deepEqual(urls, [
            `${prefix}/v1/images/generations/async`,
            `${prefix}/v1/images/tasks/task-1`,
            `${prefix}/v1/images/tasks/task-1/result`,
        ]);
    }
});

test("temporary 429 task polling is retried", async () => {
    let polls = 0;
    const result = await runScript({
        model: "gpt-image-2",
        params: { size: "1024x1024", quality: "medium", count: 1 },
        fetchImpl: async (input, init = {}) => {
            const url = String(input);
            if (init.method === "POST") return jsonResponse({ id: "task-1", poll_after_ms: 1 }, 202);
            if (url.endsWith("/images/tasks/task-1")) {
                polls += 1;
                if (polls === 1) return jsonResponse({ error: { message: "busy" } }, 429, { "retry-after": "0.001" });
                return jsonResponse({ id: "task-1", status: "succeeded", result_url: "/v1/images/tasks/task-1/result" });
            }
            return new Response(new Blob(["image"], { type: "image/png" }), { status: 200, headers: { "content-type": "image/png" } });
        },
    });
    assert.equal(polls, 2);
    assert.deepEqual(result, ["data:image/png;base64,aW1hZ2U="]);
});
