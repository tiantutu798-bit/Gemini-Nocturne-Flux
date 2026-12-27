<div align="center">

<img src="assets/logo.svg" alt="Gemini Nocturne Flux Logo" width="84" />

# Gemini Nocturne Flux · 用量监控 + 墨曜流光整合版

面向 Google Antigravity 2.0、Antigravity IDE 与 Antigravity CLI 的**一站式实时用量监控 + Apple 液态玻璃深空黑曜光学美化整合插件** —— **0 外部 npm 依赖**、**0 上下文 Token 损耗**、**1.5 秒保存即热重载**，只需启用这一个插件即可全套生效。

[![Version](https://img.shields.io/badge/version-v1.6.6-10b981?style=flat-square)](https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux)
[![Stars](https://img.shields.io/github/stars/tiantutu798-bit/Gemini-Nocturne-Flux?style=flat-square&color=f59e0b)](https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux/stargazers)
[![License](https://img.shields.io/badge/license-GPL--3.0--only-3b82f6?style=flat-square)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-177%2F177%20%E5%85%A8%E7%BB%BF-10b981?style=flat-square)](#本地开发)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0%20npm%20%E4%BE%9D%E8%B5%96-10b981?style=flat-square)](#本地开发)
[![Platforms](https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux-6366f1?style=flat-square)](#客户端支持)

[English](README.md) · **简体中文** · [Nocturne Flux 美化模块文档](sidecars/nocturne-flux/README.md)

[**📸 全模块视觉画廊**](#-全模块视觉画廊每一处高定细节一图看尽) · [顶栏与冰曜弹窗](#1-顶栏液态玻璃双胶囊--冰曜液态玻璃下拉面板) · [侧栏四态呼吸灯](#2-侧栏任务四态液态玻璃呼吸灯--暖金琥珀定位柱) · [暖金输入框与模型菜单](#3-暖金亮丝输入框苹果同心圆角模型选择器与切工水晶) · [极夜丝幕与刻度尺](#4-极夜北极光丝幕88-冷调纯柔雾与苹果流光刻度尺) · [全屏羽翼余晖与每轮账本](#5-跨重启全屏羽翼余晖--每轮实测额度扣减账本) · [苹果原装字体与热重载](#6-全-app-苹果原装字体与-15s-自动热重载) · [安装](#安装)

<br />

<img src="assets/showcase/01-hero-overview.png" alt="Gemini Nocturne Flux 深空黑曜光学流光与实时用量监控全景" width="100%" />

<br />

[下载源码压缩包 (`main.zip`)](https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux/archive/refs/heads/main.zip) · [用量监控上游 (`yuhuan-dev/antigravity-usage-monitor`)](https://github.com/yuhuan-dev/antigravity-usage-monitor) · [光学流光上游 (`RMvdesi/obsidian-prism`)](https://github.com/RMvdesi/obsidian-prism)

</div>

---

> [!IMPORTANT]
> 本整合仓库采用 **GNU GPL v3.0 only** 开源协议，通过 [`mcp_config.json`](mcp_config.json) 并行托管两个 **0 Token 损耗**的 MCP 宿主保活入口：实时用量与额度监控（[`sidecars/panel/`](sidecars/panel/)，衍生自 [`yuhuan-dev/antigravity-usage-monitor`](https://github.com/yuhuan-dev/antigravity-usage-monitor)）以及纯净深空黑曜光学美化（[`sidecars/nocturne-flux/`](sidecars/nocturne-flux/README.md)，衍生自 [`RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism)）。全程纯内存 CDP 热注入，**零修改 `app.asar`**；完整法定署名与上游声明保留于 [`LICENSE`](LICENSE)、[`NOTICE`](NOTICE) 与 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。

---

## 📸 全模块视觉画廊（每一处高定细节一图看尽）

### 1. 顶栏液态玻璃双胶囊 + ① 冰曜液态玻璃下拉面板

<img src="assets/showcase/02-topbar-and-popover.png" alt="顶栏液态玻璃双胶囊与冰曜液态玻璃下拉全景面板" width="100%" />

- **方案 A · 顶栏液态玻璃双胶囊**：左侧独立「运行中」胶囊亮起通透冰蓝玻璃与声纳波纹圆点；右侧 5 槽额度胶囊（`G周 | G5h | C周 | C5h | 上下文`）采用高对比纯白字体、去掉冗余 `%`，配合蓝 → 琥珀 → 红连续渐变圆环一眼洞悉余量。
- **方案 ① · 冰曜液态玻璃下拉浮层**：`20px` 苹果大圆角外框 + `14px` 同心微玻璃内卡 + `0.75px` 顶部折射高光棱 + 独立 GPU 合成层零频闪，全面覆盖悬停速览、点击展开面板与多会话实时看板。
- **Apple 风格 7 段 / 5 段重置倒计时条**：将周限（7 段）与 5 小时（5 段）重置倒计时化为细长圆角分段进度条，冷蓝/临近翠绿语义色让你无需读字、余光即知重置进度。

---

### 2. 侧栏任务四态液态玻璃呼吸灯 × 暖金琥珀定位柱

<img src="assets/showcase/03-sidebar-liquid-glass.png" alt="侧栏任务四态液态玻璃呼吸灯与暖金琥珀定位柱" width="100%" />

- **正交双信号体系，永不互相遮盖**：**柔边净蓝液态玻璃**代表任务思考/完成未读，**左侧 `3px` 暖金琥珀光柱 + `0.5px` 极细暖金发丝外轮廓**代表当前选中行——即使正在思考中选中，依然清晰可辨。
- **全状态闭环与原生未读联动**：后台思考中呼吸闪烁（保留右侧转圈） → 思考完成静谧定格液态蓝 + 发光小蓝点 → 点击进入已读平滑退潮；全面兼容 Antigravity 原生未读及右键 **「标为未读 / 标为已读」**，绝不出现双蓝点。

---

### 3. 暖金亮丝输入框、苹果同心圆角模型选择器与切工水晶

<img src="assets/showcase/04-composer-model-crystal.png" alt="暖金琥珀亮丝输入框、同心圆角模型菜单、星空滑块与切工水晶" width="100%" />

- **单道 `0.6px` 暖金琥珀亮丝**：主输入框外框、左下角模型触发胶囊与模型大弹窗三处统一极细暖金发丝轮廓，在深空冷调背景衬托下呈现出精致的贵金属质感。
- **苹果同心圆角 + 选中冰蓝微光**：外框 `18px` → 推理滑块卡片 `14px` → 模型选项行 `12px`，当前激活模型亮起通透冰蓝微光；彻底修复中文 `极高` 底部被裁切与右下角 `⚡ 极速` 偏暗发灰问题。
- **星空推理滑块 & 折射切工水晶**：内置星空推理等级滑块并支持跨模型记忆，Orchestrator 模式自动切换折射切工水晶条（已彻底精简移除厚重的 3D 元素周期表与迷你元素键帽）。

---

### 4. 极夜北极光丝幕、88% 冷调纯柔雾与苹果流光刻度尺

<img src="assets/showcase/05-nordic-mist-and-ruler.png" alt="极夜北极光丝幕、88% 冷调纯柔雾与方案 A 苹果流光刻度尺" width="100%" />

- **方案 ④ · 极夜北极光丝幕（零字母 · 零水波纹 · 零 WebGL2 占用）**：彻底移除旧版 ASCII 字母点阵水波与僵硬点击圈，改用双层纯 GPU 合成冷青蓝丝幕 + 28 颗边缘针尖微星（`<= 1.2px`，自动避开正文阅读区），保留 3D 阻尼视差与流式/失焦自动休眠。
- **底部 `88%` 纯冷柔雾极光**：关闭着色器里杂乱的斜点网（`halftone`），将高度收敛至贴底 `24%` 并提纯为冰蓝 × 极光青 × 幽靛柔雾，与顶部极夜丝幕上下呼应。
- **方案 A · 苹果流光刻度尺**：将对话左侧微小难点的圆点升级为带 `28px` 隐形大热区的精密刻度尺，逢 5 轮自动加长里程碑刻度，悬停弹簧伸长亮起冰蓝流光并弹出消息预览卡。

---

### 5. 跨重启全屏《羽翼余晖》 × 每轮实测额度扣减账本

<img src="assets/showcase/06-afterglow-and-turn-ledger.png" alt="跨重启全屏羽翼余晖仪式感与每轮实测额度扣减账本" width="100%" />

- **跨重启全屏《羽翼余晖》仪式感**：5 小时配额回满时触发**冰蓝双翼光辉**，周限回满时触发**极光紫双翼光辉**，光辉从顶栏胶囊最亮处向整个 Antigravity 窗口柔和铺展渐暗；支持彻底退出 App 重启后自动检测满血补播，播完前端回执落盘绝不重复乱闪。
- **每轮实测额度扣减账本（`TurnQuotaLedger`）**：每轮 AI 回答结束后在下方自动呈现 3 行精炼账单，拆解 `[主控]` / `[子代理]` / `[压缩]` 模型调用分布、对应额度池真实扣减（自动追踪 5–45 秒服务端延迟上报并拦截跨账号/重置基准跳变）以及本轮上下文净变化。

---

### 6. 全 App 苹果原装字体与 1.5s 自动热重载

<img src="assets/showcase/07-typography-and-hotreload.png" alt="全 App 苹果原装字体、1.5s 自动热重载与单插件双核架构" width="100%" />

- **全 App 统一 macOS 苹果原装字体**：移除原本的 `Google Sans` 与 `Newsreader`，将对话正文、标题、侧栏、模型菜单、输入框、设置页、顶栏胶囊及下拉浮层全部统一为 **`SF Pro Display / Text + 苹方（PingFang SC）`** + 等宽对齐数字（`tabular-nums`），代码块默认 **`SF Mono`**。
- **双侧栏内置 1.5s 零闪白热重载（Hot Reload）**：`nocturne-flux` 与 `panel` 守护均内置 `450ms` 防抖源码签名监测（排除 `config.json` 与日志），后续拉取或修改代码后 1–2 秒内自动无感刷新全窗口，告别反复手动「禁用 → 启用」。

---

## 多客户端与完整面板实拍

<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/preview.png" alt="Antigravity 2.0 桌面端四标签完整监控面板" width="100%" />
      <br />
      <b>Antigravity 2.0 桌面端 · 四标签完整监控面板</b>
      <br />
      <sub>实时概览 · 用量统计 · 调用明细 · 偏好设置</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/ide-preview.png" alt="Antigravity IDE 顶栏胶囊与悬停速览" width="100%" />
      <br />
      <b>Antigravity IDE · 顶栏胶囊与悬停浮层</b>
      <br />
      <sub>原生融入工作台顶栏，零修改 <code>app.asar</code></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="assets/cli-preview.png" alt="Antigravity CLI 原生底部 statusLine 胶囊" width="100%" />
      <br />
      <b>Antigravity CLI (<code>agy</code>) · 24-bit ANSI 底栏</b>
      <br />
      <sub>终端单行透明实时速率、首字延迟与上下文占比</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/analytics.png" alt="历史用量统计与模型分布" width="100%" />
      <br />
      <b>历史用量统计与缓存命中分析</b>
      <br />
      <sub>支持今日 / 7天 / 30天 / 自定义区间与客户端归因</sub>
    </td>
  </tr>
</table>

<details>
<summary>查看更多子标签页与输入框停靠模式实拍</summary>

<table>
  <tr>
    <td align="center" width="33.3%">
      <img src="assets/context.png" alt="实时概览与 10 通道上下文" />
      <br />
      <b>实时概览与上下文拆解</b>
    </td>
    <td align="center" width="33.3%">
      <img src="assets/subagents.png" alt="调用明细与子代理归并" />
      <br />
      <b>调用明细与子代理</b>
    </td>
    <td align="center" width="33.3%">
      <img src="assets/composer-quota-bar.png" alt="输入框底部停靠模式" />
      <br />
      <b>输入框停靠模式</b>
    </td>
  </tr>
</table>

</details>

---

## 连续蓝 → 琥珀 → 红余量色语义

顶栏圆环与下拉面板进度条共用 [`resolveQuotaRemainingColor()`](sidecars/panel/src/core/formatters.js) 连续 5 锚点插值：

| 剩余额度 | 十六进制色值 | 视觉语义 |
| :---: | :---: | :--- |
| **100%** | `#3b82f6` | 纯净主蓝 —— 满额充裕 |
| **75%** | `#4e8ff7` | 柔和晴蓝 —— 轻度使用，状态健康 |
| **50%** | `#f59e0b` | 暖调琥珀 —— 已消耗约一半 |
| **25%** | `#f97316` | 鲜明橘橙 —— 余量偏低，留意分段重置条 |
| **0%** | `#ef4444` | 警戒绯红 —— 额度见底 |

---

## 客户端支持

| 客户端 / 运行环境 | 状态胶囊 / 底栏 | 光学美化套件 | 离线 SQLite 与日志 | 按模型上下文限制 | 修改 `app.asar` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Antigravity 2.0 桌面端** | 顶栏 / 输入框停靠 | 全套 Nocturne Flux | 支持 | 请求级重写钩子 | 否 |
| **Antigravity IDE** | 顶栏 / 输入框停靠 | 扩展面板主题同步 | 支持 | 请求级重写钩子 | 否 |
| **Antigravity CLI (`agy`)** | 终端底栏 `statusLine` | — | 支持（`node:sqlite` + `.pbtxt`） | `AGY_CLI_AUTO_COMPACT_OVERRIDE` | 否 |
| **无头服务器 / SSH 远程** | 终端底栏 `statusLine` | — | 支持 | `AGY_CLI_AUTO_COMPACT_OVERRIDE` | 否 |

---

## 安装

插件目录名请保持为 `usage-monitor`，**无需运行 `npm install`**。

### 方式一：Git 克隆（推荐）

```bash
# macOS / Linux
git clone https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux.git ~/.gemini/config/plugins/usage-monitor
```

```powershell
# Windows PowerShell
git clone https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux.git "$env:USERPROFILE\.gemini\config\plugins\usage-monitor"
```

### 方式二：下载源码压缩包

下载 [`main.zip`](https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux/archive/refs/heads/main.zip)，解压至 `~/.gemini/config/plugins/` 并将文件夹重命名为 `usage-monitor`。

---

## 使用与外观定制

1. 打开 Antigravity 左侧边栏 **Customizations → Installed**，开启 `usage-monitor`（`用量与额度监控`）。
2. **外观开关热调**：打开 **设置 → 外观**，滑至底部展开「**Nocturne Flux · 墨曜流光**」，可直接微调极夜北极光丝幕浓度、侧栏呼吸灯风格、苹果流光刻度尺、推理滑块与代码字体，改完即刻生效。
3. **远程 / 独立 Web 服务**：

```bash
# 启动本地独立面板（默认监听 127.0.0.1:8787）
node ~/.gemini/config/plugins/usage-monitor/sidecars/panel/standalone.mjs --port 8787

# SSH 端口转发后本地访问 http://localhost:8787
ssh -L 8787:127.0.0.1:8787 user@your-server
```

<details>
<summary>更新方式、模型价格表与数据持久化说明</summary>

- **一键热更新**：执行 `git -C ~/.gemini/config/plugins/usage-monitor pull --ff-only` 后，内置 1.5s 自动热重载引擎将自动无缝加载最新界面，无需手动重启。
- **模型阵容与价格表**：内置最新 [`pricing-catalog.json`](pricing-catalog.json)（`2026.12.23.2`），完整识别 `Gemini Neon`、`Gemini Carbon`、`Gemini Helium`、`Gemini Hydrogen`、`Orchestrator`、`Claude Opus/Sonnet 5.5` 与 `GPT-6.2/6.3`。
- **数据隔离**：监控统计缓存存放在 `~/.gemini/antigravity/sidecar_data/usage-monitor/`，外观配置存放在 `sidecars/nocturne-flux/config.json`，升级绝不丢失历史账本与偏好设置。

</details>

---

## 本地开发

全部模块采用纯 Node.js（建议 22.5+）与原生 Web Components 编写，**零第三方 npm 依赖**：

```bash
# 1. 构建并运行用量监控面板全套测试（160 项）
cd sidecars/panel
npm run build
npm test

# 2. 运行墨曜流光光学 UI 回归测试（17 项）
cd ../nocturne-flux
npm test
```

## 开源协议与致谢

- 用量监控上游：[`yuhuan-dev/antigravity-usage-monitor`](https://github.com/yuhuan-dev/antigravity-usage-monitor)（`Copyright (C) 2026 yuhuan-dev`）
- 光学流光上游：[`RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism)（及 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) 所列全部 MIT 子组件）
- 本整合衍生版严格遵循 **[GNU General Public License v3.0 only (`GPL-3.0-only`)](LICENSE)** 开源协议。
