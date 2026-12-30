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
    'sidebarTaskGlow',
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

test('14. 侧栏任务 Apple 27 Liquid Glass 呼吸灯 & 完成未读三态（配置、样式与状态机端到端验证）', () => {
  assert.equal(USER_DEFAULT_CONFIG.sidebarTaskGlow, 'glass');
  assert.equal(validateConfigEntry('sidebarTaskGlow', 'glass'), true);
  assert.equal(validateConfigEntry('sidebarTaskGlow', 'vivid'), true);
  assert.equal(validateConfigEntry('sidebarTaskGlow', 'off'), true);
  assert.equal(validateConfigEntry('sidebarTaskGlow', 'invalid'), false);
  assert.equal(normalizeConfig({ sidebarTaskGlow: 'vivid' }).sidebarTaskGlow, 'vivid');
  assert.equal(normalizeConfig({ sidebarTaskGlow: 'off' }).sidebarTaskGlow, 'off');
  assert.equal(normalizeConfig({ sidebarTaskGlow: 'bad' }).sidebarTaskGlow, 'glass');

  const uiRt = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const vaJs = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'visual-accents.js'), 'utf8');
  assert.ok(uiRt.includes('sidebarTaskGlow:vivid|off:glass') && uiRt.includes('|task-glow'), 'ui-runtime missing task-glow root attr sync');
  assert.ok(uiRt.includes('[data-nf-row-state="thinking"]'), 'ui-runtime missing offscreen pause for thinking rows');
  assert.ok(css.includes('[data-nf-row-state="thinking"]') && css.includes('nf-lg-breathe'), 'style.css missing thinking liquid glass breathing rules');
  assert.ok(css.includes('[data-nf-row-state="done-unread"]') && css.includes('.nf-task-done-dot'), 'style.css missing done-unread & blue dot rules');
  assert.ok(css.includes('.nf-sel-bar') && css.includes('#9A864C') && css.includes('#94681A'), 'style.css missing warm amber selection bar rules');
  assert.ok(css.includes('inset 0 0 0 .5px rgba(255,208,106,.28)'), 'style.css missing 0.5px hairline warm amber selection border');
  assert.ok(css.includes('[data-nf-row-state="thinking"][data-selected="true"]'), 'style.css missing thinking+selected amber focus frame');
  // 防跳动核心不变量：
  // 1) 旧版侧栏选中运行态覆盖规则必须隔离到 task-glow="off"，且视觉强调色运行规则不得覆盖带 data-nf-row-state 的行；
  // 2) 呼吸灯容器不含 margin-block:2px 与引发合成频闪的 backdrop-filter；done-flash 仅用纯 opacity 过渡。
  assert.ok(
    css.includes('&[data-ag-cs-task-glow="off"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)') &&
      css.includes('&:not([data-nf-row-state])::before{content:none!important;display:none!important}'),
    'style.css must isolate legacy running-row ::before/wash rules so they never fight task-glow breathing'
  );
  assert.ok(
    vaJs.includes('[data-ag-cs-row-running="1"]:not([data-nf-row-state])'),
    'visual-accents.js must not override Liquid Glass task-glow rows with legacy run-wash/run-bar rules'
  );
  const taskGlowBlock = css
    .slice(css.indexOf('/* Apple 27 Liquid Glass'), css.indexOf('/* Apple 27 圆润同心圆角模型选择器'))
    .replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(taskGlowBlock.includes('margin-block:2px'), false, 'task-glow row states must not shift vertical margin-block');
  assert.equal(taskGlowBlock.includes('backdrop-filter'), false, 'sidebar task-glow rows must avoid backdrop-filter flicker on solid sidebar');
  assert.ok(taskGlowBlock.includes('contain:strict;transform:translateZ(0);backface-visibility:hidden'), 'thinking::before must promote to stable GPU layer');
  assert.ok(taskGlowBlock.includes('@keyframes nf-lg-done-flash{0%{opacity:.92}100%{opacity:0}}'), 'done-flash must animate pure opacity without discrete background/backdrop resets');

  // 轻量 DOM 沙箱：端到端验证「思考中 → 防抖完成未读蓝+小蓝点 → 点击已读退潮」与「前台当前对话直读闪光 / 失焦当前对话保留未读」
  function mkEl(tag, attrs = {}, text = '') {
    const attrMap = new Map(Object.entries(attrs));
    const clsSet = new Set((attrs.class || '').split(/\s+/).filter(Boolean));
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      isConnected: true,
      parentElement: null,
      children: [],
      textContent: text,
      style: {},
      classList: {
        contains: (c) => clsSet.has(c),
        add: (...cs) => cs.forEach((c) => clsSet.add(c)),
        remove: (...cs) => cs.forEach((c) => clsSet.delete(c)),
      },
      get className() { return [...clsSet].join(' '); },
      set className(v) { clsSet.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); },
      get nextSibling() {
        if (!el.parentElement) return null;
        const idx = el.parentElement.children.indexOf(el);
        return idx >= 0 ? el.parentElement.children[idx + 1] || null : null;
      },
      getAttribute: (k) => (attrMap.has(k) ? attrMap.get(k) : null),
      setAttribute: (k, v) => {
        attrMap.set(k, String(v));
        if (k === 'class') el.className = v;
      },
      hasAttribute: (k) => attrMap.has(k),
      removeAttribute: (k) => attrMap.delete(k),
      appendChild: (c) => {
        if (c.parentElement) {
          const i = c.parentElement.children.indexOf(c);
          if (i >= 0) c.parentElement.children.splice(i, 1);
        }
        c.parentElement = el;
        el.children.push(c);
        return c;
      },
      remove: () => {
        if (el.parentElement) {
          const i = el.parentElement.children.indexOf(el);
          if (i >= 0) el.parentElement.children.splice(i, 1);
          el.parentElement = null;
        }
        el.isConnected = false;
      },
      contains: (node) => {
        for (let cur = node; cur; cur = cur.parentElement) if (cur === el) return true;
        return false;
      },
      matches: (sel) => {
        return sel.split(',').some((part) => {
          const s = part.trim();
          if (!s) return false;
          if (s.startsWith('.')) return clsSet.has(s.slice(1));
          const mAttr = s.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/);
          if (mAttr) return mAttr[2] === undefined ? attrMap.has(mAttr[1]) : attrMap.get(mAttr[1]) === mAttr[2];
          return el.tagName === s.toUpperCase();
        });
      },
      closest: (sel) => {
        for (let cur = el; cur; cur = cur.parentElement) if (cur.matches(sel)) return cur;
        return null;
      },
      querySelectorAll: (sel) => {
        const out = [];
        const walk = (n) => {
          for (const ch of n.children) {
            if (ch.matches(sel)) out.push(ch);
            walk(ch);
          }
        };
        walk(el);
        return out;
      },
      querySelector: (sel) => el.querySelectorAll(sel)[0] || null,
    };
    return el;
  }

  const rootBody = mkEl('body');
  const htmlEl = mkEl('html', { 'data-ag-cs-style': '1', 'data-ag-cs-task-glow': 'glass' });
  htmlEl.appendChild(rootBody);

  // 行 A：后台运行任务
  const rowA = mkEl('div', { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'conv-bg-1', 'data-selected': 'false' });
  const titleA = mkEl('span', { class: 'truncate' }, 'Codex 任务执行思考级别...');
  const rightA = mkEl('div');
  const spinA = mkEl('span', { 'data-testid': 'status-loading-spinner' });
  rightA.appendChild(spinA);
  rowA.appendChild(titleA);
  rowA.appendChild(rightA);

  // 行 B：前台正盯着看的任务
  const rowB = mkEl('div', { 'data-testid': 'conversation-row-sidebar', 'data-cascade-id': 'conv-fg-1', 'data-selected': 'true' });
  const titleB = mkEl('span', { class: 'truncate' }, '当前对话');
  const rightB = mkEl('div');
  const spinB = mkEl('span', { 'data-testid': 'status-loading-spinner' });
  rightB.appendChild(spinB);
  rowB.appendChild(titleB);
  rowB.appendChild(rightB);

  rootBody.appendChild(rowA);
  rootBody.appendChild(rowB);

  let focused = true;
  const listeners = new Map();
  const mockDoc = {
    documentElement: htmlEl,
    body: rootBody,
    hidden: false,
    hasFocus: () => focused,
    createElement: (tag) => mkEl(tag),
    querySelectorAll: (sel) => htmlEl.querySelectorAll(sel),
    querySelector: (sel) => htmlEl.querySelector(sel),
  };
  const mockWin = {
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    removeEventListener: (ev) => listeners.delete(ev),
    sessionStorage: {
      _m: new Map(),
      getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
      setItem(k, v) { this._m.set(k, String(v)); },
      removeItem(k) { this._m.delete(k); },
    },
  };

  const enhancerMod = require(path.join(ROOT, 'host-workbench-enhancer.js'));
  const origNow = Date.now;
  let fakeNow = 1_700_000_000_000;
  Date.now = () => fakeNow;
  let ctl = null;
  try {
    ctl = enhancerMod.createHostEnhancerController({
      doc: mockDoc,
      win: mockWin,
      getLang: () => 'zh-CN',
      getConfig: () => ({ sidebarTaskGlow: 'glass', navRailStyle: 'ruler' }),
    });

    // 1) 运行中：两行均为 thinking 呼吸态，不出现小蓝点；选中行 B 必须带有独立暖金定位柱 .nf-sel-bar，未选中行 A 无
    ctl.sync({ s: true });
    assert.equal(rowA.getAttribute('data-nf-row-state'), 'thinking');
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'thinking');
    assert.equal(rowA.querySelector('.nf-task-done-dot'), null);
    assert.equal(rowA.querySelector('.nf-sel-bar'), null);
    assert.ok(rowB.querySelector('.nf-sel-bar'), 'selected thinking row must render independent amber .nf-sel-bar');

    // 2) spinner 消失但仅过 200ms 与 700ms（1100ms 防抖保护期内）：仍稳定保持 thinking 不跳变
    spinA.remove();
    spinB.remove();
    const timeA = mkEl('span', {}, '刚刚');
    const timeB = mkEl('span', {}, '刚刚');
    rightA.appendChild(timeA);
    rightB.appendChild(timeB);
    fakeNow += 200;
    ctl.sync({ s: true });
    assert.equal(rowA.getAttribute('data-nf-row-state'), 'thinking');
    fakeNow += 500;
    ctl.sync({ s: true });
    assert.equal(rowA.getAttribute('data-nf-row-state'), 'thinking', 'row must stay thinking across 700ms tool-call gap');
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'thinking');

    // 3) 超过 1100ms 防抖期：后台行 A 进入 done-unread + 隐藏时间 + 挂载发光小蓝点；前台当前行 B 仅触发 done-flash 不滞留蓝框
    fakeNow += 450;
    ctl.sync({ s: true });
    assert.equal(rowA.getAttribute('data-nf-row-state'), 'done-unread');
    assert.equal(timeA.getAttribute('data-nf-time-hidden'), '1');
    assert.ok(rowA.querySelector('.nf-task-done-dot'), 'done-unread row must display blue dot');
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'done-flash');
    assert.equal(rowB.querySelector('.nf-task-done-dot'), null);

    // 3b) 选中行侧栏 spinner 暂时消失但主对话视图仍存在取消按钮时，即使超过 1100ms 仍持续保持 thinking 不闪断
    const convView = mkEl('div', { 'data-testid': 'conversation-view', 'data-cascade-id': 'conv-fg-1' });
    const inputBox = mkEl('div', { 'data-testid': 'agent-input-box' });
    const cancelBtn = mkEl('button', { 'data-testid': 'input-cancel-button' });
    inputBox.appendChild(cancelBtn);
    convView.appendChild(inputBox);
    rootBody.appendChild(convView);
    fakeNow += 1500;
    ctl.sync({ s: true });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'thinking', 'selected row must stay thinking when active conversation view still has cancel button');
    convView.remove();
    fakeNow += 1200;
    ctl.sync({ s: true });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'done-flash');

    // 4) 用户左键点击行 A：立刻标为已读（reading-out 退潮 + 移除小蓝点 + 原生时间恢复）
    const clickHandler = listeners.get('click');
    assert.equal(typeof clickHandler, 'function');
    clickHandler({ target: titleA, button: 0 });
    assert.equal(rowA.getAttribute('data-nf-row-state'), 'reading-out');
    assert.equal(rowA.querySelector('.nf-task-done-dot'), null);
    assert.equal(timeA.hasAttribute('data-nf-time-hidden'), false);

    // 5) 窗口失焦时，当前选中行 B 再次运行并跑完 -> 必须保留 done-unread + 小蓝点，切回前台获焦后不自动消，需用户点击才消
    focused = false;
    rightB.appendChild(mkEl('span', { 'data-testid': 'status-loading-spinner' }));
    fakeNow += 1000;
    ctl.sync({ s: true });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'thinking');
    rowB.querySelector('[data-testid="status-loading-spinner"]').remove();
    fakeNow += 1200;
    ctl.sync({ s: true });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'done-unread');
    const bDot = rowB.querySelector('.nf-task-done-dot');
    const bBar = rowB.querySelector('.nf-sel-bar');
    assert.ok(bDot && bBar, 'selected done-unread row must show both .nf-task-done-dot and .nf-sel-bar');
    assert.equal(bBar.contains(bDot), false, '.nf-task-done-dot must never nest inside .nf-sel-bar');

    focused = true;
    ctl.sync({ s: true });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'done-unread', 'Unfocused completion should persist until user clicks');
    clickHandler({ target: titleB, button: 0 });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'reading-out');
    assert.equal(rowB.querySelector('.nf-task-done-dot'), null);

    // 6) 右键「标为未读」联动：已读的普通行 A 被宿主插入原生小蓝点（unread-dot 或 Tailwind rounded-full 蓝点），立即恢复静态蓝框且不重复插入第二个蓝点
    rowA.removeAttribute('data-nf-row-state');
    const nativeDotA = mkEl('span', { 'data-testid': 'unread-dot', class: 'w-2 h-2 rounded-full bg-primary' });
    rightA.appendChild(nativeDotA);
    ctl.sync({ s: true });
    assert.equal(rowA.getAttribute('data-nf-row-state'), 'done-unread', 'Manually marked-unread row must show blue glass container');
    assert.equal(nativeDotA.getAttribute('data-nf-native-unread-dot'), '1', 'Native unread dot should receive Liquid Glass polish');
    assert.equal(rowA.querySelector('.nf-task-done-dot'), null, 'Must not inject duplicate dot when native unread dot already exists');

    // 右键「标为已读」/ 原生蓝点被宿主移除：自动触发 reading-out 退潮并清除原生蓝点修饰属性
    nativeDotA.remove();
    ctl.sync({ s: true });
    assert.equal(rowA.getAttribute('data-nf-row-state'), 'reading-out', 'Removing native unread dot must fade out blue glass');

    // 7) 兜底验证：即使原生蓝点无 data-testid（仅 Tailwind w-2 h-2 rounded-full），以及即使正在选中该行右键标未读，依然稳定亮起静态蓝框
    const twDotB = mkEl('span', { class: 'inline-block w-2 h-2 rounded-full bg-blue-500' });
    rightB.appendChild(twDotB);
    ctl.sync({ s: true });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'done-unread', 'Selected row marked unread via context menu must stay blue glass');
    assert.equal(twDotB.getAttribute('data-nf-native-unread-dot'), '1');
    assert.ok(rowB.querySelector('.nf-sel-bar'), 'Selected marked-unread row must keep warm amber bar');

    // 8) 主对话区交互自动标已读（滚动、点击正文、输入框打字）+ 原生未读静默防回弹 + 保护窗验证
    const mainConv = mkEl('div', { 'data-testid': 'conversation-view', 'data-cascade-id': 'conv-fg-1' });
    const msgBody = mkEl('div', {}, 'AI 回复正文内容');
    const composer = mkEl('div', { 'data-testid': 'agent-input-box' });
    const editor = mkEl('textarea');
    composer.appendChild(editor);
    mainConv.appendChild(msgBody);
    mainConv.appendChild(composer);
    rootBody.appendChild(mainConv);

    const wheelHandler = listeners.get('wheel');
    const pointerDownHandler = listeners.get('pointerdown');
    const keydownHandler = listeners.get('keydown');
    const inputHandler = listeners.get('input');
    const ctxMenuHandler = listeners.get('contextmenu');
    assert.equal(typeof wheelHandler, 'function');
    assert.equal(typeof pointerDownHandler, 'function');
    assert.equal(typeof keydownHandler, 'function');
    assert.equal(typeof inputHandler, 'function');

    // 8a) 在主对话区滚轮上下滑动 -> 当前选中行 B 立刻退潮已读，且宿主原生蓝点静默隐藏，再次 sync 不回弹
    wheelHandler({ type: 'wheel', target: msgBody });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'reading-out', 'Scrolling primary conversation must mark selected row as read');
    assert.equal(twDotB.getAttribute('data-nf-native-dot-suppressed'), '1', 'Suppressed native unread dot must stay hidden');
    ctl.sync({ s: true });
    assert.notEqual(rowB.getAttribute('data-nf-row-state'), 'done-unread', 'Subsequent sync must not bounce back suppressed native unread');

    // 8b) 右键当前行 B 点「标为未读」-> 立即解除压制重新亮蓝框，且 450ms 保护窗内不误消；超过保护窗后在输入框打字立刻消蓝
    ctxMenuHandler({ target: titleB });
    const menuMarkUnread = mkEl('button', { role: 'menuitem' }, '标为未读');
    rootBody.appendChild(menuMarkUnread);
    clickHandler({ target: menuMarkUnread, button: 0 });
    ctl.sync({ s: true });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'done-unread', 'Manual context menu mark-as-unread must lift suppression');
    assert.equal(twDotB.hasAttribute('data-nf-native-dot-suppressed'), false);
    // 保护窗内点击不误消
    pointerDownHandler({ type: 'pointerdown', button: 0, target: editor });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'done-unread', 'Must protect manual mark-as-unread during 450ms grace window');
    // 过保护窗后在输入框开始敲字 -> 立刻已读退潮
    fakeNow += 600;
    keydownHandler({ key: 'a', target: editor });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'reading-out', 'Typing in composer must mark selected row as read');

    // 8c) 失焦完成未读（非原生，由插件记录 taskUnreadMap）后，切回主对话区左键点击正文即可消蓝，无需去点左侧栏
    twDotB.remove();
    menuMarkUnread.remove();
    focused = false;
    rightB.appendChild(mkEl('span', { 'data-testid': 'status-loading-spinner' }));
    fakeNow += 1000;
    ctl.sync({ s: true });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'thinking');
    rowB.querySelector('[data-testid="status-loading-spinner"]').remove();
    fakeNow += 1300;
    ctl.sync({ s: true });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'done-unread');
    focused = true;
    // 纯修饰键 Shift 不误消
    keydownHandler({ key: 'Shift', target: editor });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'done-unread', 'Modifier-only key must not dismiss unread');
    // 左键点击主对话正文 -> 立刻已读退潮 + 移除插件小蓝点
    pointerDownHandler({ type: 'pointerdown', button: 0, target: msgBody });
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'reading-out', 'Clicking primary conversation body must mark selected row as read');
    assert.equal(rowB.querySelector('.nf-task-done-dot'), null);
    mainConv.remove();
  } finally {
    Date.now = origNow;
    ctl?.destroy?.();
  }
});

