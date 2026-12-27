# Nocturne Flux · 墨曜流光

**面向 Google Antigravity 桌面端的纯净深空黑曜 Apple 液态玻璃光学 UI 套件**

> **开源衍生与署名声明（GPL-3.0-only）**  
> Built upon [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) by [@RMvdesi](https://github.com/RMvdesi), licensed under [GPL-3.0-only](./LICENSE).  
> Upstream component notices are preserved in [`NOTICE`](./NOTICE) and [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).

<p align="center">
  <img src="../../assets/showcase/01-hero-overview.png" alt="Nocturne Flux 全景视觉效果" width="100%" />
</p>

---

## 核心美学特性一览

| 模块 | 核心视觉与交互升级 | 高清预览 |
| :--- | :--- | :--- |
| **侧栏任务四态呼吸灯** | 柔边净蓝液态玻璃呼吸（思考中保留转圈）→ 完成未读静态蓝 + 发光小蓝点 → 点击退潮；正交叠加 `3px` 暖金琥珀定位柱与 `0.5px` 暖金发丝框，完整联动右键「标为未读/已读」 | [`03-sidebar-liquid-glass.png`](../../assets/showcase/03-sidebar-liquid-glass.png) |
| **暖金亮丝与模型选择器** | 主输入框、模型触发胶囊与模型大弹窗统一 `0.6px` 单道暖金发丝轮廓；`18px/14px/12px` 苹果同心圆角 + 选中冰蓝微光；修复 `极高 / ⚡ 极速` 中文裁切与可视度；内置星空推理滑块与 Orchestrator 折射切工水晶 | [`04-composer-model-crystal.png`](../../assets/showcase/04-composer-model-crystal.png) |
| **极夜丝幕与流光刻度尺** | 彻底移除 ASCII 字母水波与点击水波纹，升级为纯 GPU 合成 **方案 ④ 极夜北极光丝幕 + 28 颗针尖边缘微星** + 底部 `88%` 纯冷柔雾；对话左侧升级为 **方案 A 苹果流光刻度尺**（28px 大热区 + 逢 5 里程碑） | [`05-nordic-mist-and-ruler.png`](../../assets/showcase/05-nordic-mist-and-ruler.png) |
| **苹果原装字体与热重载** | 全 App 统一 macOS 原装 **`SF Pro Display / Text + 苹方（PingFang SC）`** 与代码 **`SF Mono`**；守护进程内置 `1.5s`（`450ms` 防抖）源码热重载引擎，代码同步即刻无闪白刷新 | [`07-typography-and-hotreload.png`](../../assets/showcase/07-typography-and-hotreload.png) |

> 已主动精简移除桌宠、壁纸、思考翻译、元素周期表弹窗与迷你元素键帽等冗余模块，只保留最轻盈克制的深空黑曜光学美学。

---

## 常用维护命令

```bash
npm run inject            # 单次注入当前 Antigravity 窗口
npm run watch             # 前台常驻守护（支持 1.5s 源码与 config.json 自动热同步）
npm run remove            # 停止守护并一键无痕还原原生界面
npm test                  # 运行 17 项编译、V8 语法、样式与状态机端到端回归测试
```

---

## 开源许可与致谢

本项目以 **[GNU General Public License v3.0 only (`GPL-3.0-only`)](./LICENSE)** 开源发布，完整保留上游 [`NOTICE`](./NOTICE) 与 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)。

- **[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)**（核心光学 UI、极光着色器与切工水晶底座）
- **[0DNANCY/agy-claude-style](https://github.com/0DNANCY/agy-claude-style)**（弹簧动效与基础切面，MIT）
- **[LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider)**（星空推理滑块上游，MIT）
