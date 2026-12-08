// Nocturne Flux (墨曜流光) — 精简 5 通道编译器与 CDP 表达式生成器
// Derived from RMvdesi/obsidian-prism (GPL-3.0-only), created 2026-12-08.
'use strict';

const fs = require('fs');
const path = require('path');
const { computeHash, serializeJsonForEval } = require('./utils/fs-safe.cjs');
const { flattenNestedCss, minifyCss } = require('./compiler/css-pack.cjs');
const { minifyGlsl } = require('./compiler/glsl-minifier.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./channels/host-guard.cjs');
const { STYLE_ID, LEGACY_STYLE_ID, SETTING_BINDING, normalizeConfig } = require('./config/config.cjs');

const CORE_RUNTIME_FILES = Object.freeze([
  'src/runtime/dom-bus.js',
  'src/runtime/reduced-motion-guard.js',
  'src/runtime/font-customizer.js',
  'src/runtime/titlebar-overlay.js',
  'src/runtime/ripple-worker.js',
  'src/runtime/strict-input-focus.js',
  'src/runtime/battery-power-guard.js',
  'i18n-core.js',
  'animated-icons.js',
  'motion-engine.js',
  'ripple-core.js',
  'conv-aura.js',
  'smooth-caret.js',
  'home-ripple-host.js',
  'model-glyph-crystal.js',
  'stream-choreography.js',
  'prism-rim-canvas.js',
  'ui-runtime.js',
  'src/runtime/flux-settings-panel.js',
]);

const EFFORT_SLIDER_FILES = Object.freeze([
  'crystal-prism-core.js',
  'src/runtime/orch-crystal-panel.js',
  'vendor/effort-slider/model-sync-helper.js',
  'vendor/effort-slider/upstream-client.js',
  'vendor/effort-slider/slider-coexist.js',
]);

const PERIODIC_3D_FILES = Object.freeze([
  'vendor/periodic-picker/pbr-grain-assets.js',
  'vendor/periodic-picker/audio-fx.js',
  'vendor/periodic-picker/model-catalog.js',
  'vendor/periodic-picker/host-bridge.js',
  'vendor/periodic-picker/orch-live-badge.js',
  'vendor/periodic-picker/oled-cyber-screen.js',
  'vendor/periodic-picker/keyboard-3d-gl.js',
  'vendor/periodic-picker/bento-ui.js',
  'vendor/periodic-picker/periodic-picker.js',
]);

const WORKBENCH_FILES = Object.freeze([
  'vendor/workbench/overlay-scrollbar-clip.js',
  'src/runtime/host-style-index.js',
  'src/runtime/sidebar-motion.js',
  'src/runtime/middle-autoscroll.js',
  'host-workbench-enhancer.js',
]);

const VISUAL_ACCENTS_FILES = Object.freeze([
  'src/runtime/visual-accents.js',
]);

const PERIODIC_ALL_GLOBALS = [
  '__agPrismPeriodicPicker',
  '__agPrismPeriodicPickerFactory',
  '__prismPickerMode',
  '__agPeriodicI18n9Loc',
  '__agPrismKeyboard3D',
  '__agPrismPeriodicKeyboard3D',
  '__agPrismOledScreen',
  '__agPrismGrainAssets',
  '__agPeriodicAudioFx',
  '__agPeriodicModelCatalog',
  '__agPeriodicHostBridge',
  '__agPeriodicOrchLiveBadge',
  '__agPeriodicBentoUi',
  '__agPeriodicPbrGrainAssets',
  '__agPeriodicOledScreen',
  '__agPeriodicKeyboard3D',
  '__agPeriodicFullLoaded',
  '__agPrismPeriodicStub',
  '__agPrismPeriodicStubFactory',
  '__agPeriodicPendingOpen',
  '__agPeriodicStubHash',
];