test('15. 输入框/模型弹窗单道暖金亮丝、苹果同心圆角、选中冰蓝微光与极高/极速中文裁切修复', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.ok(css.includes('border:.6px solid rgba(255,208,106,.27)'), 'composer card missing 0.6px warm amber hairline');
  assert.ok(css.includes('border:.55px solid rgba(255,208,106,.27)'), 'model-selector-trigger missing 0.55px warm amber hairline');
  assert.ok(css.includes('overflow-x:clip !important;overflow-y:visible !important') && css.includes('text-box:normal!important'), 'model/permissions triggers missing CJK bottom-clip fix');
  assert.ok(css.includes('#9E7E3A'), 'permissions-selector-trigger missing warm gold lightning visibility boost');
  assert.ok(css.includes('border-radius:18px!important') && css.includes('border:.6px solid rgba(255,208,106,.29)'), 'model selector panel missing 18px Apple radius & amber hairline');
  assert.ok(css.includes('border-radius:12px!important') && css.includes('[role="menuitem"]:has(svg.lucide-check)'), 'model options missing 12px concentric radius & ice-blue selected glow');
  assert.ok(css.includes('border-radius:14px!important'), 'effort slider card missing 14px rounded glass style');
});

test('16. 底部冷调 88% 纯柔雾 + 方案 ④ 极夜北极光丝幕（彻底取消点击与划选水波纹、零斜点、休眠）', () => {
  const hostSrc = fs.readFileSync(path.join(ROOT, 'home-ripple-host.js'), 'utf8');
  const coreSrc = fs.readFileSync(path.join(ROOT, 'ripple-core.js'), 'utf8');
  const auraSrc = fs.readFileSync(path.join(ROOT, 'conv-aura.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const panelSrc = fs.readFileSync(path.join(ROOT, 'src/runtime/flux-settings-panel.js'), 'utf8');

  // 底部极光 88% 冷调纯柔雾验证（零斜点、零暖黄段）
  assert.ok(coreSrc.includes('da = 0.;'), 'conv aura shader must disable harsh halftone dot-matrix mesh');
  assert.ok(coreSrc.includes('vec3 ice=vec3(.22,.72,.96)'), 'conv aura prismLoop must use pure cool ice-blue/indigo tones');
  assert.ok(auraSrc.includes('CONV_AURA_HEIGHT_RATIO = 0.24') && auraSrc.includes('height:24%'), 'conv aura height should converge to 24%');
  assert.ok(css.includes('.ag-cs-conv-aura-host{position:absolute;inset:auto 0 0;height:24%;z-index:0;overflow:hidden;pointer-events:none;opacity:.88;'), 'conv aura host must use 88% soft-mist opacity and 24% height');

  // 方案 ④ 极夜北极光丝幕验证 + 确认点击/划选水波纹已彻底取消
  assert.ok(!hostSrc.includes('createGlyphField'), 'home-ripple-host must not invoke ASCII createGlyphField');
  assert.ok(!hostSrc.includes('ag-cs-ripple-canvas'), 'home-ripple-host must not mount ASCII character canvas');
  assert.ok(!hostSrc.includes('nf-sd-ripple-wave') && !hostSrc.includes('nf-sd-click-ring') && !hostSrc.includes('nf-sd-rings'), 'click/drag water ripples must be completely removed');
  assert.ok(!css.includes('.nf-sd-ripple-wave') && !css.includes('.nf-sd-click-ring'), 'style.css must not contain click/drag water ripple rules');
  assert.ok(hostSrc.includes('nordic-mist') && hostSrc.includes('nf-sd-nordic-curtain') && hostSrc.includes('nf-sd-nordic-sheen'), 'missing Subtle Nordic Mist curtain layers');
  assert.ok(panelSrc.includes('首页极夜北极光丝幕') && panelSrc.includes('88% 纯柔雾'), 'settings panel missing updated Nordic Mist & 88% mist labels');

  // 校验打包后的核心样式切片确实包含极夜北极光丝幕与动画
  const cssPack = require(path.join(ROOT, 'src/compiler/css-pack.cjs'));
  const buckets = cssPack.splitCssIntoBuckets(cssPack.flattenNestedCss(css));
  assert.ok(buckets.core.includes('.nf-sd-nordic-curtain') && buckets.core.includes('nf-sd-nordic-a') && buckets.core.includes('.ag-cs-conv-aura-host'), 'core CSS bucket must include Nordic Mist & soft-mist conv aura');

  // 轻量 DOM 沙箱实测首页/对话页切换、冷调默认色相、28 颗针尖边缘微星、双层 3D 视差、冷光波纹、流式休眠与清理
  const origDoc = global.document;
  const origWin = global.window;
  const origRaf = global.requestAnimationFrame;
  const origCaf = global.cancelAnimationFrame;

  const mkNode = (tag, attrs = {}) => {
    const el = {
      tagName: String(tag).toUpperCase(),
      className: '',
      children: [],
      childNodes: null,
      parentElement: null,
      parentNode: null,
      dataset: {},
      style: {
        _vars: new Map(),
        setProperty(k, v) { this._vars.set(k, String(v)); },
        getPropertyValue(k) { return this._vars.get(k) || ''; },
      },
      _attrs: new Map(),
      _listeners: new Map(),
      hidden: false,
      get isConnected() { let p = this; while (p) { if (p === htmlEl) return true; p = p.parentElement; } return false; },
      get firstChild() { return this.children[0] || null; },
      getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; },
      hasAttribute(k) { return this._attrs.has(k); },
      setAttribute(k, v) { this._attrs.set(k, String(v)); if (k === 'class') this.className = String(v); },
      removeAttribute(k) { this._attrs.delete(k); },
      appendChild(c) {
        if (c.parentElement) c.remove();
        c.parentElement = c.parentNode = this;
        this.children.push(c);
        return c;
      },
      insertBefore(c, ref) {
        if (c.parentElement) c.remove();
        c.parentElement = c.parentNode = this;
        const idx = ref ? this.children.indexOf(ref) : -1;
        if (idx >= 0) this.children.splice(idx, 0, c);
        else this.children.push(c);
        return c;
      },
      remove() {
        if (!this.parentElement) return;
        const i = this.parentElement.children.indexOf(this);
        if (i >= 0) this.parentElement.children.splice(i, 1);
        this.parentElement = this.parentNode = null;
      },
      addEventListener(ev, fn) { this._listeners.set(ev, fn); },
      removeEventListener(ev) { this._listeners.delete(ev); },
      getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 800 }; },
      contains(node) {
        let p = node;
        while (p) { if (p === this) return true; p = p.parentElement; }
        return false;
      },
      matches(sel) {
        if (sel === '.agy-home') return this.className.split(/\s+/).includes('agy-home');
        if (sel === '[data-main-content-body]') return this.hasAttribute('data-main-content-body');
        if (sel === '[data-testid="conversation-view"]') return this.getAttribute('data-testid') === 'conversation-view';
        if (sel.startsWith('.')) return this.className.split(/\s+/).includes(sel.slice(1));
        return this.tagName === sel.toUpperCase();
      },
      closest(sel) {
        const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
        let p = this;
        while (p) {
          if (parts.some((pt) => p.matches(pt))) return p;
          p = p.parentElement;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children) {
            if (c.matches(sel)) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    };
    el.childNodes = el.children;
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };

  const htmlEl = mkNode('html', { 'data-ag-cs-style': '1' });
  const bodyEl = mkNode('body');
  const homeEl = mkNode('div', { class: 'agy-home' });
  htmlEl.appendChild(bodyEl);
  bodyEl.appendChild(homeEl);

  const mockDoc = {
    documentElement: htmlEl,
    body: bodyEl,
    hidden: false,
    createElement: (tag) => mkNode(tag),
    createElementNS: (_ns, tag) => mkNode(tag),
    querySelector: (sel) => htmlEl.querySelector(sel),
    querySelectorAll: (sel) => htmlEl.querySelectorAll(sel),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const mockWin = { addEventListener: () => {}, removeEventListener: () => {} };

  let convRunning = false;
  let convLevel = 'subtle';
  let mascotPresses = 0;

  global.document = mockDoc;
  global.window = mockWin;
  global.requestAnimationFrame = undefined;
  global.cancelAnimationFrame = undefined;

  const mod = require(path.join(ROOT, 'home-ripple-host.js'));
  const ctl = mod.createHomeRippleController({
    isDestroyed: () => false,
    isAllowed: () => true,
    isGlowAllowed: () => true,
    isConvAllowed: () => convLevel !== 'off',
    getConvLevel: () => convLevel,
    isConvRunning: () => convRunning,
    isDarkTheme: () => true,
    motionReduced: () => false,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'follow',
    onPointerPressMascot: () => { mascotPresses += 1; },
  });

  try {
    // 1) 首页挂载：默认即纯净冷调 nordic-mist + 28 颗针尖冷星（零 halo、零 canvas）
    ctl.sync();
    const m = ctl.getMount();
    assert.ok(m && m.host && m.stage && m.glowEl, 'home mount must create host, stage, and horizon glow');
    assert.equal(m.host.getAttribute('data-nf-bg'), 'nordic-mist');
    assert.equal(m.host.getAttribute('data-nf-sd-tone'), 'nordic', 'default tone must be cool nordic mist');
    assert.equal(m.host.querySelectorAll('.nf-sd-nordic-curtain').length, 1);
    assert.equal(m.host.querySelectorAll('.nf-sd-nordic-sheen').length, 1);
    const stars = m.host.querySelectorAll('.nf-sd-star');
    assert.equal(stars.length, 28, `expected exactly 28 sparse edge stars, got ${stars.length}`);
    assert.ok(stars.every((s) => Number(s.getAttribute('r')) <= 1.2), 'all stars must stay needle-fine (r <= 1.2px)');
    assert.equal(m.host.querySelectorAll('.nf-sd-halo').length, 0, 'must not render muddy halo circles');
    assert.equal(m.host.querySelectorAll('canvas').length, 0, 'must not render any canvas element');

    // 2) 鼠标移动产生双层 3D 视差（微星层 15px > 丝幕层 10px）
    const onMove = homeEl._listeners.get('pointermove');
    assert.equal(typeof onMove, 'function');
    onMove({ clientX: 1200, clientY: 800, target: homeEl });
    const cTf = m.host.querySelector('.nf-sd-curtain-layer').style.transform;
    const sTf = m.host.querySelector('.nf-sd-stars-layer').style.transform;
    assert.ok(cTf.includes('10.00px') && sTf.includes('15.00px'), `unexpected 3D parallax transforms: ${cTf} / ${sTf}`);

    // 3) 左键点击与划选拖动均不再产生任何水波纹节点（首页仍保留吉祥物通知回调）
    const onPress = homeEl._listeners.get('pointerdown');
    onPress({ button: 0, clientX: 600, clientY: 400, target: homeEl });
    onMove({ clientX: 760, clientY: 440, buttons: 1, target: homeEl });
    assert.equal(m.host.querySelectorAll('.nf-sd-ripple-wave').length, 0, 'click/drag must not spawn water ripple');
    assert.equal(m.host.querySelectorAll('.nf-sd-click-ring').length, 0, 'click/drag must not spawn click ring');
    assert.equal(m.host.querySelectorAll('.nf-sd-rings').length, 0, 'rings container must not exist');
    assert.equal(mascotPresses, 1, 'home click must still notify mascot callback');

    // 4) 切入对话页：自动切换 conv 模式、默认标准浓度 0.86、流式生成时自动休眠
    homeEl.remove();
    const mainBody = mkNode('div', { 'data-main-content-body': '1' });
    const convView = mkNode('div', { 'data-testid': 'conversation-view' });
    mainBody.appendChild(convView);
    bodyEl.appendChild(mainBody);
    ctl.sync();
    assert.equal(m.mode, 'conv');
    assert.equal(htmlEl.getAttribute('data-ag-cs-conv-ripple'), '1');
    assert.equal(mainBody.getAttribute('data-ag-cs-conv-ripple-host'), '1');
    assert.equal(m.host.style.getPropertyValue('--nf-sd-lv'), '0.86');
    assert.equal(m.glowEl, null, 'conv mode must hide home horizon glow');

    convRunning = true;
    ctl.sync();
    assert.equal(m.host.getAttribute('data-ripple-sleep'), '1', 'streaming conversation must pause nordic mist animations');
    convRunning = false;
    ctl.sync();
    assert.equal(m.host.hasAttribute('data-ripple-sleep'), false, 'ending stream must resume nordic mist animations');

    // 5) 卸载清理：DOM 与状态属性彻底清除
    ctl.unmount();
    assert.equal(ctl.getMount(), null);
    assert.equal(htmlEl.hasAttribute('data-ag-cs-conv-ripple'), false);
    assert.equal(mainBody.hasAttribute('data-ag-cs-conv-ripple-host'), false);
  } finally {
    ctl.unmount();
    global.document = origDoc;
    global.window = origWin;
    global.requestAnimationFrame = origRaf;
    global.cancelAnimationFrame = origCaf;
  }
});

test('17. 全 App 宋体衬线字体 (Songti SC) 统一与源码自动热重载引擎校验', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const panelSrc = fs.readFileSync(path.join(ROOT, 'src/runtime/flux-settings-panel.js'), 'utf8');
  const injectMod = require(path.join(ROOT, 'inject.js'));

  assert.ok(!css.includes('Google Sans'), 'style.css must no longer prioritize Google Sans');
  assert.ok(!css.includes('Newsreader'), 'home greeting must not use Newsreader');
  assert.ok(css.includes("--nf-font-serif:'Songti SC','STSong','Noto Serif CJK SC','SimSun'"), 'style.css missing Songti SC serif font stack');
  assert.ok(css.includes('html[data-ag-cs-style] body,html[data-ag-cs-style] body :not(svg){font-family:var(--font-sans)!important'), 'style.css must apply Songti SC globally across the entire app');
  assert.ok(panelSrc.includes("'Songti SC','STSong'"), 'settings panel missing Songti SC font stack');

  // 源码热重载签名校验：仅跟踪源码文件并排除运行时数据/测试目录
  assert.equal(typeof injectMod.computeFluxCodeSig, 'function');
  const sig1 = injectMod.computeFluxCodeSig(ROOT);
  const sig2 = injectMod.computeFluxCodeSig(ROOT);
  assert.equal(sig1, sig2, 'computeFluxCodeSig must be deterministic');
  const [cnt, mtime, bytes] = sig1.split(':').map(Number);
  assert.ok(cnt >= 15 && mtime > 0 && bytes > 50_000, `unexpected code signature: ${sig1}`);
});

test('18. 双宿主物理隔离 (IDE 零干扰) + 原子心跳租约锁防互杀 + 目标边界校验', () => {
  const os = require('os');
  const injectMod = require(path.join(ROOT, 'inject.js'));
  const { isEligibleTarget } = require(path.join(ROOT, 'src/cdp/transport.cjs'));
  const mcpSrc = fs.readFileSync(path.join(ROOT, 'mcp-entry.mjs'), 'utf8');
  const injectSrc = fs.readFileSync(path.join(ROOT, 'inject.js'), 'utf8');

  // 1) IDE 宿主指纹精准识别，避免桌面端与独立 IDE 插件双开互杀
  assert.equal(injectMod.isIdeMcpHost({}), false);
  assert.equal(injectMod.isIdeMcpHost({ NOCTURNE_FLUX_PLUGIN_DATA: '/tmp/app' }), false);
  assert.equal(injectMod.isIdeMcpHost({ ANTIGRAVITY_VSCODE_HOST: '1' }), true);
  assert.equal(injectMod.isIdeMcpHost({ VSCODE_PID: '2320' }), true);
  assert.equal(injectMod.isIdeMcpHost({ VSCODE_ESM_ENTRYPOINT: 'vs/workbench/api/node/extensionHostProcess' }), true);
  assert.equal(injectMod.isIdeMcpHost({ ANTIGRAVITY_VSCODE_HOST: '1', NOCTURNE_FLUX_ALLOW_IDE_HOST: '1' }), false);
  assert.ok(mcpSrc.includes('isIdeMcpHost') && mcpSrc.includes('runInIdeStandby'), 'mcp-entry.mjs must isolate IDE host');
  assert.ok(
    !injectSrc.includes('stopExistingWatcher'),
    'inject.js must no longer call stopExistingWatcher to SIGTERM-kill peers'
  );
  assert.ok(
    injectSrc.includes("process.on('SIGTERM', () => void cleanup(false))"),
    'SIGTERM must perform flicker-free cleanup(false) without stripping styles'
  );

  // 2) CDP 目标过滤严格锁定桌面端 Antigravity APP，显式拒绝所有 IDE 目标
  assert.equal(
    isEligibleTarget({
      type: 'page',
      title: '界面插件设计。 - Outside of Project - Antigravity',
      url: 'http://127.0.0.1:62909/c/3356abf6-2fe0-416c-a40c-8dfc69ceabb3',
      webSocketDebuggerUrl: 'ws://127.0.0.1:19222/devtools/page/1',
    }),
    true
  );
  assert.equal(
    isEligibleTarget({
      type: 'page',
      title: 'IDE-SSH — Antigravity IDE',
      url: 'vscode-file://vscode-app/Applications/Antigravity%20IDE.app/Contents/Resources/app/out/vs/workbench.html',
      webSocketDebuggerUrl: 'ws://127.0.0.1:56045/devtools/page/2',
    }),
    false
  );
  assert.equal(
    isEligibleTarget({
      type: 'page',
      title: 'Antigravity',
      url: 'http://127.0.0.1:61558/c/14da7f08-ac9c-402b-9ed3-240ef4c0a5d6?extensionView=true',
      webSocketDebuggerUrl: 'ws://127.0.0.1:56045/devtools/page/3',
    }),
    false
  );

  // 3) 原子心跳租约锁：双实例协作零互杀、peer 登记与主守护释放后自动无缝接管
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-lease-test-'));
  try {
    const lockFile = path.join(tmpDir, '.nocturne-flux.lock.json');
    const peersFile = path.join(tmpDir, '.nocturne-flux.peers.json');
    const legacyPidFile = path.join(tmpDir, '.nocturne-flux.pid');
    fs.writeFileSync(legacyPidFile, '99999\n');

    let now = 1_000_000;
    const aliveSet = new Set([1001, 1002]);
    const isAlive = (p) => aliveSet.has(p);

    const mgrA = injectMod.createLeaseManager({
      lockFile,
      peersFile,
      legacyPidFile,
      leaseTtlMs: 14_000,
      pid: 1001,
      isPidAliveFn: isAlive,
      nowFn: () => now,
    });
    const mgrB = injectMod.createLeaseManager({
      lockFile,
      peersFile,
      legacyPidFile,
      leaseTtlMs: 14_000,
      pid: 1002,
      isPidAliveFn: isAlive,
      nowFn: () => now,
    });

    // A 首次拿到主租约并清理历史 .pid
    const rA1 = mgrA.tryAcquireOrRenew();
    assert.deepEqual(rA1, { acquired: true, leaderPid: 1001 });
    assert.equal(fs.existsSync(legacyPidFile), false, 'legacy .pid file must be cleaned on lease acquire');

    // B 尝试获取时自动礼让进入待机，绝不抢锁，并登记为存活 peer
    now += 1000;
    const rB1 = mgrB.tryAcquireOrRenew();
    assert.deepEqual(rB1, { acquired: false, leaderPid: 1001 });
    assert.equal(mgrA.hasAliveOtherPeer(), true, 'leader must detect alive standby peer');

    // A 优雅释放后，B 立即无缝接管主租约，且不再有其他 peer
    now += 1000;
    mgrA.release();
    aliveSet.delete(1001);
    const rB2 = mgrB.tryAcquireOrRenew();
    assert.deepEqual(rB2, { acquired: true, leaderPid: 1002 });
    assert.equal(mgrB.hasAliveOtherPeer(), false);
    mgrB.release();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

console.log(`\nSummary: ${passed}/18 tests passed.`);
