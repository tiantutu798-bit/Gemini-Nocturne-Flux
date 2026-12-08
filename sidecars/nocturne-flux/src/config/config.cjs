// Nocturne Flux (墨曜流光) — 精简配置 Schema 与安全原子持久化
// Derived from RMvdesi/obsidian-prism (GPL-3.0-only), created 2026-12-08.
'use strict';

const fs = require('fs');
const path = require('path');
const { isSymlinkPathSync, writeFileAtomicNoSymlinkSync } = require('../utils/fs-safe.cjs');

const STYLE_ID = 'ag-prism-css';
const LEGACY_STYLE_ID = 'ag-claude-style-css';
const SETTING_BINDING = '__agPrismSetting';

const VALID_ENUMS = Object.freeze({
  language: ['zh-CN', 'en'],
  accentTone: ['follow', 'cobalt', 'iris', 'amber', 'mono'],
  cornerStyle: ['sharp', 'balanced', 'soft'],
  codeFont: ['default', 'jetbrains', 'cascadia', 'sfmono', 'custom'],
  ambientIntensity: ['0', '35', '70', '100'],
  motionLevel: ['off', 'subtle', 'standard', 'ultra'],
  targetFps: ['60', '120', '180', 'native'],
  convRipple: ['off', 'subtle', 'medium', 'full'],
  darkAuraStyle: ['prism', 'neon'],
  darkAura: ['subtle', 'balanced', 'vivid'],
  scrollBottomMotion: ['smooth', 'instant'],
  logoInk: ['accent', 'foreground'],
  userBubbleStyle: ['classic', 'prism', 'aura'],
  permissionIconTone: ['off', 'duotone'],
  effortSliderModule: ['on', 'auto', 'off'],
  effortMemory: ['on', 'off'],
  periodicModelPicker: ['keyboard3d', 'off'],
  workbenchEnhancer: ['on', 'off'],
});

const BOOLEAN_KEYS = new Set([
  'codeLigatures',
  'homeRipple',
  'homeGlow',
  'smoothCaret',
  'ignoreReducedMotion',
]);

// 用户可见的可调配置默认值（全部聚焦于深空黑曜流光美化与 3D 周期表）
const USER_DEFAULT_CONFIG = Object.freeze({
  language: 'zh-CN',
  palette: 'obsidian',
  themeOverride: 'dark',
  accentTone: 'follow',
  cornerStyle: 'balanced',
  codeFont: 'default',
  codeFontCustom: '',
  codeLigatures: true,
  ambientIntensity: '100',
  motionLevel: 'ultra',
  ignoreReducedMotion: false,
  targetFps: '180',
  homeRipple: true,
  homeGlow: true,
  convRipple: 'subtle',
  darkAuraStyle: 'prism',
  darkAura: 'balanced',
  smoothCaret: true,
  scrollBottomMotion: 'smooth',
  logoInk: 'accent',
  userBubbleStyle: 'prism',
  permissionIconTone: 'duotone',
  effortSliderModule: 'on',
  effortMemory: 'on',
  periodicModelPicker: 'keyboard3d',
  workbenchEnhancer: 'on',
});

// 锁定裁剪掉的模块状态（禁止启动未保留的非视觉功能，保持零负担）
const LOCKED_PRUNED_DEFAULTS = Object.freeze({
  palette: 'obsidian',
  themeOverride: 'dark',
  lightPreset: 'crystal',
  performanceMode: 'balanced',
  homeLayout: 'classic',
  homeMode: 'classic',
  composerRestyle: true,
  composer: 'on',
  placeholderStyle: 'host',
  promptStyle: 'host',
  sidebarRestyle: false,
  sidebar: 'off',
  sidebarCompact: false,
  sidebarNavFold: 'off',
  mascot: 'off',
  telemetryModule: 'off',
  omniModule: 'off',
  inlineDiff: 'off',
  thoughtTranslate: 'off',
  sidebarStudio: 'off',
  projectPartitions: 'off',
  hostLocalization: 'off',
  contextMenu: 'off',
  sidePanelVerticalTabs: 'off',
  customCss: 'off',
  promptEnhancer: 'off',
  contextGuard: 'off',
  composerDrafts: 'off',
  autoUpdate: 'off',
  strictInputFocus: 'on',
  batterySaver: 'off',
});

