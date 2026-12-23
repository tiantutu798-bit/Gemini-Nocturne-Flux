// Nocturne Flux (墨曜流光) — 自动化构建、语法、主题裁剪与开源合规验证套件
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const {
  USER_DEFAULT_CONFIG,
  normalizeConfig,
  validateConfigEntry,
} = require(path.join(ROOT, 'src', 'config', 'config.cjs'));
const { createFluxBuilder } = require(path.join(ROOT, 'src', 'builder.cjs'));

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('Running Nocturne Flux verification suite...\n');

test('1. 开源合规文件完整存在 (LICENSE, NOTICE, THIRD_PARTY_NOTICES.md)', () => {
  for (const rel of ['LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md', 'package.json']) {
    const p = path.join(ROOT, rel);
    assert.ok(fs.existsSync(p), `Missing required file: ${rel}`);
    assert.ok(fs.statSync(p).size > 50, `File unexpectedly empty: ${rel}`);
  }
  const notice = fs.readFileSync(path.join(ROOT, 'NOTICE'), 'utf8');
  assert.match(notice, /RMvdesi/);
  assert.match(notice, /GPL-3\.0/);
});

test('2. style.css 已彻底剔除其他 3 套主题，仅保留深空黑曜 (Obsidian Dark)', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.ok(css.includes('data-ag-cs-palette="obsidian"'), 'Obsidian Dark palette must exist');
  assert.ok(!css.includes('data-ag-cs-palette="warm"'), 'Warm Charcoal palette should be pruned');
  assert.ok(!css.includes('alabaster'), 'Warm Alabaster light palette should be pruned');
  assert.ok(!css.includes('data-ag-cs-theme="light"'), 'Light theme rules should be pruned');

  let depth = 0;
  for (const ch of css) {
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    assert.ok(depth >= 0, 'Unbalanced closing brace in style.css');
  }
  assert.equal(depth, 0, 'Unclosed brace in style.css');
});

test('3. 配置校验锁定深空黑曜，且彻底禁用已移除的周期表与未保留模块', () => {
  const cfg = normalizeConfig({ palette: 'warm', themeOverride: 'light', accentTone: 'iris', mascot: 'quad', periodicModelPicker: 'keyboard3d' });
  assert.equal(cfg.palette, 'obsidian');
  assert.equal(cfg.themeOverride, 'dark');
  assert.equal(cfg.accentTone, 'iris');
  assert.equal(cfg.convRipple, 'subtle');
  assert.equal(cfg.homeLayout, 'classic');
  assert.equal(cfg.composerRestyle, true);
  assert.equal(cfg.periodicModelPicker, 'off');
  assert.equal(cfg.mascot, 'off');
  assert.equal(cfg.telemetryModule, 'off');
  assert.equal(cfg.thoughtTranslate, 'off');
  assert.equal(validateConfigEntry('accentTone', 'cobalt'), true);
  assert.equal(validateConfigEntry('accentTone', 'invalid-color'), false);
  assert.equal(validateConfigEntry('periodicModelPicker', 'keyboard3d'), false);
});

const builder = createFluxBuilder(ROOT);

test('4. Core 通道编译成功且通过 V8 语法解析 (vm.Script)', () => {
  const expr = builder.buildCoreExpression(USER_DEFAULT_CONFIG);
  assert.ok(expr.length > 50_000, 'Core bundle unexpectedly small');
  new vm.Script(expr, { filename: 'nocturne-flux-core.js' });
  console.log(`         Core bundle: ${(Buffer.byteLength(expr, 'utf8') / 1024).toFixed(1)} KB`);
});

test('5. 周期表模块与迷你元素键帽已彻底移除，且保留清理兜底表达式', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'vendor', 'periodic-picker')), false, 'vendor/periodic-picker must be removed');
  assert.equal(typeof builder.buildPeriodic3dExpression, 'undefined');
  new vm.Script(builder.TEARDOWNS.periodic3d, { filename: 'cleanup-legacy-periodic.js' });
});

