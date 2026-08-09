import { CCGO_IMAGE_MODEL_SCRIPT } from "@/services/ccgo-image-adapter";
import type { AiConfig, ModelChannel } from "@/stores/use-config-store";

const CCGO_BASE_URL = "https://ccgoai.club/v1";
const OPENAI_BASE_URL = "https://api.openai.com";
const OFFICIAL_DEFAULT_MODELS = new Set(["gpt-image-2", "grok-imagine-video", "gpt-5.5", "gpt-4o-mini-tts"]);

function imageModel(name: string) {
    return { name, capability: "image" as const, script: CCGO_IMAGE_MODEL_SCRIPT };
}

function ccgoChannels(): ModelChannel[] {
    return [
        {
            id: "ccgo-adobe",
            name: "ccgo Adobe",
            baseUrl: CCGO_BASE_URL,
            apiKey: "",
            apiFormat: "openai",
            models: [imageModel("gpt-image-2")],
        },
        {
            id: "ccgo-azure",
            name: "ccgo Azure",
            baseUrl: CCGO_BASE_URL,
            apiKey: "",
            apiFormat: "openai",
            models: [imageModel("gpt-image-2")],
        },
        {
            id: "ccgo-gemini",
            name: "ccgo Gemini 香蕉",
            baseUrl: CCGO_BASE_URL,
            apiKey: "",
            apiFormat: "openai",
            models: [imageModel("gemini-3.1-flash-image"), imageModel("gemini-3-pro-image")],
        },
    ];
}

export function createCcgoInitialConfig(base: AiConfig): AiConfig {
    const channels = ccgoChannels();
    const models = channels.flatMap((channel) => channel.models.map((model) => `${channel.id}::${model.name}`));
    return {
        ...base,
        channelMode: "local",
        baseUrl: CCGO_BASE_URL,
        apiKey: "",
        apiFormat: "openai",
        channels,
        model: "ccgo-adobe::gpt-image-2",
        imageModel: "ccgo-adobe::gpt-image-2",
        videoModel: "",
        textModel: "",
        audioModel: "",
        models,
    };
}

export function shouldInitializeCcgoConfig(config: Partial<AiConfig>) {
    if (Object.keys(config).length === 0) return true;
    if (config.apiKey?.trim()) return false;
    if (config.baseUrl?.trim() && config.baseUrl.trim() !== OPENAI_BASE_URL) return false;
    if (!Array.isArray(config.channels) || config.channels.length !== 1) return false;

    const [channel] = config.channels;
    if (channel.id !== "default" || channel.baseUrl.replace(/\/+$/, "") !== OPENAI_BASE_URL || channel.apiKey.trim() || channel.apiFormat !== "openai") return false;
    if (channel.models.length !== OFFICIAL_DEFAULT_MODELS.size) return false;
    return channel.models.every((model) => OFFICIAL_DEFAULT_MODELS.has(model.name));
}
