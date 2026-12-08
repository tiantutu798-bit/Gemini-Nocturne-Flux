# Nocturne Flux · 墨曜流光

**面向 Google Antigravity 桌面端的纯净深空黑曜光学流光 UI 与 3D 元素周期表插件**

> **开源衍生与署名声明（GPL-3.0）**  
> Built upon [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) by [@RMvdesi](https://github.com/RMvdesi), licensed under [GPL-3.0-only](./LICENSE).  
> Upstream component notices are preserved in [`NOTICE`](./NOTICE) and [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).  
> 本项目为独立开源社区衍生版，与 Google LLC 及原项目官方发布无隶属或背书关系。

---

## 设计理念

相比功能大而全的套件，**Nocturne Flux（墨曜流光）** 专注做减法——彻底剥离桌宠、壁纸、思考翻译、配额遥测、Omni 文件检视、行内 Diff、项目分区、Chat 模式等非视觉业务模块，以及暖炭/浅色系等其余 3 套主题，**只保留最精华的深空黑曜光学质感、流光微动效、推理切工水晶与内置 3D 元素周期表**。

---

## 核心特性

### 1. 深空黑曜主题 & Smoked Obsidian 光学切面
- **纯深空黑曜单主题**：精简裁剪掉其余 3 套深浅主题，统一冷调深空底色（`#09090B` / `#0E0E11`）与 Smoked Obsidian 烟熏切面。
- **质感与排版定制**：
  - 5 档强调色倾向：跟随模型 / 钴蓝 / 鸢尾紫 / 琥珀金 / 极简单色
  - 3 档全局圆角：利落锐角 / 均衡标准 / 柔和圆润
  - 代码等宽字体与编程连字（`=>`、`!==`、`>=`）
  - 4 档环境氛围光浓度（`0%` / `35%` / `70%` / `100%`）

### 2. 流光、极光与细腻微动效
- **近场边框流光**：鼠标靠近交互边界时的光学折射高光。
- **首页地平线字符波纹 & 对话页字符波纹 & 首页底部光晕**：WebGL2 字符点阵与 `OffscreenCanvas` 后台渲染，支持独立调节对话页波纹强度与首页光晕。
- **深色语义余晖**：对话页底部极光，支持「极夜琉纱 / 幽邃光晕」双材质与三档浓度，空闲自动 `0fps` 休眠，支持目标刷新帧率上限（`60` / `120` / `180` / 原生满帧）。
- **五级水墨流式吐字淡入**：基于原生 `CSS.highlights`，零 DOM 篡改、零回流。
- **阻尼弹簧动画 & 平滑打字光标 & 微动态图标 & 回到底部高速惯性滚落**（手拨滚轮即刻中断）。

### 3. 气泡、图标与局部色彩统一
- **用户消息气泡光学质感**：支持 `prism`（棱镜切面）/ `aura`（极光晕染）/ `classic`。
- **双色棱镜权限图标**：`duotone` 双色扁平风格图标。
- **模型星标 & 问候标志着色**：首页问候星标着色与状态栏 WebGL2 棱镜徽标。
- **扩展面板防闪白 & 终端区美化**：向右侧 `plugin://*` 扩展面板同步 24 项深空变量，统一底部终端暗色切面。

### 4. 内置 3D 元素周期表 & 推理切工水晶
- **内置完整 3D 元素周期表模型选择器（无需额外 DLC）**：长按底部模型按钮即可呼出带 3D 立体键帽、PBR 材质、OLED 状态屏与微音效的元素周期表；短按仍保留原生下拉列表。
- **推理等级星空滑块 & Orchestrator 切工水晶**：模型菜单内置星空滑块并支持跨模型记忆推理档位；切换 Orchestrator 时自动变为折射光线的切工水晶条。

### 5. 专属极简中文外观设置面板
- 自动挂载至 Antigravity **设置 (Settings) → 外观 (Appearance)** 底部，仅展示保留的 21 项视觉开关，修改即刻热生效并原子写入本地 `config.json`。

---

## 快速开始

> **环境要求**：`Node.js >= 22.0.0`（零第三方 `npm install` 依赖）  
> **使用提示**：AI 助手可协助你拉取仓库、修改 `config.json`、定制样式与跑测试；但**带 `--remote-debugging-port=0` 启动 Antigravity 以及启动 CDP 注入守护**，请由你本人在外部终端执行，避免宿主重启导致当前 AI 对话中断或越过安全边界。

### 1. 确保 Antigravity 开启本地 CDP 调试端口
自 `Antigravity v2.33.0+` 起，需带 `--remote-debugging-port=0` 启动客户端：

```bash
# macOS
open -a "/Applications/Antigravity.app" --args --remote-debugging-port=0

# Windows (PowerShell)
& "$env:LOCALAPPDATA\Programs\Antigravity\Antigravity.exe" --remote-debugging-port=0
```

### 2. 安装并启动后台常驻守护（推荐）

```bash
git clone <你的仓库地址>
cd nocturne-flux

# 部署至独立目录 ~/.nocturne-flux 并启动后台守护（零侵入宿主插件目录）
npm run install:plugin

# 检查运行状态
npm run status
```

### 3. 常用开发与维护命令

```bash
npm run inject            # 单次实时注入当前打开的 Antigravity 窗口
npm run watch             # 前台常驻守护模式（自动跟随刷新、新窗口与配置热同步）
npm run remove            # 停止守护并一键无痕还原原生界面
npm run uninstall:plugin  # 完整卸载已部署的本地插件
npm test                  # 运行构建打包、单主题校验、V8 语法与合规测试
```

---

## 项目结构

```text
nocturne-flux/
├── style.css                      # 裁剪后的纯深空黑曜主题 + Smoked Obsidian 光学切面样式
├── inject.js / remove.js          # CDP 注入守护与一键无痕还原入口
├── src/
│   ├── builder.cjs                # 精简 5 通道编译器（Core / 3D 周期表 / 推理水晶 / 工作台 / 气泡图标）
│   ├── config/config.cjs          # 精简配置 Schema 与原子存储（锁定深空黑曜与 3D 周期表）
│   ├── cdp/transport.cjs          # CDP WebSocket 会话与窗口过滤
│   ├── compiler/                  # CSS 压平压缩与 GLSL 着色器压缩
│   └── runtime/                   # 核心运行底座 + flux-settings-panel.js 极简设置面板 + visual-accents.js
├── vendor/
│   ├── periodic-picker/           # 内置完整 3D 元素周期表全部模块（零外部 DLC）
│   ├── effort-slider/             # 推理等级星空滑块与模型同步
│   └── workbench/                 # 滚动条裁切辅助
├── tools/install.cjs              # 本地插件部署、后台常驻与自检脚本
├── test/verify.test.mjs           # 10 项自动化测试套件
├── LICENSE / NOTICE / THIRD_PARTY_NOTICES.md
└── CHANGELOG.md
```

---

## 开源许可与致谢

本项目以 **[GNU General Public License v3.0 (`GPL-3.0-only`)](./LICENSE)** 开源发布，完整保留上游 [`NOTICE`](./NOTICE) 与 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)。

特别鸣谢：
- **[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)**（核心光学 UI、WebGL2 波纹/极光/切工水晶与 3D 元素周期表设计及实现）
- **[0DNANCY/agy-claude-style](https://github.com/0DNANCY/agy-claude-style)**（基础配色、弹簧动画与波纹底座，MIT）
- **[LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider)**（推理等级滑块上游组件，MIT）
