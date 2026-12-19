import test from 'node:test';
import assert from 'node:assert/strict';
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
  function makeMockEl(tag = 'span') {
    const attrs = new Map();
    const classes = new Set();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      isConnected: true,
      children,
      firstChild: null,
      textContent: '',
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
    const capsuleBtn = makeMockEl('button');
    const slotG5h = makeMockEl('span');
    slotG5h.setAttribute('data-metric', 'gemini_5h');
    const slotGWk = makeMockEl('span');
    slotGWk.setAttribute('data-metric', 'gemini_weekly');

    const ctrl = mountCapsuleWingAfterglow(capsuleBtn, {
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

    ctrl.dispose();
    assert.equal(ctrl.isPlaying(), false);
    assert.equal(capsuleBtn.classList.contains('is-wing-afterglow'), false);
    assert.equal(slotGWk.classList.contains('is-quota-reborn'), false);
  } finally {
    globalThis.document = prevDoc;
  }
});
