# ccgo × Infinite Canvas 生图兼容配置

这是供 **ccgo 兼容版 Infinite Canvas** 使用的生图渠道配置，帮助用户快速接入 ccgo 的 Adobe、Azure 和 Gemini 香蕉生图渠道。

配置文件为可公开审查的纯 JSON，不包含 API Key、账号、余额或其他用户隐私。用户需要在导入后自行填写自己的 ccgo API Key。

> 本项目是第三方兼容配置，不是 Infinite Canvas 官方发布，也不隶属于其原作者。

## 下载

- [下载 ccgo 兼容配置](./config/ccgo-兼容infinite-canvas-user-config.json)

在 GitHub 打开文件后，可点击右上角下载按钮，或进入本仓库的 Releases 下载对应版本。

## 重要说明

此配置需要配合 **ccgo 兼容版 Infinite Canvas** 使用。原版 Infinite Canvas v0.15.1 没有内置 ccgo 所需的同源代理、异步任务轮询和结果领取兼容逻辑，单独导入本 JSON 不能保证正常调用。

导入配置会替换 Infinite Canvas 当前的渠道配置与用户偏好。已有配置的用户请先点击 **配置 → 导出配置** 进行备份。

## 支持的渠道

| 渠道 | 模型 | 用途 |
| --- | --- | --- |
| ccgo Adobe | `gpt-image-2` | 支持低、中、高质量及常用尺寸 |
| ccgo Azure | `gpt-image-2` | 适合高质量、2K 和 4K 生图 |
| ccgo Gemini 香蕉 | `gemini-3.1-flash-image` | 小香蕉，速度优先 |
| ccgo Gemini 香蕉 | `gemini-3-pro-image` | 大香蕉，质量优先 |

Adobe 和 Azure 对外均使用模型名 `gpt-image-2`，渠道由对应 API Key 的分组决定。质量档位请在工作台的 **质量** 选项中选择，不要自行添加 `-low`、`-medium` 或 `-high` 模型后缀。

## 使用方法

1. 安装或打开 ccgo 兼容版 Infinite Canvas。
2. 下载本仓库中的 `ccgo-兼容infinite-canvas-user-config.json`。
3. 打开 Infinite Canvas，进入 **配置**。
4. 老用户先点击 **导出配置** 备份当前设置。
5. 点击 **导入配置**，选择下载的 JSON 文件。
6. 分别编辑需要使用的渠道，填写该渠道对应的 ccgo API Key，然后保存。
7. 进入 **生图工作台**，选择渠道、模型、质量和尺寸后开始生成。

不使用的渠道可以不填写 Key，也可以直接删除。不要把 Adobe、Azure 或 Gemini 分组的 Key 填到错误的渠道中。

## 建议首次测试

首次接入建议先使用以下配置验证：

- 提示词：`未来主义都市天际线`
- 张数：1 张
- 比例：1:1
- 质量：中
- 模型：所选渠道对应的公开模型

确认 1K/中档能够正常生成后，再测试高质量或 4K。高质量和 4K 生成时间可能较长，兼容脚本会自动提交异步任务、轮询状态并领取结果，请勿重复点击生成。

## 常见问题

### 拉取模型时显示很多无关模型

请确认使用的是 ccgo 兼容版。兼容版会在 Adobe、Azure 渠道中只显示 `gpt-image-2`，Gemini 香蕉渠道中只显示两个香蕉模型。

### 提示 `Unknown parameter: 'response_format'`

说明使用了旧版配置。请重新下载本仓库的最新版配置。当前 v3 适配脚本不会向异步生图接口传递该字段。

### 提示读取模型失败

请依次检查：

1. 是否使用 ccgo 兼容版 Infinite Canvas；
2. 接口地址是否为 `https://www.ccgoai.com/v1` 或受支持的 `https://ccgoai.club/v1`；
3. API Key 是否有效且具有对应模型权限；
4. 地址末尾是否只包含一次 `/v1`。

### 同一个 `gpt-image-2` 为什么价格不同

Adobe 和 Azure 的模型名相同，但渠道、质量档位和尺寸会影响计费。请以工作台实际选择的渠道、质量和尺寸为准。

### 配置文件里包含 API Key 吗

不包含。仓库中的三个渠道 Key 均为空。API Key 只由用户在本地导入后自行填写，请勿把填写过 Key 的配置再次上传或转发。

## 文件校验

当前配置文件 SHA-256：

```text
f62e60db39a6758f544a956dfae2e26af21beec94ad895ea0037fa09d5d155d3  ccgo-兼容infinite-canvas-user-config.json
```

也可以查看仓库根目录的 [`SHA256SUMS`](./SHA256SUMS)。文件版本更新后，校验值会同步更新。

## 安全建议

- 仅从本 GitHub 仓库或正式 Release 下载配置；
- 导入前可以直接打开 JSON 检查内容；
- 不要向任何人提供自己的 API Key；
- 不要上传或分享已经填写 API Key 的导出配置；
- 对配置内容有疑问时，以仓库源码和 Release 校验值为准。

## 上游项目

Infinite Canvas 原项目：<https://github.com/basketikun/infinite-canvas>

