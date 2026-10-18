# ccgo Infinite Canvas Adapter

这是一个独立的 ccgo 生图适配层，用于让 [Infinite Canvas](https://github.com/basketikun/infinite-canvas) 接入 ccgo 的 Adobe、Azure 和 Gemini 香蕉渠道。

本仓库**不复制、不长期维护 Infinite Canvas 源码**。安装器只向官方源码增加少量可审查、可撤销的接入点；官方项目更新后，可以重新运行同一个安装器。

## 先用大白话说明

你仍然使用 Infinite Canvas 官方版，不需要下载一套来历不明的改版软件。

这个仓库只是一份 ccgo 专用适配包。把它安装到官方版以后，Infinite Canvas 才能正确处理 ccgo 的高质量和 4K 生图任务，包括提交任务、等待生成、查询进度和领取图片。

用户实际只需要做三件事：

1. 下载 Infinite Canvas 官方源码和本适配包；
2. 运行一次安装命令并启动 Infinite Canvas；
3. 在 Infinite Canvas 页面里填写自己的 ccgo API Key。

不懂命令也没关系，可以把下面的“交给 AI 安装”整段话发给自己的 AI 编程助手。API Key 不要发给 AI，也不要写进源码或 GitHub。

## 解决的问题

- 通过 ccgo 异步接口提交耗时较长的 2K、4K 和高质量任务；
- 自动轮询任务状态并领取图片，避免浏览器或 Cloudflare 同步等待超时；
- 兼容文生图和参考图编辑；
- 清理 `response_format` 等不适用于 ccgo 异步接口的参数；
- 统一 `gpt-image-2` 模型名与工作台质量档位，拦截模型后缀和质量冲突；
- 只展示当前渠道配置的图片模型，避免把聊天模型全部拉进生图工作台；
- 首次打开时自动准备 Adobe、Azure 和 Gemini 空 Key 渠道，不再要求新用户手动导入 JSON；
- 为 `https://www.ccgoai.com/v1` 和 `https://ccgoai.club/v1` 提供浏览器同源代理。

公开配置默认使用无需全局代理的 `https://ccgoai.club/v1`；`.com` 地址继续保留为备用线路。

## 版本兼容

适配包 **v1.0.2** 支持 Infinite Canvas **v0.15.1** 和 **v0.20.0**。它修复了 v0.20.0 安装时的 `image.ts 的配置导入入口已变化` 错误，并保留官方新增的本地代理功能。适配包自身版本与 Infinite Canvas 版本分别管理。

如果之前安装 v1.0.1 时遇到这个错误，请先更新适配包，再对准备升级的 Infinite Canvas 源码目录重新运行安装和检查；安装成功后重新构建画布。此次安装预检失败不会留下部分补丁，无需清空浏览器数据或重新填写已有渠道。正在使用旧版的用户可以先保留原实例，在独立目录验证新版。

## 支持的公开渠道

| 渠道 | 模型 |
| --- | --- |
| ccgo Adobe | `gpt-image-2` |
| ccgo Azure | `gpt-image-2` |
| ccgo 小香蕉 | `gemini-3.1-flash-image` |
| ccgo 大香蕉 | `gemini-3-pro-image` |

Adobe 与 Azure 使用不同渠道和不同 API Key，但公开模型名都为 `gpt-image-2`。质量请在 Infinite Canvas 的质量控件中选择，不要自行添加 `-low`、`-medium` 或 `-high` 后缀。

## 全新安装

需要 Node.js 20+ 和 Bun，并准备好 Infinite Canvas 官方源码。

```bash
git clone https://github.com/basketikun/infinite-canvas.git
git clone https://github.com/Maren-en/ccgo-infinite-canvas-adapter.git

node ccgo-infinite-canvas-adapter/scripts/install.mjs ./infinite-canvas
node ccgo-infinite-canvas-adapter/scripts/check.mjs ./infinite-canvas

cd infinite-canvas/web
bun install
bun run dev
```

如果已经下载了 Infinite Canvas，只需把最后一个参数换成它的目录：

```bash
node /path/to/ccgo-infinite-canvas-adapter/scripts/install.mjs /path/to/infinite-canvas
```

安装器会先验证全部接入点。发现上游结构变化时会直接停止，不会留下只改了一半的源码。

## 交给 AI 安装

把下面整段话发给 Codex、Claude Code、Cursor 或其他能够操作本机文件和终端的 AI：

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

也可以直接把 [`docs/AI-INSTALL-PROMPT.md`](./docs/AI-INSTALL-PROMPT.md) 发给 AI。

## 首次打开与旧用户

全新安装后，首次打开 Infinite Canvas 会自动显示 `ccgo Adobe`、`ccgo Azure` 和 `ccgo Gemini 香蕉`，不需要手动导入配置文件。分别编辑渠道并填写对应分组的 ccgo API Key，保存后即可进入生图工作台。

安装器只会替换全新或完全未配置的官方默认空渠道。只要用户已经添加过渠道、修改过接口地址或填写过 Key，现有浏览器配置就不会被覆盖。

[`config/ccgo-infinite-canvas-user-config.json`](./config/ccgo-infinite-canvas-user-config.json) 继续作为手动恢复模板和旧版本兼容入口。已有用户需要手动导入时，应先在配置页导出备份。

公开配置不包含 API Key。请勿把已经填写自己 Key 的导出配置上传到 GitHub 或转发给其他人。

Release 下载文件可以使用仓库根目录的 [`SHA256SUMS`](./SHA256SUMS) 校验。

## 跟随官方更新

```bash
git -C infinite-canvas pull
git -C ccgo-infinite-canvas-adapter pull

node ccgo-infinite-canvas-adapter/scripts/install.mjs ./infinite-canvas
node ccgo-infinite-canvas-adapter/scripts/check.mjs ./infinite-canvas
```

安装器可以重复执行。上游普通更新且接入点未变化时，不需要人工合包；如果关键入口变化，安装器会报出具体位置，由维护者只更新适配层。

仓库的 GitHub Actions 每周会在 Infinite Canvas `v0.15.1`、`v0.20.0` 和 `main` 上自动安装、类型检查并构建；适配包测试覆盖 Node.js 20 和 22。类型检查对比安装前后，要求适配层不新增错误；上游已有类型错误不等于本次适配失败。CI 通过代表当前适配层仍可套用，不代表未来所有版本永久兼容。GitHub 可能因仓库长期无活动暂停定时工作流，维护者需在 Actions 中确认其启用状态；失败时可查看保留的类型检查日志。

## 卸载适配层

```bash
node ccgo-infinite-canvas-adapter/scripts/uninstall.mjs ./infinite-canvas
```

卸载器会移除 ccgo 源码接入点和代理配置，但会保留用户配置 JSON，避免误删可能填写过的本地信息。

## 文件说明

| 路径 | 作用 |
| --- | --- |
| `config/` | 可公开下载的无 Key 用户配置 |
| `src/ccgo-image-adapter.ts` | 异步提交、轮询、领取和模型过滤逻辑 |
| `src/ccgo-initial-config.ts` | 首次启动自动初始化空 Key 的 ccgo 渠道 |
| `src/ccgo-vite-proxy.ts` | 本地开发与预览代理 |
| `scripts/install.mjs` | 安全、幂等的一键安装器 |
| `scripts/uninstall.mjs` | 可撤销卸载器 |
| `scripts/check.mjs` | 安装结果检查 |
| `.github/workflows/` | 上游版本自动兼容构建 |

## 维护边界

我们维护的是 ccgo 适配层，不是 Infinite Canvas 产品本身。Infinite Canvas 的画布、界面、数据存储和其他模型能力仍由其上游项目维护。详细边界和升级流程见 [`docs/MAINTENANCE.md`](./docs/MAINTENANCE.md)。

本项目是第三方兼容项目，不是 Infinite Canvas 官方发布，也不隶属于其原作者。
