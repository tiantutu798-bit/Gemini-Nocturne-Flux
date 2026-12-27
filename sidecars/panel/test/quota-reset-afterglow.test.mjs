import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createTurnQuotaLedger } from '../backend/turn-quota-ledger.mjs';
import {
  buildPreviewAfterglowPayload,
  createQuotaResetTracker,
  mountCapsuleWingAfterglow,
} from '../src/components/widgets/QuotaResetAfterglow.js';

function makeTelemetry({
  email = 'user@example.com',
  g5hRem = 60,
  g5hReset = '2026-12-19T14:00:00.000Z',
  gWkRem = 40,
  gWkReset = '2026-12-21T08:00:00.000Z',
  c5hRem = 80,
  c5hReset = '2026-12-19T14:00:00.000Z',
  cWkRem = 50,
  cWkReset = '2026-12-21T08:00:00.000Z',
  hasOfficialData = true,
  isStale = false,
  language = 'zh-CN',
} = {}) {
  return {
    account: { email },
    settings: { language },
    quotas: {
      meta: { hasOfficialData, isStale },
      pools: [
        {
          poolKey: 'Gemini',
          family: 'Gemini',
          remainingPct: g5hRem,
          usedPct: 100 - g5hRem,
          resetTime: g5hReset,
          weeklyRemainingPct: gWkRem,
          weeklyUsedPct: 100 - gWkRem,
          weeklyResetTime: gWkReset,
        },
        {
          poolKey: 'Claude & GPT',
          family: 'Claude & GPT',
          remainingPct: c5hRem,
          usedPct: 100 - c5hRem,
          resetTime: c5hReset,
          weeklyRemainingPct: cWkRem,
          weeklyUsedPct: 100 - cWkRem,
          weeklyResetTime: cWkReset,
        },
      ],
    },
  };
}

test('QuotaResetTracker: cold start, account switch, stale snapshots, and minor reservation bounces never false-trigger', () => {
  const tracker = createQuotaResetTracker();
  const t0 = Date.parse('2026-12-19T12:00:00.000Z');

  // 冷启动满血状态不误报
  assert.equal(tracker.observe(makeTelemetry({ g5hRem: 100, gWkRem: 100 }), t0), null);

  // 正常消耗后退租微幅回弹（+4%）不误报
  assert.equal(tracker.observe(makeTelemetry({ g5hRem: 52, gWkRem: 40 }), t0 + 10_000), null);
  assert.equal(tracker.observe(makeTelemetry({ g5hRem: 56, gWkRem: 40.5 }), t0 + 20_000), null);

  // 过期快照不误报
  assert.equal(
    tracker.observe(makeTelemetry({ g5hRem: 100, isStale: true }), t0 + 30_000),
    null
  );

  // 切换到另一个满血账号时仅重建基线，绝不误报
  assert.equal(
    tracker.observe(
      makeTelemetry({
        email: 'second@example.com',
        g5hRem: 100,
        gWkRem: 100,
        g5hReset: '2026-12-19T19:00:00.000Z',
        gWkReset: '2026-12-26T08:00:00.000Z',
      }),
      t0 + 40_000
    ),
    null
  );
});

test('QuotaResetTracker: detects 5h reset, weekly reset, combined reset, and deduplicates same cycle', () => {
  const tracker = createQuotaResetTracker();
  const t0 = Date.parse('2026-12-19T13:55:00.000Z');

  // 建立基线
  assert.equal(tracker.observe(makeTelemetry({ g5hRem: 18, gWkRem: 32 }), t0), null);

  // 1) 5 小时重置：resetTime 推进 5h 且剩余回满 100%
  const ev5h = tracker.observe(
    makeTelemetry({
      g5hRem: 100,
      g5hReset: '2026-12-19T19:00:00.000Z',
      gWkRem: 32,
    }),
    t0 + 6 * 60_000
  );
  assert.ok(ev5h, '5h reset should trigger Wing Afterglow');
  assert.equal(ev5h.kind, '5h');
  assert.deepEqual(ev5h.metricKeys, ['gemini_5h']);
  assert.match(ev5h.labelText, /G5h/);

  // 同一周期重复刷新绝不二次触发
  assert.equal(
    tracker.observe(
      makeTelemetry({
        g5hRem: 100,
        g5hReset: '2026-12-19T19:00:00.000Z',
        gWkRem: 32,
      }),
      t0 + 7 * 60_000
    ),
    null
  );

  // 2) 周限与 Claude 5h 同时重置 -> 合并为高规格周限《羽翼余晖》
  const evWeekly = tracker.observe(
    makeTelemetry({
      g5hRem: 98,
      g5hReset: '2026-12-19T19:00:00.000Z',
      gWkRem: 100,
      gWkReset: '2026-12-28T08:00:00.000Z',
      c5hRem: 100,
      c5hReset: '2026-12-19T19:00:00.000Z',
    }),
    Date.parse('2026-12-21T08:05:00.000Z')
  );
  assert.ok(evWeekly, 'Weekly reset should trigger Wing Afterglow');
  assert.equal(evWeekly.kind, 'weekly');
  assert.ok(evWeekly.metricKeys.includes('gemini_weekly'));
  assert.ok(evWeekly.metricKeys.includes('claude_5h'));
  assert.match(evWeekly.labelText, /G周/);
  assert.match(evWeekly.labelText, /C5h/);
});

