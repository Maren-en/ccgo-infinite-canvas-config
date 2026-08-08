import type { ModelChannel } from "@/stores/use-config-store";

export type CcgoImageBaseUrlIssue = "unsupported-api-host" | "invalid-v1-path";

function ccgoProxyPrefix(baseUrl: string) {
    try {
        const configuredUrl = new URL(baseUrl);
        const configuredPath = configuredUrl.pathname.replace(/\/+$/, "");
        const proxyPrefix = configuredUrl.hostname === "ccgoai.com" || configuredUrl.hostname === "www.ccgoai.com" ? "/ccgo-api" : configuredUrl.hostname === "ccgoai.club" ? "/ccgo-club-api" : "";
        return configuredPath === "/v1" ? proxyPrefix : "";
    } catch {
        return "";
    }
}

export function resolveCcgoProxyBaseUrl(baseUrl: string) {
    const proxyPrefix = ccgoProxyPrefix(baseUrl);
    return proxyPrefix ? `${proxyPrefix}/v1` : baseUrl;
}

export function isCcgoImageBaseUrl(baseUrl: string) {
    return Boolean(ccgoProxyPrefix(baseUrl));
}

export function getCcgoImageBaseUrlIssue(baseUrl: string): CcgoImageBaseUrlIssue | null {
    try {
        const configuredUrl = new URL(baseUrl);
        if (configuredUrl.hostname === "api.ccgoai.com") return "unsupported-api-host";
        if (["ccgoai.com", "www.ccgoai.com", "ccgoai.club"].includes(configuredUrl.hostname) && configuredUrl.pathname.replace(/\/+$/, "") !== "/v1") return "invalid-v1-path";
    } catch {
        return null;
    }
    return null;
}

const CCGO_IMAGE_QUALITY_SUFFIX = /^(gpt-image-2)-(low|medium|high)$/i;
const CCGO_PRESET_IMAGE_MODELS = new Set(["gpt-image-2", "gemini-3.1-flash-image", "gemini-3-pro-image"]);

export function normalizeCcgoFetchedModelNames(models: string[]) {
    const normalized = models
        .map((model) => {
            const name = model.trim();
            return CCGO_IMAGE_QUALITY_SUFFIX.test(name) || /^gpt-image-2-token$/i.test(name) ? "gpt-image-2" : name;
        })
        .filter(Boolean);
    return Array.from(new Set(normalized)).sort((a, b) => a.localeCompare(b));
}

export function filterCcgoFetchedModelNames(channel: ModelChannel, models: string[]) {
    const normalized = normalizeCcgoFetchedModelNames(models);
    if (!channel.models.length || channel.models.some((model) => model.capability !== "image")) return normalized;
    const configured = normalizeCcgoFetchedModelNames(channel.models.map((model) => model.name));
    if (!configured.length || configured.some((model) => !CCGO_PRESET_IMAGE_MODELS.has(model))) return normalized;
    const allowed = new Set(configured);
    return normalized.filter((model) => allowed.has(model));
}