test('6. 推理等级滑块 & 切工水晶编译通过 V8 语法解析', () => {
  const expr = builder.buildEffortSliderExpression(USER_DEFAULT_CONFIG);
  assert.ok(expr.length > 10_000, 'Effort Slider bundle unexpectedly small');
  new vm.Script(expr, { filename: 'nocturne-flux-effort.js' });
  assert.equal(builder.buildEffortSliderExpression({ effortSliderModule: 'off' }), '');
  console.log(`         Effort Slider + Crystal bundle: ${(Buffer.byteLength(expr, 'utf8') / 1024).toFixed(1)} KB`);
});

test('7. 工作台防闪白/终端/惯性滚落与视觉气泡双色图标编译通过', () => {
  const wbExpr = builder.buildWorkbenchExpression(USER_DEFAULT_CONFIG);
  assert.ok(wbExpr.length > 10_000);
  new vm.Script(wbExpr, { filename: 'nocturne-flux-workbench.js' });

  const vaExpr = builder.buildVisualAccentsExpression(USER_DEFAULT_CONFIG);
  assert.ok(vaExpr.length > 3_000);
  new vm.Script(vaExpr, { filename: 'nocturne-flux-visual-accents.js' });
  assert.equal(
    builder.buildVisualAccentsExpression({ userBubbleStyle: 'classic', permissionIconTone: 'off' }),
    ''
  );
  console.log(
    `         Workbench: ${(Buffer.byteLength(wbExpr, 'utf8') / 1024).toFixed(1)} KB | Visual Accents: ${(Buffer.byteLength(vaExpr, 'utf8') / 1024).toFixed(1)} KB`
  );
});

test('8. 热刷新表达式与完整一键卸载表达式通过 V8 语法解析', () => {
  new vm.Script(builder.buildConfigRefreshExpression(USER_DEFAULT_CONFIG), { filename: 'refresh.js' });
  new vm.Script(builder.REMOVE_ALL_EXPRESSION, { filename: 'remove-all.js' });
  for (const [k, expr] of Object.entries(builder.TEARDOWNS)) {
    new vm.Script(expr, { filename: `teardown-${k}.js` });
  }
});

test('9. 极简设置面板模块可正常加载且覆盖所有核心开关', () => {
  const panelMod = require(path.join(ROOT, 'src', 'runtime', 'flux-settings-panel.js'));
  assert.equal(typeof panelMod.mount, 'function');
  const allKeys = panelMod.CONTROLS.flatMap((g) => g.items.map((it) => it.key));
  for (const requiredKey of [
    'accentTone',
    'cornerStyle',
    'codeFont',
    'codeLigatures',
    'ambientIntensity',
    'motionLevel',
    'targetFps',
    'homeRipple',
    'homeGlow',
    'convRipple',
    'darkAuraStyle',
    'darkAura',
    'smoothCaret',
    'scrollBottomMotion',
    'logoInk',
    'userBubbleStyle',
    'permissionIconTone',
    'navRailStyle',
    'workbenchEnhancer',
    'effortSliderModule',
    'effortMemory',
  ]) {
    assert.ok(allKeys.includes(requiredKey), `Settings panel missing control: ${requiredKey}`);
  }
});

test('10. CLI 入口 inject.js / remove.js / tools/install.cjs 均无语法错误', () => {
  for (const rel of ['inject.js', 'remove.js', 'tools/install.cjs']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/^#!.*\n/, '');
    new vm.Script(src, { filename: rel });
  }
});