function validateConfigEntry(key, value) {
  if (key === 'codeFontCustom') {
    return typeof value === 'string' && value.length <= 160 && !/[\0\r\n;{}]/.test(value);
  }
  if (BOOLEAN_KEYS.has(key)) {
    return typeof value === 'boolean';
  }
  if (Object.prototype.hasOwnProperty.call(VALID_ENUMS, key)) {
    return typeof value === 'string' && VALID_ENUMS[key].includes(value);
  }
  return false;
}

function normalizeConfig(raw) {
  const out = { ...USER_DEFAULT_CONFIG };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw)) {
      if (k === 'ripple' && (v === 'on' || v === 'off')) {
        out.homeRipple = v === 'on';
        continue;
      }
      if (k === 'periodicModelPicker' && (v === 'on' || v === '3d')) {
        out.periodicModelPicker = 'keyboard3d';
        continue;
      }
      if (validateConfigEntry(k, v)) {
        out[k] = v;
      }
    }
  }
  // 永远锁定深空黑曜深色主题，同步派生别名字段供 ui-runtime.js 消费
  return {
    ...out,
    ...LOCKED_PRUNED_DEFAULTS,
    lang: out.language,
    ripple: out.homeRipple ? 'on' : 'off',
  };
}

function toPersistedConfig(cfg) {
  const norm = normalizeConfig(cfg);
  const saved = {};
  for (const k of Object.keys(USER_DEFAULT_CONFIG)) {
    saved[k] = norm[k];
  }
  return saved;
}

function resolveConfigFile(rootDir) {
  const pluginData = String(process.env.NOCTURNE_FLUX_PLUGIN_DATA || '').trim();
  if (pluginData) {
    return path.join(path.resolve(pluginData), 'nocturne-flux-config.json');
  }
  return path.join(rootDir, 'config.json');
}

function createConfigStore(rootDir) {
  const configFile = resolveConfigFile(rootDir);
  let cache = { sig: '', value: null };

  function readConfig() {
    try {
      const st = fs.statSync(configFile);
      if (!st.isFile()) return normalizeConfig(null);
      const sig = `${st.mtimeMs}:${st.size}`;
      if (cache.sig === sig && cache.value) return { ...cache.value };
      const raw = JSON.parse(fs.readFileSync(configFile, 'utf8').replace(/^\uFEFF/, ''));
      const norm = normalizeConfig(raw);
      cache = { sig, value: norm };
      return { ...norm };
    } catch {
      return normalizeConfig(null);
    }
  }

  function writeConfig(patchOrFull, merge = true) {
    const base = merge ? readConfig() : USER_DEFAULT_CONFIG;
    const merged = normalizeConfig({ ...base, ...(patchOrFull || {}) });
    const persisted = toPersistedConfig(merged);
    const resolved = path.resolve(configFile);
    if (isSymlinkPathSync(path.dirname(resolved)) || isSymlinkPathSync(resolved)) {
      throw new Error(`Refusing symlink config path: ${resolved}`);
    }
    writeFileAtomicNoSymlinkSync(resolved, JSON.stringify(persisted, null, 2) + '\n', {
      mkdir: true,
      mode: 0o600,
      fsync: false,
      checkExistingRegular: false,
    });
    cache = { sig: '', value: null };
    return merged;
  }

  function ensureConfigExists() {
    if (!fs.existsSync(configFile)) {
      writeConfig(USER_DEFAULT_CONFIG, false);
      return { created: true, config: readConfig() };
    }
    return { created: false, config: readConfig() };
  }

  return { configFile, readConfig, writeConfig, ensureConfigExists };
}

module.exports = {
  STYLE_ID,
  LEGACY_STYLE_ID,
  SETTING_BINDING,
  VALID_ENUMS,
  USER_DEFAULT_CONFIG,
  LOCKED_PRUNED_DEFAULTS,
  validateConfigEntry,
  normalizeConfig,
  toPersistedConfig,
  createConfigStore,
};