// Infinite Canvas runs model scripts as async function bodies. Keep this script
// self-contained so the same preset works for text-to-image and image edits.
export const CCGO_IMAGE_MODEL_SCRIPT = `
// ccgo-image-adapter:v3
const authHeaders = { Authorization: "Bearer " + apiKey };
const isBanana = /^gemini-(3\\.1-flash|3-pro)-image$/i.test(model);
const isDeprecatedTokenAlias = /^gpt-image-2-token$/i.test(String(model).trim());
const qualitySuffixMatch = String(model).trim().match(/^(gpt-image-2)-(low|medium|high)$/i);
const selectedQuality = ["low", "medium", "high"].includes(String(params.quality || "").toLowerCase())
  ? String(params.quality).toLowerCase()
  : "";
const suffixQuality = qualitySuffixMatch ? qualitySuffixMatch[2].toLowerCase() : "";
if (suffixQuality && selectedQuality && suffixQuality !== selectedQuality) {
  throw new Error(
    "模型后缀指定了 " + suffixQuality + "，但工作台质量选择了 " + selectedQuality +
    "。请改选 gpt-image-2，并只在质量栏选择档位；本次请求未发送。"
  );
}
const requestModel = isDeprecatedTokenAlias ? "gpt-image-2" : qualitySuffixMatch ? qualitySuffixMatch[1].toLowerCase() : model;
const requestQuality = suffixQuality || selectedQuality || "medium";
const maxWaitMs = 30 * 60 * 1000;
const supportedRatios = ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "4:5", "5:4", "21:9"];
function localProxyPrefixForHost(hostname) {
  if (hostname === "ccgoai.com" || hostname === "www.ccgoai.com") return "/ccgo-api";
  if (hostname === "ccgoai.club") return "/ccgo-club-api";
  return "";
}

let ccgoProxyPrefix = "";
try {
  const configuredUrl = new URL(baseUrl);
  const configuredPath = configuredUrl.pathname.endsWith("/")
    ? configuredUrl.pathname.slice(0, -1)
    : configuredUrl.pathname;
  if (configuredPath === "/v1") ccgoProxyPrefix = localProxyPrefixForHost(configuredUrl.hostname);
} catch {}

function apiUrl(path) {
  if (!ccgoProxyPrefix) return http.url(path);
  let normalized = path;
  let proxyPrefix = ccgoProxyPrefix;
  const lowerPath = normalized.toLowerCase();
  if (lowerPath.startsWith("http://") || lowerPath.startsWith("https://")) {
    const parsed = new URL(normalized);
    proxyPrefix = localProxyPrefixForHost(parsed.hostname);
    if (!proxyPrefix) return normalized;
    normalized = parsed.pathname + parsed.search;
  }
  if (!normalized.startsWith("/")) normalized = "/" + normalized;
  if (!normalized.startsWith("/v1/")) normalized = "/v1" + normalized;
  return proxyPrefix + normalized;
}

function errorMessage(payload, fallback) {
  if (typeof payload === "string" && payload.trim()) return payload.trim();
  return payload?.error?.message || payload?.message || payload?.msg || fallback;
}

async function readPayload(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 32768) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  }
  return "data:" + (blob.type || "image/png") + ";base64," + btoa(binary);
}

function responseImages(payload) {
  const list = payload?.data || payload?.images || payload?.results || [];
  return list.map((item) => {
    if (typeof item === "string") return item;
    if (typeof item?.url === "string" && item.url) return item.url;
    if (typeof item?.b64_json === "string" && item.b64_json) {
      return item.b64_json.startsWith("data:") ? item.b64_json : "data:image/png;base64," + item.b64_json;
    }
    return "";
  }).filter(Boolean);
}

function absoluteResultUrl(path) {
  if (ccgoProxyPrefix) return apiUrl(path);
  if (/^https?:\\/\\//i.test(path)) return path;
  if (path.startsWith("/v1/")) return new URL(baseUrl).origin + path;
  return http.url(path);
}

function retryDelay(response, attempt, fallbackMs) {
  const retryAfter = Number(response.headers.get("retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter * 1000, 30000);
  return Math.min(fallbackMs * Math.pow(2, attempt), 30000);
}

async function downloadResult(taskId, resultUrl) {
  const url = absoluteResultUrl(resultUrl || "/images/tasks/" + taskId + "/result");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    let response;
    try {
      response = await fetch(url, { headers: authHeaders, signal });
    } catch (error) {
      if (signal?.aborted || attempt === 4) throw error;
      await sleep(Math.min(1000 * Math.pow(2, attempt), 8000));
      continue;
    }

    if (response.ok) return blobToDataUrl(await response.blob());
    if ((response.status === 409 || response.status === 429 || response.status >= 500) && attempt < 4) {
      await sleep(retryDelay(response, attempt, 1000));
      continue;
    }
    const payload = await readPayload(response);
    throw new Error(errorMessage(payload, "领取图片失败（HTTP " + response.status + "）"));
  }
  throw new Error("领取图片失败");
}

async function waitForTask(initialTask) {
  const taskId = initialTask?.id;
  if (!taskId) throw new Error("ccgo 没有返回图片任务 ID");
  const deadline = Date.now() + maxWaitMs;
  let pollAfterMs = Number(initialTask.poll_after_ms) || 2000;
  let transientFailures = 0;

  while (Date.now() < deadline) {
    await sleep(Math.max(800, Math.min(pollAfterMs, 10000)));
    let response;
    try {
      response = await fetch(apiUrl("/images/tasks/" + taskId), { headers: authHeaders, signal });
    } catch (error) {
      if (signal?.aborted || transientFailures >= 5) throw error;
      transientFailures += 1;
      pollAfterMs = Math.min(1000 * Math.pow(2, transientFailures), 10000);
      continue;
    }

    if (response.status === 429 || response.status >= 500) {
      if (transientFailures >= 5) {
        const payload = await readPayload(response);
        throw new Error(errorMessage(payload, "查询图片任务失败（HTTP " + response.status + "）"));
      }
      transientFailures += 1;
      pollAfterMs = retryDelay(response, transientFailures, 1000);
      continue;
    }

    const task = await readPayload(response);
    if (!response.ok) throw new Error(errorMessage(task, "查询图片任务失败（HTTP " + response.status + "）"));
    transientFailures = 0;
    pollAfterMs = Number(task.poll_after_ms) || 2000;

    if (task.status === "succeeded") return downloadResult(taskId, task.result_url);
    if (["failed", "canceled", "cancelled", "stopped"].includes(task.status)) {
      throw new Error(errorMessage(task, "图片任务" + task.status));
    }
  }
  throw new Error("图片生成超过 30 分钟，请稍后在 ccgo 任务记录中查询");
}

function closestRatio(width, height) {
  const target = width / height;
  return supportedRatios.reduce((best, ratio) => {
    const [bestW, bestH] = best.split(":").map(Number);
    const [currentW, currentH] = ratio.split(":").map(Number);
    return Math.abs(currentW / currentH - target) < Math.abs(bestW / bestH - target) ? ratio : best;
  });
}

function bananaParams() {
  const dimensions = String(params.size || "").match(/^(\\d+)x(\\d+)$/i);
  const quality = String(params.quality || "medium").toLowerCase();
  let size = quality === "high" ? "4K" : quality === "low" ? "1K" : "2K";
  if (!params.quality && dimensions) {
    const edge = Math.max(Number(dimensions[1]), Number(dimensions[2]));
    size = edge <= 1024 ? "1K" : edge <= 2048 ? "2K" : "4K";
  }
  return {
    size,
    aspectRatio: dimensions ? closestRatio(Number(dimensions[1]), Number(dimensions[2])) : "1:1",
  };
}

async function createTask() {
  let response;
  if (images.length === 0) {
    const body = isBanana
      ? { model, prompt, n: 1, ...bananaParams() }
      : {
          model: requestModel,
          prompt,
          n: 1,
          quality: requestQuality,
          ...(params.size ? { size: params.size } : {}),
          ...(params.background ? { background: params.background } : {}),
        };
    response = await fetch(apiUrl("/images/generations/async"), {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } else {
    const form = new FormData();
    form.set("model", isBanana ? model : requestModel);
    form.set("prompt", prompt);
    form.set("n", "1");
    if (isBanana) {
      const banana = bananaParams();
      form.set("size", banana.size);
      form.set("aspectRatio", banana.aspectRatio);
    } else {
      form.set("quality", requestQuality);
      if (params.size) form.set("size", params.size);
      if (params.background) form.set("background", params.background);
    }
    for (let index = 0; index < images.length; index += 1) {
      const blob = await (await fetch(images[index], { signal })).blob();
      const extension = blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png";
      form.append("image", blob, "reference-" + (index + 1) + "." + extension);
    }
    response = await fetch(apiUrl("/images/edits/async"), {
      method: "POST",
      headers: authHeaders,
      body: form,
      signal,
    });
  }

  const contentType = response.headers.get("content-type") || "";
  if (response.ok && contentType.startsWith("image/")) return blobToDataUrl(await response.blob());
  const payload = await readPayload(response);
  if (!response.ok) throw new Error(errorMessage(payload, "提交图片任务失败（HTTP " + response.status + "）"));
  const immediateImages = responseImages(payload);
  if (immediateImages.length) return immediateImages[0];
  if (payload?.id) return waitForTask(payload);
  throw new Error("ccgo 返回了无法识别的图片任务响应");
}

const count = Math.max(1, Math.min(10, Math.floor(Math.abs(Number(params.count)) || 1)));
const output = new Array(count);
let cursor = 0;
async function worker() {
  for (;;) {
    const index = cursor;
    cursor += 1;
    if (index >= count) return;
    output[index] = await createTask();
  }
}
await Promise.all(Array.from({ length: Math.min(2, count) }, () => worker()));
return output;
`;

export function resolveCcgoImageModelScript(baseUrl: string, existingScript: string) {
    if (!isCcgoImageBaseUrl(baseUrl)) return existingScript;
    const script = existingScript.trim();
    return !script || isBundledCcgoImageScript(script) ? CCGO_IMAGE_MODEL_SCRIPT : existingScript;
}

function isBundledCcgoImageScript(script: string) {
    return Boolean(script && script.includes("const authHeaders = { Authorization: \"Bearer \" + apiKey }") && script.includes("/images/generations/async") && script.includes("ccgoProxyPrefix"));
}