test('11. Antigravity 2.40-2.42 兼容补丁完整就位（顶部按钮区分、WebGL2 池化保护、侧栏遮罩）', () => {
  const enhancer = fs.readFileSync(path.join(ROOT, 'host-workbench-enhancer.js'), 'utf8');
  const uiRt = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  const prismCore = fs.readFileSync(path.join(ROOT, 'crystal-prism-core.js'), 'utf8');
  const orchPanel = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'orch-crystal-panel.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.ok(enhancer.includes('function isScrollTopBtn('), 'enhancer missing isScrollTopBtn');
  assert.ok(uiRt.includes('const isScrollTopBtn ='), 'ui-runtime missing isScrollTopBtn');
  assert.ok(uiRt.includes('seenAddedNodes'), 'ui-runtime missing MutationObserver batch dedup');
  assert.ok(prismCore.includes('isContextLost:'), 'crystal-prism-core missing isContextLost guard');
  assert.ok(orchPanel.includes('parkCrystalMount') && orchPanel.includes('getPooledCanvas'), 'orch-crystal-panel missing canvas pooling');
  assert.ok(css.includes('[data-testid="sidecar-workspace-overlay"]'), 'style.css missing 2.40.1 automation overlay mask');
});

test('12. 对话左侧导航栏「苹果流光刻度尺」(方案 A) 配置、里程碑标注与大热区样式完整就位', () => {
  assert.equal(USER_DEFAULT_CONFIG.navRailStyle, 'ruler');
  assert.equal(validateConfigEntry('navRailStyle', 'ruler'), true);
  assert.equal(validateConfigEntry('navRailStyle', 'native'), true);
  assert.equal(validateConfigEntry('navRailStyle', 'unknown'), false);
  assert.equal(normalizeConfig({ navRailStyle: 'native' }).navRailStyle, 'native');
  assert.equal(normalizeConfig({ navRailStyle: 'bad' }).navRailStyle, 'ruler');

  const enhancer = fs.readFileSync(path.join(ROOT, 'host-workbench-enhancer.js'), 'utf8');
  const uiRt = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.ok(enhancer.includes('function syncNavRailRulerAttrs('), 'enhancer missing syncNavRailRulerAttrs');
  assert.ok(enhancer.includes('data-ag-nav-milestone'), 'enhancer missing milestone tagging');
  assert.ok(enhancer.includes('data-ag-nav-label'), 'enhancer missing turn label tagging');
  assert.ok(uiRt.includes('navRailStyle:native:ruler') && uiRt.includes('|nav-rail'), 'ui-runtime missing nav-rail root attr sync');
  assert.ok(
    css.includes('html[data-ag-cs-style][data-ag-cs-nav-rail="ruler"] [data-testid="conversation-navigator"]'),
    'style.css missing ruler container rule'
  );
  assert.ok(
    css.includes('[data-ag-nav-milestone="1"]>span') && css.includes('content:attr(data-ag-nav-label)'),
    'style.css missing milestone and hover label rules'
  );
});

test('13. Antigravity 2.42+/2.43.0 兼容回归（划词引用放行、多分区侧栏滑动药丸、刻度尺顶栏避让）', () => {
  const focusJs = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'strict-input-focus.js'), 'utf8');
  const choreoJs = fs.readFileSync(path.join(ROOT, 'stream-choreography.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

  assert.ok(
    focusJs.includes('isSelectionActionControl') &&
      focusJs.includes('selection-quote-button') &&
      focusJs.includes('selection-btw-button'),
    'strict-input-focus.js must allow selection quote / btw controls without stealing focus'
  );
  assert.ok(
    choreoJs.includes("S_SBL = _ts('conversation-list-sidebar')") && choreoJs.includes('const listOf ='),
    'stream-choreography.js must resolve nearest conversation-list-sidebar for multi-section rail'
  );
  assert.ok(
    css.includes(':has(.ag-cs-nav-outline-trigger){padding-top:34px!important}'),
    'style.css must reserve top clearance for outline trigger above ruler ticks'
  );
  assert.equal(
    /periodic/i.test(pkg.description || ''),
    false,
    'package.json description should not retain removed 3D periodic picker text'
  );
});

console.log(`\nSummary: ${passed}/13 tests passed.`);
