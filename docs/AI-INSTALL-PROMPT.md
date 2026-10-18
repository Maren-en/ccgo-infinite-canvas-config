# 发给 AI 的安装提示词

复制下面全部内容，发送给能够操作本机文件和终端的 AI 编程助手：

```text
请帮我给 Infinite Canvas 官方版安装 ccgo Infinite Canvas Adapter。

要求：
1. 如果本机还没有 Infinite Canvas，请从 https://github.com/basketikun/infinite-canvas 获取官方源码。
2. 阅读 ccgo 适配仓库的 README.md 和 AGENTS.md，不要下载或合并任何完整改版软件。
3. 找到 Infinite Canvas 和 ccgo-infinite-canvas-adapter 两个本地目录。适配包须为 v1.0.2 或更新的兼容版本；已有旧适配包时，先检查并保留本地修改，再更新适配包。准备升级画布时，保留原运行实例，在独立目录验证新版。
4. 执行：node <适配包目录>/scripts/install.mjs <Infinite Canvas 目录>
5. 执行：node <适配包目录>/scripts/check.mjs <Infinite Canvas 目录>
6. 进入 Infinite Canvas 的 web 目录，按照官方方式执行 bun install 和 bun run build。
7. 安装器如果提示上游接入点变化，立即停止，不要强行改源码；把 Infinite Canvas 版本和完整错误告诉我。
8. 不要向我索要 API Key，不要把任何 Key 写入文件、日志、源码或 GitHub。
9. 完成后只告诉我：安装是否通过、构建是否通过、首次打开是否已经自动显示 ccgo Adobe、ccgo Azure 和 ccgo Gemini 香蕉，以及接下来如何在页面中填写 Key。

默认接口使用 https://ccgoai.club/v1；https://www.ccgoai.com/v1 仅作为备用线路。
```

全新安装不需要手动导入 JSON。安装完成后，用户应亲自在 Infinite Canvas 页面中为自动出现的渠道填写 API Key。AI 不需要也不应读取用户的 Key。
