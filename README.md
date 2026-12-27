<div align="center">

<img src="assets/logo.svg" alt="Gemini Nocturne Flux Logo" width="84" />

# Gemini Nocturne Flux · Usage Monitor + Optical UI Suite

All-in-one local usage, speed, context, and quota monitor + Apple Liquid Glass **Obsidian Dark** optical UI suite for Google Antigravity 2.0, Antigravity IDE, and Antigravity CLI — **0 npm dependencies**, **0 context tokens**, **1.5s auto hot-reload**, single plugin toggle.

[![Version](https://img.shields.io/badge/version-v1.6.6-10b981?style=flat-square)](https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux)
[![Stars](https://img.shields.io/github/stars/tiantutu798-bit/Gemini-Nocturne-Flux?style=flat-square&color=f59e0b)](https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux/stargazers)
[![License](https://img.shields.io/badge/license-GPL--3.0--only-3b82f6?style=flat-square)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-177%2F177%20passing-10b981?style=flat-square)](#local-development)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0%20npm%20packages-10b981?style=flat-square)](#local-development)
[![Platforms](https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux-6366f1?style=flat-square)](#client-support)

**English** · [简体中文完整视觉文档 (README.zh-CN.md)](README.zh-CN.md) · [Nocturne Flux 模块说明](sidecars/nocturne-flux/README.md)

[**📸 Visual Showcase Gallery**](#-visual-showcase-gallery) · [Topbar & Popover](#1-titlebar-liquid-glass-dual-capsules--ice-obsidian-popover) · [Sidebar 4-State Glow](#2-apple-27-liquid-glass-sidebar-4-state-breathing--amber-rail) · [Composer & Model Picker](#3-amber-hairline-composer-concentric-model-picker--cut-crystal) · [Nordic Mist & Ruler](#4-subtle-nordic-mist-88-cool-aura--apple-navigation-ruler) · [Afterglow & Turn Ledger](#5-cross-restart-fullscreen-afterglow--per-turn-quota-ledger) · [Typography & Hot-Reload](#6-macos-native-apple-typography--15s-auto-hot-reload) · [Installation](#installation)

<br />

<img src="assets/showcase/01-hero-overview.png" alt="Gemini Nocturne Flux Full-Window Visual Overview" width="100%" />

<br />

[Download Source ZIP (`main.zip`)](https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux/archive/refs/heads/main.zip) · [Usage Monitor Upstream (`yuhuan-dev/antigravity-usage-monitor`)](https://github.com/yuhuan-dev/antigravity-usage-monitor) · [Optical UI Upstream (`RMvdesi/obsidian-prism`)](https://github.com/RMvdesi/obsidian-prism)

</div>

---

> [!IMPORTANT]
> Licensed under **GNU GPL v3.0 only**. This unified single-plugin suite combines the dual-pool usage & speed monitor (`sidecars/panel/`, derived from [`yuhuan-dev/antigravity-usage-monitor`](https://github.com/yuhuan-dev/antigravity-usage-monitor)) with the curated **Nocturne Flux** optical UI suite (`sidecars/nocturne-flux/`, derived from [`RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism)). Both sidecars run as **0-token MCP Stdio supervisors** under a single plugin toggle (`mcp_config.json`), without modifying `app.asar`. Full legal notices and upstream attributions are preserved in [`LICENSE`](LICENSE), [`NOTICE`](NOTICE), and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

---

## 📸 Visual Showcase Gallery

Every redesigned surface, state machine, lighting layer, and interaction upgrade at a glance:

### 1. Titlebar Liquid Glass Dual Capsules & Ice-Obsidian Popover

<img src="assets/showcase/02-topbar-and-popover.png" alt="Titlebar Liquid Glass Dual Capsules and Ice-Obsidian Overview Popover" width="100%" />

- **Dual Liquid Glass Capsules**: Independent left running-session pill with ice-blue glass & sonar pulse; right 5-slot quota pill (`G周 | G5h | C周 | C5h | Context`) with crisp pure-white labels, zero `%` clutter, and continuous blue → amber → red circular rings.
- **Ice-Obsidian Glass Popover**: `20px` outer radius, `14px` concentric inner glass cards, `0.75px` specular top highlight, GPU-composited anti-flicker rendering across Hover HUD, Full Popover, and Multi-Session Board.
- **Apple Segmented Reset Countdown**: 7-segment (weekly) and 5-segment (5h) slim pill bars with semantic cool-blue / soon-emerald fills so reset timing is legible at a glance.

---

### 2. Apple 27 Liquid Glass Sidebar 4-State Breathing & Amber Rail

<img src="assets/showcase/03-sidebar-liquid-glass.png" alt="Sidebar 4-State Liquid Glass Breathing Glow and Warm Amber Selection Rail" width="100%" />

- **Orthogonal Dual-Signal System**: Soft Liquid Glass blue communicates **task activity / unread completion**, while the `3px` warm amber light bar + `0.5px` amber hairline frame communicates **current selection** — they layer cleanly without ever overwriting each other.
- **Native Unread Sync**: Automatically synchronizes with Antigravity native unread markers and right-click **"Mark as unread / read"** without duplicating dots.

---

### 3. Amber Hairline Composer, Concentric Model Picker & Cut-Crystal

<img src="assets/showcase/04-composer-model-crystal.png" alt="Warm Amber Hairline Composer, Apple Concentric Model Picker, Starfield Effort Slider and Cut-Crystal Bar" width="100%" />

- **0.6px Warm Amber Hairline**: Unified ultra-thin amber contour around the main composer card, model trigger pill, and model selector overlay.
- **Apple Concentric Radii & Ice-Blue Selected Glow**: `18px` shell → `14px` effort card → `12px` menu rows, with ice-blue liquid glass glow on the active model and complete CJK descender/visibility fixes for `极高` and `⚡ 极速`.
- **Starfield Slider & Cut-Crystal Bar**: Built-in starfield reasoning slider plus refractive cut-crystal bar for Orchestrator (heavy 3D periodic table & mini keycaps removed for peak responsiveness).

---

### 4. Subtle Nordic Mist, 88% Cool Aura & Apple Navigation Ruler

<img src="assets/showcase/05-nordic-mist-and-ruler.png" alt="Subtle Nordic Mist Background, 88% Cool Soft-Mist Bottom Aura and Apple Luminous Navigation Ruler" width="100%" />

- **Subtle Nordic Mist Background**: Pure GPU-composited dual-layer northern cool mist + 28 needle-fine edge stars (`<= 1.2px`, zero ASCII glyph waves, zero click rings, zero WebGL2 slot usage), with silky 3D mouse parallax and automatic streaming/blur sleep.
- **88% Pure Cool Soft-Mist Bottom Aura**: Disabled harsh halftone dot-matrix mesh in the horizon shader and converged height to `24%` with smooth top feathering.
- **Apple Luminous Navigation Ruler**: Replaces tiny sidebar dots with a `28px` invisible hit-zone ruler, elongated 5-turn milestones, spring hover expansion, and floating message preview cards.

---

### 5. Cross-Restart Fullscreen Afterglow & Per-Turn Quota Ledger

<img src="assets/showcase/06-afterglow-and-turn-ledger.png" alt="Cross-Restart Fullscreen Wing Afterglow and Per-Turn Quota Deduction Ledger" width="100%" />

- **Cross-Restart Fullscreen *Wing Afterglow***: 5h resets bloom in **ice-blue** and weekly resets bloom in **aurora-purple**, radiating softly from the topbar capsule across the entire Antigravity window. Persisted state triggers playback even after a full app quit & cold relaunch, then acknowledges playback so it never double-flashes.
- **Per-Turn Observed Quota Ledger (`TurnQuotaLedger`)**: Inline 3-row card beneath every completed AI response showing `[Main]` / `[Subagent]` / `[Compact]` model breakdown, observed pool drops (`G5h / G周 / C5h / C周`) with 5–45s delayed-report reconciliation, and net context delta.

---

### 6. macOS Native Apple Typography & 1.5s Auto Hot-Reload

<img src="assets/showcase/07-typography-and-hotreload.png" alt="macOS Native SF Pro + PingFang SC Typography, 1.5s Auto Hot-Reload and Zero-Dependency Architecture" width="100%" />

- **App-Wide Native Apple Fonts**: Replaces `Google Sans` / `Newsreader` across chat prose, headings, sidebars, composer, model picker, settings, titlebar capsules, and popovers with macOS native **`SF Pro Display / Text + PingFang SC`** (`tabular-nums`) and **`SF Mono`** for code blocks.
- **Dual-Sidecar 1.5s Auto Hot-Reload**: Both `nocturne-flux` (`inject.js`) and `panel` (`bridge-daemon.mjs`) monitor source file signatures (`mtime + size`, `450ms` debounce, ignoring `config.json` and logs) and hot-reload all windows seamlessly in ~1.5s without needing manual Disable → Enable.

---

## Multi-Client & Full Panel Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/preview.png" alt="Antigravity 2.0 Desktop Overview and 4-Tab Popover" width="100%" />
      <br />
      <b>Antigravity 2.0 Desktop · Full 4-Tab Panel</b>
      <br />
      <sub>Live Overview, Usage Statistics, Call Details &amp; Preferences</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/ide-preview.png" alt="Antigravity IDE Titlebar Capsule and Hover Overview" width="100%" />
      <br />
      <b>Antigravity IDE · Titlebar Capsule &amp; Hover HUD</b>
      <br />
      <sub>Docked inside workbench titlebar with zero <code>app.asar</code> edits</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="assets/cli-preview.png" alt="Antigravity CLI Native statusLine Capsule" width="100%" />
      <br />
      <b>Antigravity CLI (<code>agy</code>) · 24-bit ANSI statusLine</b>
      <br />
      <sub>Single-line transparent terminal bar with TPS, TTFT &amp; context</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/analytics.png" alt="Historical Usage Statistics and Model Breakdown" width="100%" />
      <br />
      <b>Historical Usage Statistics &amp; Cache Analytics</b>
      <br />
      <sub>Hourly/daily trends, cache savings, client &amp; model attribution</sub>
    </td>
  </tr>
</table>

<details>
<summary>More legacy &amp; sub-tab captures (Live Overview, Call Details &amp; Subagents, Composer Mode)</summary>

<table>
  <tr>
    <td align="center" width="33.3%">
      <img src="assets/context.png" alt="Live Overview and Quotas" />
      <br />
      <b>Live Overview</b>
    </td>
    <td align="center" width="33.3%">
      <img src="assets/subagents.png" alt="Call Details and Subagents" />
      <br />
      <b>Call Details &amp; Subagents</b>
    </td>
    <td align="center" width="33.3%">
      <img src="assets/composer-quota-bar.png" alt="Composer Bar Dock Mode" />
      <br />
      <b>Composer Bar Dock Mode</b>
    </td>
  </tr>
</table>

</details>

---

## Remaining-First Continuous Color Semantics

Shared across titlebar rings and popover bars via [`resolveQuotaRemainingColor()`](sidecars/panel/src/core/formatters.js):

| Remaining Quota | Hex Color | Visual Signal |
| :---: | :---: | :--- |
| **100%** | `#3b82f6` | Pure Primary Blue — Full headroom |
| **75%** | `#4e8ff7` | Soft Blue — Early usage, healthy |
| **50%** | `#f59e0b` | Warm Amber — Roughly half used |
| **25%** | `#f97316` | Vivid Orange — Running low; check reset bar |
| **0%** | `#ef4444` | Alert Red — Critically low headroom |

---

## Client Support

| Client | Status Capsule / Bar | Optical UI Suite | Offline SQLite &amp; Logs | Per-Model Context Limit | Modifies `app.asar` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Antigravity 2.0 (Desktop)** | Titlebar / Composer | Full Nocturne Flux Suite | Yes | Window Request Hook | No |
| **Antigravity IDE** | Titlebar / Composer | Workbench Theme Sync | Yes | Window Request Hook | No |
| **Antigravity CLI (`agy`)** | Native ANSI `statusLine` | — | Yes (`node:sqlite` + `.pbtxt`) | `AGY_CLI_AUTO_COMPACT_OVERRIDE` | No |
| **Remote / Headless Linux** | Native ANSI `statusLine` | — | Yes | `AGY_CLI_AUTO_COMPACT_OVERRIDE` | No |

> [!NOTE]
> On **Antigravity IDE**, enabling the plugin automatically adds `"remote-debugging-port": "0"` to `~/.antigravity-ide/argv.json` (preserving comments and existing keys). Restart Antigravity IDE once after the first activation so the titlebar capsule can attach.

---

## Installation

Keep the folder name as `usage-monitor`. **No `npm install` is needed.**

### Option 1: Git Clone

```bash
# macOS / Linux
git clone https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux.git ~/.gemini/config/plugins/usage-monitor
```

```powershell
# Windows (PowerShell)
git clone https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux.git "$env:USERPROFILE\.gemini\config\plugins\usage-monitor"
```

### Option 2: Source Archive ZIP

Download [`main.zip`](https://github.com/tiantutu798-bit/Gemini-Nocturne-Flux/archive/refs/heads/main.zip), extract it into `~/.gemini/config/plugins/`, and rename the extracted `Gemini-Nocturne-Flux-main` folder to `usage-monitor`.

---

## Usage & Standalone Web Server

1. Open **Customizations → Installed** in Antigravity and enable `usage-monitor` (`用量与额度监控`).
2. **Customize Visuals**: Open **Settings → Appearance** and expand **Nocturne Flux · 墨曜流光** at the bottom to toggle Nordic Mist intensity, sidebar Liquid Glass mode, Apple navigation ruler, effort slider, and accent tones.
3. **Standalone Web Server (Headless / Remote)**:

```bash
# 1. Start on the host (listens on 127.0.0.1:8787 by default)
node ~/.gemini/config/plugins/usage-monitor/sidecars/panel/standalone.mjs --port 8787

# 2. Forward the port locally and open http://localhost:8787
ssh -L 8787:127.0.0.1:8787 user@your-server
```

<details>
<summary>Configuration details, calculation notes &amp; data persistence</summary>

- **Mount Mode & Capsule Slots**: Supports **Dual-mount (Top Bar + Sidebar)**, **Composer**, and **Sidebar only**, with 1–6 customizable slots (`gemini_weekly`, `gemini_5h`, `claude_weekly`, `claude_5h`, `context`, TPS, TTFT, etc.).
- **Model & Quota Pricing**: Built-in [`pricing-catalog.json`](pricing-catalog.json) (`2026.12.23.2`) covering `Gemini Neon`, `Gemini Carbon`, `Gemini Helium`, `Gemini Hydrogen`, `Orchestrator`, `Claude Opus/Sonnet 5.5`, and `GPT-6.2/6.3`. USD cost estimates are for local comparison only.
- **Data Isolation**: Usage monitor caches live in `~/.gemini/antigravity/sidecar_data/usage-monitor/`; Nocturne Flux preferences live in `sidecars/nocturne-flux/config.json` (or `${PLUGIN_DATA}`). Updating via `git pull --ff-only` automatically triggers 1.5s hot-reload without losing settings or history.

</details>

---

## Local Development

All modules use pure Node.js (22.5+ recommended) and native Web Components with **zero external npm dependencies**:

```bash
# 1. Build & test Usage Monitor Panel (160 tests)
cd sidecars/panel
npm run build
npm test

# 2. Verify Nocturne Flux Optical UI Suite (17 tests)
cd ../nocturne-flux
npm test
```

## Credits & License

- **Usage Monitor Upstream**: [`yuhuan-dev/antigravity-usage-monitor`](https://github.com/yuhuan-dev/antigravity-usage-monitor) (`Copyright (C) 2026 yuhuan-dev`)
- **Optical UI Upstream**: [`RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism) (and MIT subcomponents credited in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md))
- Licensed under **[GNU General Public License v3.0 only (`GPL-3.0-only`)](LICENSE)**.
