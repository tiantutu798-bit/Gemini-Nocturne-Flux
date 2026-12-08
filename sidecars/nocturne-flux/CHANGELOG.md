# Changelog

## [1.0.0] - 2026-12-08

### 衍生与裁剪说明（Derived from `RMvdesi/obsidian-prism` `v1.0.9-beta.10`）
- **品牌独立化**：命名为 **Nocturne Flux · 墨曜流光**，完整保留 `LICENSE`（`GPL-3.0-only`）、`NOTICE` 与 `THIRD_PARTY_NOTICES.md`。
- **单主题精简**：裁剪 `style.css` 中暖炭玄岩（`warm`）、白昼冷晶（`crystal`）、暖白画册（`alabaster`）与浅色/宿主跟随规则，专注 **深空黑曜（Obsidian Dark）** 与 Smoked Obsidian 切面。
- **保留核心视觉与微动效**：近场边框流光、首页/对话页字符波纹、首页底部光晕、深色语义余晖（极夜琉纱 / 幽邃光晕 + 浓度 + 帧率上限）、五级水墨流式吐字淡入、阻尼弹簧、平滑打字光标、微动态图标、回到底部高速惯性滚落、模型星标着色、用户气泡光学质感（`prism`/`aura`）、双色棱镜权限图标（`duotone`）、扩展面板防闪白与底部终端暗色切面。
- **内置 3D 元素周期表直出**：移除原版外部 DLC 校验降级路径，直接内置完整 3D 元素周期表键盘与光效模块。
- **全新精简骨架**：重写 5 通道编译器（`src/builder.cjs`）、专属极简中文设置面板（`src/runtime/flux-settings-panel.js`）、零依赖 CDP 注入守护（`inject.js` / `remove.js` / `tools/install.cjs`）及 10 项自动化验证测试（`test/verify.test.mjs`）。
