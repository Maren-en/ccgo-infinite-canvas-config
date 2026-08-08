import type { Plugin, ProxyOptions } from "vite";

function proxyOptions(target: string, prefix: string): ProxyOptions {
    return {
        target,
        changeOrigin: true,
        rewrite: (path: string) => path.replace(new RegExp(`^${prefix}`), ""),
    };
}

export function ccgoProxyPlugin(): Plugin {
    const proxy = {
        "/ccgo-api": proxyOptions("https://www.ccgoai.com", "/ccgo-api"),
        "/ccgo-club-api": proxyOptions("https://ccgoai.club", "/ccgo-club-api"),
    };

    return {
        name: "ccgo-image-proxy",
        config: () => ({
            server: { proxy },
            preview: { proxy },
        }),
    };
}
