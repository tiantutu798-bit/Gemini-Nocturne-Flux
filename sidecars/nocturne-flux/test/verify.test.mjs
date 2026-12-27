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
  assert.ok(uiRt.includes('sidebarTaskGlow:vivid|off:glass') && uiRt.includes('|task-glow'), 'ui-runtime missing task-glow root attr sync');
  assert.ok(uiRt.includes('[data-nf-row-state="thinking"]'), 'ui-runtime missing offscreen pause for thinking rows');
  assert.ok(css.includes('[data-nf-row-state="thinking"]') && css.includes('nf-lg-breathe'), 'style.css missing thinking liquid glass breathing rules');
  assert.ok(css.includes('[data-nf-row-state="done-unread"]') && css.includes('.nf-task-done-dot'), 'style.css missing done-unread & blue dot rules');
  assert.ok(css.includes('.nf-sel-bar') && css.includes('#FFE48A') && css.includes('#FFB732'), 'style.css missing warm amber selection bar rules');
  assert.ok(css.includes('inset 0 0 0 .5px rgba(255,208,106,.58)'), 'style.css missing 0.5px hairline warm amber selection border');
  assert.ok(css.includes('[data-nf-row-state="thinking"][data-selected="true"]'), 'style.css missing thinking+selected amber focus frame');
  assert.ok(css.includes('backdrop-filter:blur(22px)') && css.includes('backdrop-filter:blur(24px)'), 'style.css missing enhanced Apple 27 Liquid Glass blur');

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

    // 2) spinner 消失但仅过 200ms（防抖保护期内）：仍保持 thinking
    spinA.remove();
    spinB.remove();
    const timeA = mkEl('span', {}, '刚刚');
    const timeB = mkEl('span', {}, '刚刚');
    rightA.appendChild(timeA);
    rightB.appendChild(timeB);
    fakeNow += 200;
    ctl.sync({ s: true });
    assert.equal(rowA.getAttribute('data-nf-row-state'), 'thinking');

    // 3) 超过 550ms 防抖期：后台行 A 进入 done-unread + 隐藏时间 + 挂载发光小蓝点；前台当前行 B 仅触发 done-flash 不滞留蓝框
    fakeNow += 450;
    ctl.sync({ s: true });
    assert.equal(rowA.getAttribute('data-nf-row-state'), 'done-unread');
    assert.equal(timeA.getAttribute('data-nf-time-hidden'), '1');
    assert.ok(rowA.querySelector('.nf-task-done-dot'), 'done-unread row must display blue dot');
    assert.equal(rowB.getAttribute('data-nf-row-state'), 'done-flash');
    assert.equal(rowB.querySelector('.nf-task-done-dot'), null);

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
    fakeNow += 700;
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
  } finally {
    Date.now = origNow;
    ctl?.destroy?.();
  }
});

test('15. 输入框/模型弹窗单道暖金亮丝、苹果同心圆角、选中冰蓝微光与极高/极速中文裁切修复', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.ok(css.includes('border:.6px solid rgba(255,208,106,.56)'), 'composer card missing 0.6px warm amber hairline');
  assert.ok(css.includes('border:.55px solid rgba(255,208,106,.56)'), 'model-selector-trigger missing 0.55px warm amber hairline');
  assert.ok(css.includes('overflow-x:clip !important;overflow-y:visible !important') && css.includes('text-box:normal!important'), 'model/permissions triggers missing CJK bottom-clip fix');
  assert.ok(css.includes('#FFD166'), 'permissions-selector-trigger missing warm gold lightning visibility boost');
  assert.ok(css.includes('border-radius:18px!important') && css.includes('border:.6px solid rgba(255,208,106,.58)'), 'model selector panel missing 18px Apple radius & amber hairline');
  assert.ok(css.includes('border-radius:12px!important') && css.includes('[role="menuitem"]:has(svg.lucide-check)'), 'model options missing 12px concentric radius & ice-blue selected glow');
  assert.ok(css.includes('border-radius:14px!important'), 'effort slider card missing 14px rounded glass style');
});

console.log(`\nSummary: ${passed}/15 tests passed.`);