function stripUseStrict(code) {
  return String(code || '').replace(/(?:^|[;\n])\s*(['"])use strict\1\s*;?/g, '\n');
}

function minifyEmbeddedGlsl(src) {
  if (!src.includes('#version 300 es')) return src;
  return src.replace(/`(\s*#version\s+300\s+es\b(?:\\[\s\S]|(?!\$\{)[^`\\])*)`/g, (full, body) => {
    try {
      const unescaped = body.replace(/\\n/g, '\n').replace(/\\`/g, '`').replace(/\\\\/g, '\\');
      return JSON.stringify(minifyGlsl(unescaped));
    } catch {
      return full;
    }
  });
}

function readRel(rootDir, rel) {
  const abs = path.join(rootDir, ...rel.split('/'));
  if (!fs.existsSync(abs)) return null;
  return fs.readFileSync(abs, 'utf8');
}

function createFluxBuilder(rootDir) {
  const pkgPath = path.join(rootDir, 'package.json');
  let version = '1.0.0';
  try {
    version = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || version;
  } catch {}

  let _cssCache = { hash: '', css: '' };
  let _coreCache = { hash: '', code: '' };

  function compileCss() {
    const raw = readRel(rootDir, 'style.css');
    if (!raw) throw new Error('Missing style.css');
    const flat = minifyCss(flattenNestedCss(minifyCss(raw)));
    const hash = computeHash(flat);
    _cssCache = { hash, css: flat };
    return _cssCache;
  }

  function compileCoreRuntime() {
    const parts = [];
    for (const rel of CORE_RUNTIME_FILES) {
      const src = readRel(rootDir, rel);
      if (src === null) throw new Error(`Missing core runtime file: ${rel}`);
      parts.push(`/* --- ${rel} --- */\n${minifyEmbeddedGlsl(stripUseStrict(src))}`);
    }
    const code = parts.join(';\n');
    const hash = computeHash(code);
    _coreCache = { hash, code };
    return _coreCache;
  }

  function makeUiSlice(lang) {
    const isZh = String(lang || 'zh-CN').toLowerCase().startsWith('zh');
    return {
      active: isZh ? 'zh-CN' : 'en',
      byLang: {
        'zh-CN': {
          optObsidian: '深空黑曜',
          optMotionOff: '关闭',
          optMotionSubtle: '克制',
          optMotionStandard: '标准',
          optMotionUltra: '完整',
          showLess: '收起',
          sidebarLessLabel: '收起',
          sidebarMoreLabel: '更多',
          studioPlaceholder: '描述任务或提出问题',
          thinkingEllipsis: '思考中…',
        },
        en: {
          optObsidian: 'Obsidian Dark',
          optMotionOff: 'Off',
          optMotionSubtle: 'Subtle',
          optMotionStandard: 'Standard',
          optMotionUltra: 'Ultra',
          showLess: 'Show less',
          sidebarLessLabel: 'Less',
          sidebarMoreLabel: 'More',
          studioPlaceholder: 'Describe a task or ask a question',
          thinkingEllipsis: 'Thinking…',
        },
      },
    };
  }

  // 1. Core 通道（深空黑曜 CSS + 光学流光/波纹/余晖/水墨/弹簧/光标/星标 + 极简设置面板）
  function buildCoreExpression(rawCfg) {
    const cfg = normalizeConfig(rawCfg);
    const { css, hash: cssHash } = compileCss();
    const { code: runtimeCode, hash: rtHash } = compileCoreRuntime();
    const codeHash = computeHash(`${cssHash}:${rtHash}:${version}`);
    const bootCfg = {
      ...cfg,
      binding: SETTING_BINDING,
      codeHash,
      __fromFile: true,
      __uiSlice: makeUiSlice(cfg.language),
    };

    return `(() => {
  try {
    ${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const W = window, D = document, G = globalThis;
    const STYLE_ID = ${serializeJsonForEval(STYLE_ID)};
    const LEGACY_ID = ${serializeJsonForEval(LEGACY_STYLE_ID)};
    const CSS_TEXT = ${serializeJsonForEval(css)};
    const CSS_HASH = ${serializeJsonForEval(cssHash)};
    const CODE_HASH = ${serializeJsonForEval(codeHash)};
    const BOOT_CFG = JSON.parse(${serializeJsonForEval(JSON.stringify(bootCfg))});

    const mountCss = () => {
      const cur = W.__agPrismCssMgr;
      if (cur && cur.cssHash === CSS_HASH && !cur._disposed) return cur;
      try { cur?.destroy?.(); } catch {}
      try { D.getElementById(LEGACY_ID)?.remove?.(); } catch {}
      const supportsAdopted = Boolean(
        W.CSSStyleSheet &&
        typeof W.CSSStyleSheet.prototype?.replaceSync === 'function' &&
        typeof D.adoptedStyleSheets?.[Symbol.iterator] === 'function'
      );
      let sheet = null;
      const mgr = {
        cssHash: CSS_HASH,
        _disposed: false,
        mode: supportsAdopted ? 'adopted' : 'style',
        sync() {
          if (mgr._disposed) return mgr;
          const root = D.head || D.documentElement;
          if (!root) return mgr;
          if (supportsAdopted) {
            if (!sheet) { sheet = new W.CSSStyleSheet(); sheet.replaceSync(CSS_TEXT); }
            const arr = Array.from(D.adoptedStyleSheets);
            if (!arr.includes(sheet)) D.adoptedStyleSheets = [...arr, sheet];
            let marker = D.getElementById(STYLE_ID);
            if (!marker) { marker = D.createElement('style'); marker.id = STYLE_ID; root.appendChild(marker); }
            marker.textContent = '';
            marker.setAttribute('data-ag-cs-adopted', '1');
            marker.setAttribute('data-ag-cs-css-hash', CSS_HASH);
          } else {
            let el = D.getElementById(STYLE_ID);
            if (!el) { el = D.createElement('style'); el.id = STYLE_ID; root.appendChild(el); }
            if (el.textContent !== CSS_TEXT) el.textContent = CSS_TEXT;
            el.setAttribute('data-ag-cs-css-hash', CSS_HASH);
          }
          return mgr;
        },
        destroy() {
          if (mgr._disposed) return;
          mgr._disposed = true;
          if (sheet && supportsAdopted) {
            try { D.adoptedStyleSheets = Array.from(D.adoptedStyleSheets).filter((s) => s !== sheet); } catch {}
          }
          sheet = null;
          try { D.getElementById(STYLE_ID)?.remove?.(); } catch {}
        },
      };
      W.__agPrismCssMgr = G.__agPrismCssMgr = mgr;
      return mgr.sync();
    };

    const boot = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(D.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      mountCss();
      W.__nfBootCfg = BOOT_CFG;
      const existing = W.__agPrism;
      if (existing && existing.codeHash === CODE_HASH && typeof existing.refreshConfig === 'function') {
        existing.refreshConfig(BOOT_CFG);
        try { W.__nfSettingsInst?.sync?.(BOOT_CFG); } catch {}
        return { ok: true, status: 'refreshed', codeHash: CODE_HASH };
      }
      try { W.__nfSettingsInst?.destroy?.(); } catch {}
      ${runtimeCode};
      if (typeof W.__agCsUiMain === 'function') {
        W.__agCsUiMain(BOOT_CFG);
      }
      if (W.__nfSettingsPanel && typeof W.__nfSettingsPanel.mount === 'function') {
        W.__nfSettingsInst = W.__nfSettingsPanel.mount(W, D);
      }
      return { ok: true, status: 'mounted', brand: 'Nocturne Flux', version: ${serializeJsonForEval(version)}, codeHash: CODE_HASH };
    };

    if ((needDomMarkerOnReady || !D.documentElement) && typeof D.addEventListener === 'function') {
      D.addEventListener('DOMContentLoaded', () => { try { boot(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: CODE_HASH };
    }
    return boot();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'core', error: String(err?.message || err).slice(0, 300) };
  }
})()`;
  }

  function buildConfigRefreshExpression(rawCfg) {
    const cfg = normalizeConfig(rawCfg);
    const bootCfg = {
      ...cfg,
      binding: SETTING_BINDING,
      __fromFile: true,
      __uiSlice: makeUiSlice(cfg.language),
    };
    return `(() => {
  try {
    const cfg = JSON.parse(${serializeJsonForEval(JSON.stringify(bootCfg))});
    window.__nfBootCfg = cfg;
    if (window.__agPrism && typeof window.__agPrism.refreshConfig === 'function') {
      window.__agPrism.refreshConfig(cfg);
      try { window.__nfSettingsInst?.sync?.(cfg); } catch {}
      return { ok: true, status: 'refreshed' };
    }
    return { ok: false, status: 'not-mounted' };
  } catch (err) {
    return { ok: false, status: 'error', error: String(err?.message || err) };
  }
})()`;
  }

  // 2. 推理等级滑块 & Orchestrator 切工水晶
  function buildEffortSliderExpression(rawCfg) {
    const cfg = normalizeConfig(rawCfg);
    if (cfg.effortSliderModule === 'off') return '';
    const parts = [];
    for (const rel of EFFORT_SLIDER_FILES) {
      const src = readRel(rootDir, rel);
      if (src === null) throw new Error(`Missing effort-slider file: ${rel}`);
      if (rel === 'vendor/effort-slider/upstream-client.js') {
        parts.push('globalThis.__agCodexEffortSliderDisableAutoBoot=!0;window.__agCodexEffortSliderDisableAutoBoot=!0;');
      }
      parts.push(minifyEmbeddedGlsl(stripUseStrict(src)));
    }
    const body = parts.join(';\n');
    const codeHash = computeHash(body);
    const bootCfg = { effortSliderModule: cfg.effortSliderModule, effortMemory: cfg.effortMemory };

    return `(() => {
  try {
    ${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const W = window, D = document, G = globalThis;
    const targetHash = ${serializeJsonForEval(codeHash)};
    const bootCfg = ${serializeJsonForEval(bootCfg)};
    const mount = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(D.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const ex = W.__agPrismEffortSlider || G.__agPrismEffortSlider;
      if (ex && ex.__prismCodeHash === targetHash && typeof ex.sync === 'function') {
        try { ex.sync(bootCfg); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }
      try { ex?.destroy?.(); } catch {}
      ${body};
      const mounted = W.__agPrismEffortSlider || G.__agPrismEffortSlider;
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        W.__agPrismEffortSlider = G.__agPrismEffortSlider = mounted;
        try { mounted.sync?.(bootCfg); } catch {}
      }
      try { W.__agPrism?.syncAbsorbed?.(); } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };
    if ((needDomMarkerOnReady || !D.documentElement) && typeof D.addEventListener === 'function') {
      D.addEventListener('DOMContentLoaded', () => { try { mount(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mount();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'effortSlider', error: String(err?.message || err).slice(0, 300) };
  }
})()`;
  }

  // 3. 内置完整 3D 元素周期表模型选择器（直出，零外部 DLC 限制）
  function buildPeriodic3dExpression(rawCfg) {
    const cfg = normalizeConfig(rawCfg);
    if (cfg.periodicModelPicker === 'off') return '';
    const lang = cfg.language === 'en' ? 'en' : 'zh-CN';
    const parts = [];

    const i18nPath = path.join(rootDir, 'vendor', 'periodic-picker', 'periodic-i18n-9loc.js');
    if (fs.existsSync(i18nPath)) {
      delete require.cache[require.resolve(i18nPath)];
      const i18nMod = require(i18nPath);
      if (i18nMod && typeof i18nMod.sliceRuntimeScript === 'function') {
        parts.push(i18nMod.sliceRuntimeScript(lang));
      }
    }

    for (const rel of PERIODIC_3D_FILES) {
      const src = readRel(rootDir, rel);
      if (src === null) throw new Error(`Missing 3D periodic picker file: ${rel}`);
      parts.push(minifyEmbeddedGlsl(stripUseStrict(src)));
    }
    const body = parts.join(';\n');
    const codeHash = computeHash(`${lang}:${body}`);

    return `(() => {
  try {
    ${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const W = window, D = document, G = globalThis;
    const targetHash = ${serializeJsonForEval(codeHash)};
    const targetMode = 'keyboard3d';
    const mount = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(D.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const ex = W.__agPrismPeriodicPicker;
      if (ex && ex.__prismCodeHash === targetHash && ex.__prismPickerMode === targetMode) {
        const st = typeof ex.getStatus === 'function' ? ex.getStatus() : null;
        if (!st || (st.status !== 'off' && st.status !== 'destroyed')) {
          return { ok: true, reused: true, mode: targetMode, codeHash: targetHash };
        }
      }
      try { ex?.destroy?.(); } catch {}
      ${body};
      const factory = W.__agPrismPeriodicPickerFactory || G.__agPrismPeriodicPickerFactory;
      if (!factory || typeof factory.mountPeriodicPicker !== 'function') {
        return { ok: false, status: 'factory-missing' };
      }
      const inst = factory.mountPeriodicPicker({ root: W, doc: D, mode: targetMode });
      if (inst && typeof inst === 'object') {
        inst.__prismCodeHash = targetHash;
        inst.__prismPickerMode = targetMode;
        W.__agPrismPeriodicPicker = G.__agPrismPeriodicPicker = inst;
      }
      W.__prismPickerMode = G.__prismPickerMode = targetMode;
      W.__agPeriodicFullLoaded = G.__agPeriodicFullLoaded = true;
      return { ok: true, status: 'mounted', mode: targetMode, codeHash: targetHash };
    };
    if ((needDomMarkerOnReady || !D.documentElement) && typeof D.addEventListener === 'function') {
      D.addEventListener('DOMContentLoaded', () => { try { mount(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', mode: targetMode, codeHash: targetHash };
    }
    return mount();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'periodic3d', error: String(err?.message || err).slice(0, 300) };
  }
})()`;
  }

  // 4. 工作台深色表面增强（扩展面板 24 变量防闪白 + 底部终端暗色切面 + 回到底部惯性滚落）
  function buildWorkbenchExpression(rawCfg) {
    const cfg = normalizeConfig(rawCfg);
    if (cfg.workbenchEnhancer === 'off') return '';
    const parts = [];
    for (const rel of WORKBENCH_FILES) {
      const src = readRel(rootDir, rel);
      if (src === null) {
        if (rel === 'vendor/workbench/overlay-scrollbar-clip.js') continue;
        throw new Error(`Missing workbench file: ${rel}`);
      }
      parts.push(stripUseStrict(src));
    }
    const body = parts.join(';\n');
    const codeHash = computeHash(body);

    return `(() => {
  try {
    ${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const W = window, D = document, G = globalThis;
    const targetHash = ${serializeJsonForEval(codeHash)};
    const mount = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(D.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const ex = W.__agPrismHostEnhancer || G.__agPrismHostEnhancer;
      if (ex && ex.__prismCodeHash === targetHash) {
        try { W.__agPrism?.syncHostEnhancer?.(); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }
      try { W.__agPrism?.detachHostEnhancer?.(); } catch {}
      ${body};
      const mod = G.__agPrismHostEnhancer || W.__agPrismHostEnhancer;
      if (mod && typeof mod === 'object') {
        try { (W.__agPrismScrollbarClip || G.__agPrismScrollbarClip)?.w?.(mod); } catch {}
        mod.__prismCodeHash = targetHash;
        W.__agPrismHostEnhancer = G.__agPrismHostEnhancer = mod;
      }
      try { W.__agPrism?.syncHostEnhancer?.(); } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };
    if ((needDomMarkerOnReady || !D.documentElement) && typeof D.addEventListener === 'function') {
      D.addEventListener('DOMContentLoaded', () => { try { mount(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mount();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'workbench', error: String(err?.message || err).slice(0, 300) };
  }
})()`;
  }

  // 5. 用户气泡光学质感（prism / aura）& 双色权限图标（duotone）
  function buildVisualAccentsExpression(rawCfg) {
    const cfg = normalizeConfig(rawCfg);
    const enabled = cfg.userBubbleStyle === 'prism' || cfg.userBubbleStyle === 'aura' || cfg.permissionIconTone === 'duotone';
    if (!enabled) return '';
    const src = readRel(rootDir, VISUAL_ACCENTS_FILES[0]);
    if (src === null) throw new Error('Missing src/runtime/visual-accents.js');
    const body = stripUseStrict(src);
    const codeHash = computeHash(body);
    const bootCfg = {
      userBubbleStyle: cfg.userBubbleStyle,
      permissionIconTone: cfg.permissionIconTone,
      themeOverride: 'dark',
      palette: 'obsidian',
      lightPreset: 'crystal',
      accentTone: cfg.accentTone,
      performanceMode: 'balanced',
      motionLevel: cfg.motionLevel,
    };

    return `(() => {
  try {
    ${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const W = window, D = document, G = globalThis;
    const targetHash = ${serializeJsonForEval(codeHash)};
    const bootCfg = ${serializeJsonForEval(bootCfg)};
    const mount = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(D.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const ex = W.__agPrismVisualAccents || G.__agPrismVisualAccents;
      if (ex && ex.__prismCodeHash === targetHash && ex.getStatus?.()?.status !== 'destroyed') {
        try { ex.sync?.(bootCfg); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }
      try { ex?.destroy?.(); } catch {}
      ${body};
      const fa = W.__agPrismVisualAccentsFactory || G.__agPrismVisualAccentsFactory;
      if (fa && typeof fa.mountVisualAccents === 'function') {
        const md = fa.mountVisualAccents({ root: W, doc: D, config: bootCfg });
        if (md && typeof md === 'object') {
          md.__prismCodeHash = targetHash;
          W.__agPrismVisualAccents = G.__agPrismVisualAccents = md;
        }
      }
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };
    if ((needDomMarkerOnReady || !D.documentElement) && typeof D.addEventListener === 'function') {
      D.addEventListener('DOMContentLoaded', () => { try { mount(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mount();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'visualAccents', error: String(err?.message || err).slice(0, 300) };
  }
})()`;
  }

  // 独立卸载表达式（用于热开关关闭单一通道）
  const TEARDOWNS = Object.freeze({
    effortSlider: `(() => {
      try { (window.__agPrismEffortSlider || globalThis.__agPrismEffortSlider)?.destroy?.(); } catch {}
      try { window.__agCodexEffortSliderInstance?.stop?.(); delete window.__agCodexEffortSliderInstance; } catch {}
      try { document.querySelector('#ag-codex-effort-slider-styles[data-ag-prism-slider="1"]')?.remove(); } catch {}
      try { document.getElementById('ag-prism-effort-slider-hide')?.remove(); } catch {}
      try { document.documentElement?.removeAttribute('data-ces-slider-ready'); } catch {}
      for (const k of ['__agCrystalPrismCore','__agOrchCrystalPanel','__agEffortSliderI18n','__agPrismEffortSlider','AntigravityCodexEffortSlider']) {
        try { delete window[k]; delete globalThis[k]; } catch {}
      }
      return { ok: true, status: 'off' };
    })()`,
    periodic3d: `(() => {
      try { window.__agPrismPeriodicPicker?.destroy?.(); } catch {}
      try { window.__agPrismPeriodicStub?.destroy?.(); } catch {}
      try {
        const d = document.documentElement;
        d?.removeAttribute('data-ag-prism-periodic-picker');
        d?.removeAttribute('data-ag-pp-open');
        d?.removeAttribute('data-ag-pp-holding');
      } catch {}
      try { document.querySelectorAll('#ag-prism-periodic-stub-css,#ag-prism-periodic-picker-css,#ag-prism-periodic-picker-root,.ag-pp-hold-ring,.ag-pp-mini-keycap').forEach((n) => n.remove()); } catch {}
      for (const k of ${serializeJsonForEval(PERIODIC_ALL_GLOBALS)}) {
        try { delete window[k]; delete globalThis[k]; } catch {}
      }
      return { ok: true, status: 'off' };
    })()`,
    workbench: `(() => {
      try { window.__agPrism?.detachHostEnhancer?.(); } catch {}
      try { (window.__agPrismScrollbarClip || globalThis.__agPrismScrollbarClip)?.__activeGuard?.destroy?.(); } catch {}
      for (const k of ['__agPrismHostEnhancer','__agPrismScrollbarClip','__agPrismHostStyleIndex','__agPrismSidebarMotion','__agPrismMiddleAutoscroll']) {
        try { delete window[k]; delete globalThis[k]; } catch {}
      }
      return { ok: true, status: 'off' };
    })()`,
    visualAccents: `(() => {
      try { (window.__agPrismVisualAccents || globalThis.__agPrismVisualAccents)?.destroy?.(); } catch {}
      try {
        document.documentElement?.removeAttribute('data-ag-prism-bubble-style');
        document.documentElement?.removeAttribute('data-ag-prism-perm-tone');
        document.getElementById('ag-prism-visual-accents-css')?.remove();
        document.querySelectorAll('[data-ag-prism-va-icon]').forEach((n) => n.remove());
        document.querySelectorAll('[data-ag-prism-va-orig-svg]').forEach((n) => n.removeAttribute('data-ag-prism-va-orig-svg'));
      } catch {}
      for (const k of ['__agPrismVisualAccents','__agPrismVisualAccentsFactory']) {
        try { delete window[k]; delete globalThis[k]; } catch {}
      }
      return { ok: true, status: 'off' };
    })()`,
  });

  const REMOVE_ALL_EXPRESSION = `(() => {
    try { (${TEARDOWNS.effortSlider}); } catch {}
    try { (${TEARDOWNS.periodic3d}); } catch {}
    try { (${TEARDOWNS.workbench}); } catch {}
    try { (${TEARDOWNS.visualAccents}); } catch {}
    try { window.__nfSettingsInst?.destroy?.(); delete window.__nfSettingsInst; delete window.__nfSettingsPanel; } catch {}
    try { window.__agPrism?.destroy?.(); } catch {}
    try { window.__agPrismCssMgr?.destroy?.(); delete window.__agPrismCssMgr; delete globalThis.__agPrismCssMgr; } catch {}
    try { document.getElementById(${serializeJsonForEval(STYLE_ID)})?.remove(); } catch {}
    try { document.getElementById(${serializeJsonForEval(LEGACY_STYLE_ID)})?.remove(); } catch {}
    for (const k of ['__agPrism','__agClaudeStyle','__agCsUiMain','__nfBootCfg']) {
      try { delete window[k]; delete globalThis[k]; } catch {}
    }
    return { ok: true, status: 'removed' };
  })()`;

  return {
    version,
    CORE_RUNTIME_FILES,
    EFFORT_SLIDER_FILES,
    PERIODIC_3D_FILES,
    WORKBENCH_FILES,
    VISUAL_ACCENTS_FILES,
    compileCss,
    compileCoreRuntime,
    buildCoreExpression,
    buildConfigRefreshExpression,
    buildEffortSliderExpression,
    buildPeriodic3dExpression,
    buildWorkbenchExpression,
    buildVisualAccentsExpression,
    TEARDOWNS,
    REMOVE_ALL_EXPRESSION,
  };
}

module.exports = { createFluxBuilder };