test('mountCapsuleWingAfterglow: toggles classes, highlights matching slots, and cleans up on dispose', () => {
  function makeMockEl(tag = 'span', rect = null) {
    const attrs = new Map();
    const classes = new Set();
    const styles = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      isConnected: true,
      children,
      firstChild: null,
      textContent: '',
      style: {
        setProperty: (k, v) => styles.set(k, String(v)),
        getPropertyValue: (k) => styles.get(k) || '',
      },
      getBoundingClientRect: () => rect || { left: 0, top: 0, width: 0, height: 0 },
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        toggle: (c, force) => (force ? classes.add(c) : classes.delete(c)),
        contains: (c) => classes.has(c),
      },
      setAttribute: (k, v) => {
        attrs.set(k, String(v));
        if (k === 'class') {
          classes.clear();
          for (const part of String(v).split(/\s+/).filter(Boolean)) classes.add(part);
        }
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      removeAttribute: (k) => attrs.delete(k),
      hasAttribute: (k) => attrs.has(k),
      appendChild: (child) => {
        children.push(child);
        el.firstChild = children[0] || null;
        return child;
      },
      insertBefore: (child, ref) => {
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, child);
        else children.unshift(child);
        el.firstChild = children[0] || null;
        return child;
      },
      remove: () => {
        el.isConnected = false;
      },
      get offsetWidth() {
        return 120;
      },
    };
    return el;
  }

  const prevDoc = globalThis.document;
  globalThis.document = {
    createElement: (tag) => makeMockEl(tag),
  };

  try {
    const portalShadow = makeMockEl('div');
    const capsuleBtn = makeMockEl('button', { left: 900, top: 6, width: 120, height: 28 });
    const slotG5h = makeMockEl('span');
    slotG5h.setAttribute('data-metric', 'gemini_5h');
    const slotGWk = makeMockEl('span');
    slotGWk.setAttribute('data-metric', 'gemini_weekly');

    const ctrl = mountCapsuleWingAfterglow(capsuleBtn, {
      portalRoot: portalShadow,
      getSlotElements: () => [slotG5h, slotGWk],
      isComposerDock: () => false,
    });

    const ok = ctrl.trigger(buildPreviewAfterglowPayload('weekly', false));
    assert.equal(ok, true);
    assert.equal(ctrl.isPlaying(), true);
    assert.equal(capsuleBtn.getAttribute('data-wing-afterglow'), 'weekly');
    assert.equal(capsuleBtn.classList.contains('is-wing-afterglow'), true);
    assert.equal(slotGWk.classList.contains('is-quota-reborn'), true);
    assert.equal(slotG5h.classList.contains('is-quota-reborn'), false);

    // 验证全屏舞台挂载到 portalShadow，且准确锁定胶囊中心光心坐标
    const fsStage = ctrl.getFullscreenStageEl();
    assert.ok(fsStage, 'Fullscreen stage should mount when portalRoot is provided');
    assert.equal(fsStage.classList.contains('is-active'), true);
    assert.equal(fsStage.getAttribute('data-wing-afterglow'), 'weekly');
    assert.equal(fsStage.style.getPropertyValue('--wing-ox'), '960px');
    assert.equal(fsStage.style.getPropertyValue('--wing-oy'), '20px');

    ctrl.dispose();
    assert.equal(ctrl.isPlaying(), false);
    assert.equal(capsuleBtn.classList.contains('is-wing-afterglow'), false);
    assert.equal(slotGWk.classList.contains('is-quota-reborn'), false);
    assert.equal(fsStage.classList.contains('is-active'), false);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('TurnQuotaLedger: persists across full App quit/relaunch, triggers afterglow on 100% return, and stops after ack', () => {
  let diskSnapshot = null;
  const tBeforeQuit = Date.parse('2026-12-19T12:00:00.000Z');
  const reset5hOld = '2026-12-19T16:00:00.000Z';
  const resetWkOld = '2026-12-21T08:00:00.000Z';

  // 进程 1（退出 App 前）：G5h 用掉 42%，G周 用掉 88%
  const ledgerRun1 = createTurnQuotaLedger({
    loadState: () => diskSnapshot,
    saveState: (payload) => {
      diskSnapshot = JSON.parse(JSON.stringify(payload));
    },
    persistMinIntervalMs: 0,
  });
  ledgerRun1.observe({
    accountName: 'user@example.com',
    quotaPoolsMap: new Map([
      [
        'Gemini',
        {
          poolKey: 'Gemini',
          family: 'Gemini',
          usedPct: 42.0,
          remainingPct: 58.0,
          resetTime: reset5hOld,
          weeklyUsedPct: 88.0,
          weeklyRemainingPct: 12.0,
          weeklyResetTime: resetWkOld,
          cycle5h: { costUsd: 12.0 },
          cycleWeekly: { costUsd: 55.0 },
        },
      ],
    ]),
    hasOfficialData: true,
    nowMs: tBeforeQuit,
  });
  ledgerRun1.flush(tBeforeQuit);
  assert.ok(diskSnapshot, 'State should persist before quit');
  assert.equal(ledgerRun1.getPendingResetEvent('user@example.com'), null);

  // 彻底退出 App 6 小时后重启（进程 2，全新内存、仅从硬盘加载 diskSnapshot；G5h 已在离线期间回满 100%，甚至 resetTime 暂空）
  const tAfterRelaunch = Date.parse('2026-12-19T18:00:00.000Z');
  const ledgerRun2 = createTurnQuotaLedger({
    loadState: () => diskSnapshot,
    saveState: (payload) => {
      diskSnapshot = JSON.parse(JSON.stringify(payload));
    },
    persistMinIntervalMs: 0,
  });
  ledgerRun2.observe({
    accountName: 'user@example.com',
    quotaPoolsMap: new Map([
      [
        'Gemini',
        {
          poolKey: 'Gemini',
          family: 'Gemini',
          usedPct: 0,
          remainingPct: 100,
          resetTime: '', // 离线后尚未发起首轮，resetTime 可能暂时为空
          weeklyUsedPct: 88.0,
          weeklyRemainingPct: 12.0,
          weeklyResetTime: resetWkOld,
          cycle5h: { costUsd: 0 },
          cycleWeekly: { costUsd: 55.0 },
        },
      ],
    ]),
    hasOfficialData: true,
    nowMs: tAfterRelaunch,
  });

  const pendingAfterRelaunch = ledgerRun2.getPendingResetEvent('user@example.com', false, tAfterRelaunch);
  assert.ok(pendingAfterRelaunch, 'Relaunching after offline 5h reset must produce pendingResetEvent');
  assert.equal(pendingAfterRelaunch.kind, '5h');
  assert.deepEqual(pendingAfterRelaunch.metricKeys, ['gemini_5h']);
  assert.match(pendingAfterRelaunch.labelText, /G5h/);

  // 确认播放后立即落盘清除；再次重启同周期不再重复闪
  assert.equal(
    ledgerRun2.ackResetEvent('user@example.com', pendingAfterRelaunch.eventId, tAfterRelaunch + 1000),
    true
  );
  assert.equal(ledgerRun2.getPendingResetEvent('user@example.com', false, tAfterRelaunch + 2000), null);

  const ledgerRun3 = createTurnQuotaLedger({
    loadState: () => diskSnapshot,
    saveState: (payload) => {
      diskSnapshot = JSON.parse(JSON.stringify(payload));
    },
    persistMinIntervalMs: 0,
  });
  ledgerRun3.observe({
    accountName: 'user@example.com',
    quotaPoolsMap: new Map([
      [
        'Gemini',
        {
          poolKey: 'Gemini',
          family: 'Gemini',
          usedPct: 0,
          remainingPct: 100,
          resetTime: '',
          weeklyUsedPct: 88.0,
          weeklyRemainingPct: 12.0,
          weeklyResetTime: resetWkOld,
          cycle5h: { costUsd: 0 },
          cycleWeekly: { costUsd: 55.0 },
        },
      ],
    ]),
    hasOfficialData: true,
    nowMs: tAfterRelaunch + 5 * 60_000,
  });
  assert.equal(
    ledgerRun3.getPendingResetEvent('user@example.com', false, tAfterRelaunch + 5 * 60_000),
    null,
    'Already-acked reset cycle should not replay on immediate second relaunch'
  );
});

test('TurnQuotaLedger & overlay.css: detects 5h reset even when immediately followed by 6% usage, and fullscreen stage avoids contain:strict / screen blend clipping', () => {
  const ledger = createTurnQuotaLedger({ loadState: null, saveState: null });
  const t0 = Date.parse('2026-12-23T02:00:00.000Z');
  const reset5hOld = '2026-12-23T06:00:00.000Z';
  const reset5hNew = '2026-12-23T11:30:00.000Z';
  const resetWk = '2026-12-27T02:00:00.000Z';

  // 旧周期消费了 14.7%
  ledger.observe({
    accountName: 'active@example.com',
    quotaPoolsMap: new Map([
      [
        'Gemini',
        {
          poolKey: 'Gemini',
          family: 'Gemini',
          usedPct: 14.7,
          remainingPct: 85.3,
          resetTime: reset5hOld,
          weeklyUsedPct: 40,
          weeklyRemainingPct: 60,
          weeklyResetTime: resetWk,
          cycle5h: { costUsd: 3.4 },
          cycleWeekly: { costUsd: 40 },
        },
      ],
    ]),
    hasOfficialData: true,
    nowMs: t0,
  });

  // 5h 重置后第一拍前已经聊了一句（消耗 6.2%，还剩 93.8%），resetTime 推进 5.5h -> 依然必须命中重置
  ledger.observe({
    accountName: 'active@example.com',
    quotaPoolsMap: new Map([
      [
        'Gemini',
        {
          poolKey: 'Gemini',
          family: 'Gemini',
          usedPct: 6.2,
          remainingPct: 93.8,
          resetTime: reset5hNew,
          weeklyUsedPct: 41.5,
          weeklyRemainingPct: 58.5,
          weeklyResetTime: resetWk,
          cycle5h: { costUsd: 1.2 },
          cycleWeekly: { costUsd: 41.2 },
        },
      ],
    ]),
    hasOfficialData: true,
    nowMs: t0 + 4.5 * 3600_000,
  });

  const ev = ledger.getPendingResetEvent('active@example.com', false, t0 + 4.5 * 3600_000);
  assert.ok(ev, '5h reset followed by immediate 6.2% usage must still trigger afterglow');
  assert.equal(ev.kind, '5h');
  assert.deepEqual(ev.metricKeys, ['gemini_5h']);

  // 验证全屏舞台 CSS 显式占满 100vw/100vh 且不设 contain:strict 或 mix-blend-mode:screen
  const here = dirname(fileURLToPath(import.meta.url));
  const css = readFileSync(join(here, '../src/styles/overlay.css'), 'utf8');
  const stageIdx = css.indexOf('.wm-fs-wing-stage {');
  assert.ok(stageIdx >= 0, 'overlay.css must define .wm-fs-wing-stage');
  const fsBlock = css.slice(stageIdx);
  assert.ok(fsBlock.includes('width: 100vw;') && fsBlock.includes('height: 100vh;'));
  assert.equal(fsBlock.includes('contain: strict'), false, 'Fullscreen stage must not use contain: strict');
  assert.equal(
    fsBlock.includes('mix-blend-mode: screen'),
    false,
    'Fullscreen stage inside isolated Shadow DOM portal must not rely on mix-blend-mode: screen'
  );
});

test('TurnQuotaLedger.queuePreviewResetEvent: supports cross-window sidecar preview without mutating disk state or real reset cycles', () => {
  let saveCalls = 0;
  const ledger = createTurnQuotaLedger({
    loadState: () => null,
    saveState: () => {
      saveCalls += 1;
    },
    persistMinIntervalMs: 0,
  });

  const t0 = Date.parse('2026-12-23T08:00:00.000Z');
  // 建立正常消耗基线
  ledger.observe({
    accountName: 'preview@example.com',
    quotaPoolsMap: new Map([
      [
        'Gemini',
        {
          poolKey: 'Gemini',
          family: 'Gemini',
          usedPct: 35,
          remainingPct: 65,
          resetTime: '2026-12-23T12:00:00.000Z',
          weeklyUsedPct: 50,
          weeklyRemainingPct: 50,
          weeklyResetTime: '2026-12-28T00:00:00.000Z',
          cycle5h: { costUsd: 5 },
          cycleWeekly: { costUsd: 30 },
        },
      ],
    ]),
    hasOfficialData: true,
    nowMs: t0,
  });
  const savesBeforePreview = saveCalls;

  // 1) 发起周限试看预览：无需落盘，立刻产出 isPreview 载荷
  const eventId = ledger.queuePreviewResetEvent('weekly', t0 + 1000);
  assert.match(eventId, /^preview:weekly:/);
  assert.equal(saveCalls, savesBeforePreview, 'Preview queue must remain memory-only');

  const pending = ledger.getPendingResetEvent('preview@example.com', false, t0 + 2000);
  assert.ok(pending, 'Preview event should be surfaced via getPendingResetEvent');
  assert.equal(pending.eventId, eventId);
  assert.equal(pending.kind, 'weekly');
  assert.equal(pending.isPreview, true);
  assert.deepEqual(pending.metricKeys, ['gemini_weekly']);
  assert.match(pending.labelText, /G周/);

  // 2) 回执确认后立刻清空且仍不写盘
  assert.equal(ledger.ackResetEvent('preview@example.com', eventId, t0 + 2500), true);
  assert.equal(ledger.getPendingResetEvent('preview@example.com', false, t0 + 3000), null);
  assert.equal(saveCalls, savesBeforePreview, 'Acking preview must not pollute disk state');

  // 3) 预览事件超过 15s TTL 自动过期
  const eventId5h = ledger.queuePreviewResetEvent('5h', t0 + 5000);
  assert.match(eventId5h, /^preview:5h:/);
  assert.equal(
    ledger.getPendingResetEvent('preview@example.com', false, t0 + 5000 + 16_000),
    null,
    'Expired preview event must not fire'
  );

  // 4) 验证设置页与桥接路由接线完整
  const here = dirname(fileURLToPath(import.meta.url));
  const settingsTabSrc = readFileSync(
    join(here, '../src/views/settings/SettingsStructureTab.js'),
    'utf8'
  );
  const apiActionsSrc = readFileSync(join(here, '../backend/api-actions.mjs'), 'utf8');
  assert.ok(
    settingsTabSrc.includes("callSidecarApi('/api/settings'") &&
      settingsTabSrc.includes("quota_reset_preview"),
    'SettingsStructureTab must relay preview trigger over bridge when outside main window'
  );
  assert.ok(
    apiActionsSrc.includes("data.__bridgeAction === 'quota_reset_preview'"),
    'api-actions.mjs must handle quota_reset_preview bridge action'
  );

  // 5) 验证顶栏方案 A 灵动液态玻璃双胶囊样式存在、采用零频闪纯合成层渲染且保留纯白文字与定宽保护
  const overlayCss = readFileSync(join(here, '../src/styles/overlay.css'), 'utf8');
  const dualPillStart = overlayCss.indexOf('.wm-multi-btn {');
  const dualPillEnd = overlayCss.indexOf('.wm-cap-slot {', dualPillStart);
  assert.ok(dualPillStart >= 0 && dualPillEnd > dualPillStart, 'overlay.css must contain dual-pill style block');
  const dualPillBlock = overlayCss
    .slice(dualPillStart, dualPillEnd)
    .replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(
    overlayCss.includes('@keyframes wm-sonar-ring') &&
      overlayCss.includes('.wm-multi-btn.is-running') &&
      dualPillBlock.includes('transform: translateZ(0)') &&
      dualPillBlock.includes('backface-visibility: hidden') &&
      !dualPillBlock.includes('backdrop-filter') &&
      overlayCss.includes('.wm-quota-pct {') &&
      overlayCss.includes('min-width: 22px;'),
    'overlay.css must include flicker-free Scheme A Liquid Glass dual-pill styling with stable percentage width'
  );
});
