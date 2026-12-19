import test from 'node:test';
import assert from 'node:assert/strict';
import { createTurnQuotaLedger } from '../backend/turn-quota-ledger.mjs';
import {
  classifyModelBillingChannel,
  computeStepCost,
  resolveModelInfo,
} from '../backend/model-pricing.mjs';
import { rebuildActiveCatalog } from '../backend/pricing-catalog.mjs';
import {
  alignContextChannelsToPrompt,
  isReliableApiContextPrompt,
} from '../shared/telemetry-display-rules.mjs';
import { isAntigravityMainPageTarget } from '../backend/window-bridge.mjs';
import {
  buildTurnUsageSummaries,
  computeTurnQuotaDeductions,
} from '../src/components/widgets/TurnUsageCardWidget.js';

function makePoolMap({ g5hUsed, gWkUsed, g5hCost, gWkCost, reset5h, resetWk }) {
  return new Map([
    [
      'Gemini',
      {
        poolKey: 'Gemini',
        family: 'Gemini',
        usedPct: g5hUsed,
        remainingPct: Math.max(0, 100 - g5hUsed),
        resetTime: reset5h,
        weeklyUsedPct: gWkUsed,
        weeklyRemainingPct: Math.max(0, 100 - gWkUsed),
        weeklyResetTime: resetWk,
        cycle5h: { costUsd: g5hCost },
        cycleWeekly: { costUsd: gWkCost },
      },
    ],
  ]);
}

test('TurnQuotaLedger eliminates external/cross-account weekly baseline inflation and locks observed drops', () => {
  let persisted = null;
  const ledger = createTurnQuotaLedger({
    loadState: () => null,
    saveState: (p) => {
      persisted = p;
    },
    persistMinIntervalMs: 0,
  });

  const reset5h = '2026-12-19T14:00:00.000Z';
  const resetWk = '2026-12-21T08:00:00.000Z';
  const t0 = Date.parse('2026-12-19T09:00:00.000Z');

  // 第 1 拍：建立基线（周限已受外部/跨账号污染达 88.3%，本机仅录得 $49.11）
  ledger.observe({
    accountName: 'user@example.com',
    quotaPoolsMap: makePoolMap({
      g5hUsed: 2.0,
      gWkUsed: 88.3,
      g5hCost: 0.6,
      gWkCost: 49.11,
      reset5h,
      resetWk,
    }),
    hasOfficialData: true,
    activeCascadeId: 'conv-alpha',
    activeTurnPoolCosts: new Map([[1, { Gemini: 0.6 }]]),
    activeConvRunning: false,
    nowMs: t0,
  });

  // 第 2 拍：第 2 轮消耗 $0.88，官方真实扣减 G5h +2.6% (2.95%/USD)、G周 +0.7% (0.80%/USD)
  ledger.observe({
    accountName: 'user@example.com',
    quotaPoolsMap: makePoolMap({
      g5hUsed: 4.6,
      gWkUsed: 89.0,
      g5hCost: 1.48,
      gWkCost: 49.99,
      reset5h,
      resetWk,
    }),
    hasOfficialData: true,
    activeCascadeId: 'conv-alpha',
    activeTurnPoolCosts: new Map([
      [1, { Gemini: 0.6 }],
      [2, { Gemini: 0.88 }],
    ]),
    activeConvRunning: false,
    nowMs: t0 + 15_000,
  });

  const cal = ledger.getPoolCalibration('user@example.com');
  assert.ok(cal.Gemini, 'Gemini calibration should exist');
  assert.ok(
    Math.abs(cal.Gemini.rate5hPerUsd - 2.9545) < 0.05,
    `Expected G5h rate ~2.95%/USD, got ${cal.Gemini.rate5hPerUsd}`
  );
  assert.ok(
    Math.abs(cal.Gemini.rateWeeklyPerUsd - 0.7955) < 0.05,
    `Expected G周 rate ~0.80%/USD (not inflated 1.78%/USD), got ${cal.Gemini.rateWeeklyPerUsd}`
  );

  const convLedger = ledger.getConversationTurnLedger('user@example.com', 'conv-alpha');
  assert.equal(convLedger['2']?.G5h?.source, 'observed');
  assert.equal(convLedger['2']?.G5h?.dropPct, 2.6);
  assert.equal(convLedger['2']?.['G周']?.source, 'observed');
  assert.equal(convLedger['2']?.['G周']?.dropPct, 0.7);

  // 第 3 拍：空闲 2 分钟后其他设备消耗了 5.0% 周限与 10.0% 5h，不得污染斜率也不得改变第 2 轮锁定值
  ledger.observe({
    accountName: 'user@example.com',
    quotaPoolsMap: makePoolMap({
      g5hUsed: 14.6,
      gWkUsed: 94.0,
      g5hCost: 1.48,
      gWkCost: 49.99,
      reset5h,
      resetWk,
    }),
    hasOfficialData: true,
    activeCascadeId: 'conv-alpha',
    activeTurnPoolCosts: new Map([
      [1, { Gemini: 0.6 }],
      [2, { Gemini: 0.88 }],
    ]),
    activeConvRunning: false,
    nowMs: t0 + 150_000,
  });

  const calAfterExternal = ledger.getPoolCalibration('user@example.com');
  assert.equal(calAfterExternal.Gemini.rateWeeklyPerUsd, cal.Gemini.rateWeeklyPerUsd);
  assert.equal(calAfterExternal.Gemini.rate5hPerUsd, cal.Gemini.rate5hPerUsd);

  const convLedgerAfterExternal = ledger.getConversationTurnLedger('user@example.com', 'conv-alpha');
  assert.equal(convLedgerAfterExternal['2']?.['G周']?.dropPct, 0.7);
  assert.ok(persisted && persisted.schemaVersion === 1, 'Ledger should persist state');
});

test('TurnQuotaLedger captures 5-45s server reporting lag and reverts reservation bounce', () => {
  const ledger = createTurnQuotaLedger({ loadState: null, saveState: null });
  const reset5h = '2026-12-19T14:00:00.000Z';
  const resetWk = '2026-12-21T08:00:00.000Z';
  const t0 = Date.parse('2026-12-19T10:00:00.000Z');

  // 基线
  ledger.observe({
    accountName: 'lag@example.com',
    quotaPoolsMap: makePoolMap({
      g5hUsed: 10.0,
      gWkUsed: 20.0,
      g5hCost: 3.0,
      gWkCost: 25.0,
      reset5h,
      resetWk,
    }),
    hasOfficialData: true,
    activeCascadeId: 'conv-lag',
    activeTurnPoolCosts: new Map([[1, { Gemini: 0.3 }]]),
    nowMs: t0,
  });

  // t+5s: 第 2 轮已花完 $0.50，但服务端配额延迟尚未跳变 (deltaPct = 0)
  ledger.observe({
    accountName: 'lag@example.com',
    quotaPoolsMap: makePoolMap({
      g5hUsed: 10.0,
      gWkUsed: 20.0,
      g5hCost: 3.5,
      gWkCost: 25.5,
      reset5h,
      resetWk,
    }),
    hasOfficialData: true,
    activeCascadeId: 'conv-lag',
    activeTurnPoolCosts: new Map([
      [1, { Gemini: 0.3 }],
      [2, { Gemini: 0.5 }],
    ]),
    nowMs: t0 + 5_000,
  });

  // t+17s: 12s 后服务端补报 G5h +1.5%（含预占 +0.3%）、G周 +0.4%
  ledger.observe({
    accountName: 'lag@example.com',
    quotaPoolsMap: makePoolMap({
      g5hUsed: 11.8,
      gWkUsed: 20.4,
      g5hCost: 3.5,
      gWkCost: 25.5,
      reset5h,
      resetWk,
    }),
    hasOfficialData: true,
    activeCascadeId: 'conv-lag',
    activeTurnPoolCosts: new Map([
      [1, { Gemini: 0.3 }],
      [2, { Gemini: 0.5 }],
    ]),
    nowMs: t0 + 17_000,
  });

  const beforeBounce = ledger.getConversationTurnLedger('lag@example.com', 'conv-lag');
  assert.equal(beforeBounce['2']?.G5h?.source, 'observed');
  assert.equal(beforeBounce['2']?.G5h?.dropPct, 1.8);
  assert.equal(beforeBounce['2']?.G5h?.coverage, 1);
  assert.equal(beforeBounce['2']?.['G周']?.source, 'observed');
  assert.equal(beforeBounce['2']?.['G周']?.dropPct, 0.4);

  // t+40s: 服务端退租回弹 0.3%，应自动冲销第 2 轮 G5h 预占虚高
  ledger.observe({
    accountName: 'lag@example.com',
    quotaPoolsMap: makePoolMap({
      g5hUsed: 11.5,
      gWkUsed: 20.4,
      g5hCost: 3.5,
      gWkCost: 25.5,
      reset5h,
      resetWk,
    }),
    hasOfficialData: true,
    activeCascadeId: 'conv-lag',
    activeTurnPoolCosts: new Map([
      [1, { Gemini: 0.3 }],
      [2, { Gemini: 0.5 }],
    ]),
    nowMs: t0 + 40_000,
  });

  const afterBounce = ledger.getConversationTurnLedger('lag@example.com', 'conv-lag');
  assert.equal(afterBounce['2']?.G5h?.dropPct, 1.5);
  assert.equal(afterBounce['2']?.['G周']?.dropPct, 0.4);
});

test('TurnUsageCardWidget prioritizes observed > calibrated > guarded estimate and skips external billing steps', () => {
  const quotas = {
    pools: [
      {
        poolKey: 'Gemini',
        family: 'Gemini',
        usedPct: 5.0,
        remainingPct: 95.0,
        resetTime: '2026-12-19T14:00:00.000Z',
        weeklyUsedPct: 89.0,
        weeklyRemainingPct: 11.0,
        weeklyResetTime: '2026-12-21T08:00:00.000Z',
        cycle5h: { costUsd: 1.67 },
        cycleWeekly: { costUsd: 50.0 },
      },
      {
        poolKey: 'Claude & GPT',
        family: 'Claude & GPT',
        usedPct: 0,
        remainingPct: 100,
        resetTime: '2026-12-19T14:00:00.000Z',
        weeklyUsedPct: 0,
        weeklyRemainingPct: 100,
        weeklyResetTime: '2026-12-21T08:00:00.000Z',
        cycle5h: { costUsd: 0 },
        cycleWeekly: { costUsd: 0 },
      },
    ],
    calibration: {
      Gemini: {
        rate5hPerUsd: 2.95,
        rateWeeklyPerUsd: 0.8,
        samples5h: 4,
        samplesWeekly: 4,
      },
    },
  };

  // 1) observed 优先
  const obsRes = computeTurnQuotaDeductions(
    { Gemini: { calls: 1, tokens: 50_000, costUsd: 0.88 } },
    quotas,
    Date.parse('2026-12-19T10:00:00.000Z'),
    { G5h: { dropPct: 2.6, source: 'observed' }, 'G周': { dropPct: 0.7, source: 'observed' } }
  );
  assert.equal(obsRes[0].source, 'observed');
  assert.equal(obsRes[0].text, 'G5h -2.6%');
  assert.equal(obsRes[1].source, 'observed');
  assert.equal(obsRes[1].text, 'G周 -0.7%');

  // 2) 无单轮 observed 时采用后端在线中位斜率 calibrated（0.80%/USD * 0.88 = 0.70%，而非虚高 1.57%）
  const calRes = computeTurnQuotaDeductions(
    { Gemini: { calls: 1, tokens: 50_000, costUsd: 0.88 } },
    quotas,
    Date.parse('2026-12-19T10:00:00.000Z'),
    null
  );
  assert.equal(calRes[0].source, 'calibrated');
  assert.equal(calRes[1].source, 'calibrated');
  assert.equal(calRes[1].text, 'G周 -0.7%');

  // 3) Claude 跨周期/无使用时，C周兜底预算 $18.0（不再与 C5h $4.5 相同）
  const claudeFallback = computeTurnQuotaDeductions(
    { Claude: { calls: 1, tokens: 40_000, costUsd: 0.9 } },
    quotas,
    Date.parse('2026-12-19T10:00:00.000Z'),
    null
  );
  const c5h = claudeFallback.find((x) => x.tag === 'C5h');
  const cWk = claudeFallback.find((x) => x.tag === 'C周');
  assert.ok(c5h && cWk);
  assert.equal(c5h.text, 'C5h -20.0%');
  assert.equal(cWk.text, 'C周 -5.0%');

  // 4) 外部计费通道步数不计入官方额度扣减
  const turns = buildTurnUsageSummaries({
    quotas,
    activeConversation: {
      cascadeId: 'conv-ext',
      recentSteps: [
        {
          rootTurnIndex: 1,
          turnIndex: 1,
          modelKey: 'gemini-4-neon',
          modelShort: 'Gemini Neon',
          billingChannel: 'gemini_api',
          inputTokens: 10_000,
          outputTokens: 1_000,
          costUsd: 0.5,
          createdAtMs: Date.parse('2026-12-19T10:00:00.000Z'),
        },
      ],
      turnQuotaLedger: {},
    },
  });
  assert.equal(turns.length, 1);
  assert.equal(turns[0].quotaDeductions.length, 0);
});

test('AGY 2.42.0 pricing catalog & model-pricing: Helium, versionless Carbon, Nano Banana 3 imageOutput, GPT-6.2/6.3, billingChannel', () => {
  rebuildActiveCatalog();

  const helium = resolveModelInfo('Gemini Helium (High)', '');
  assert.equal(helium.family, 'Gemini');
  assert.equal(helium.isEstimatedPrice, false);
  assert.equal(helium.pricing?.input, 1.5);
  assert.equal(helium.pricing?.output, 7.5);

  const carbonNoVer = resolveModelInfo('gemini-carbon-high', '');
  assert.equal(carbonNoVer.family, 'Gemini');
  assert.equal(carbonNoVer.isEstimatedPrice, false);
  assert.ok(carbonNoVer.pricing?.input > 0);

  const nanoBanana = resolveModelInfo('Gemini Nano Banana 3', '');
  assert.equal(nanoBanana.isEstimatedPrice, false);
  assert.ok(nanoBanana.pricing?.imageOutput > 0, 'Nano Banana 3 should expose imageOutput rate');
  const imgCost = computeStepCost(
    { inputTokens: 10_000, cacheReadTokens: 0, outputTokens: 1_000, isImageGenStep: true },
    nanoBanana.pricing
  );
  const textCost = computeStepCost(
    { inputTokens: 10_000, cacheReadTokens: 0, outputTokens: 1_000, isImageGenStep: false },
    nanoBanana.pricing
  );
  assert.ok(
    imgCost > textCost * 1.8,
    `Image output cost (${imgCost}) should significantly exceed text cost (${textCost})`
  );

  const gpt63 = resolveModelInfo('gpt-6.3-astra', '');
  assert.equal(gpt63.family, 'GPT');
  assert.equal(gpt63.isEstimatedPrice, false);
  assert.ok(gpt63.pricing?.input > 0);

  assert.equal(classifyModelBillingChannel({ rawModelKey: 'MODEL_PLACEHOLDER_M667' }), 'official');
  assert.equal(
    classifyModelBillingChannel({ rawModelKey: 'MODEL_ANTHROPIC_BYOK' }),
    'external_custom'
  );
  assert.equal(
    classifyModelBillingChannel({ displayLabel: 'Gemini 4 Neon · Gemini API (High)' }),
    'gemini_api'
  );
  assert.equal(
    classifyModelBillingChannel({ displayLabel: 'Gemini 4 Neon · Vertex AI' }),
    'vertex_ai'
  );
});

test('Context alignment handles multi-image low ratio prompts and bridge excludes nested http:// iframes', () => {
  // 多图高估导致 API 真实 prompt 低于本地预估 50% (ratio=0.18，且有 cacheReadTokens)，仍判为可信
  assert.equal(
    isReliableApiContextPrompt({
      promptTokens: 36_000,
      cacheReadTokens: 30_000,
      rawBreakdownTotal: 200_000,
      nonEvictableRawTotal: 20_000,
    }),
    true
  );
  assert.equal(
    isReliableApiContextPrompt({
      promptTokens: 200,
      cacheReadTokens: 0,
      rawBreakdownTotal: 100_000,
      nonEvictableRawTotal: 10_000,
    }),
    false
  );

  // 多图高估挤压动态通道泡沫，静态锚点通道按正常分词比定锚而不被压扁到 0.25x
  const aligned = alignContextChannelsToPrompt(
    {
      systemPrompt: 10_000,
      systemTools: 10_000,
      userInput: 100_000,
      assistant: 40_000,
      toolResults: 40_000,
    },
    50_000
  );
  const sum = Object.values(aligned).reduce((s, v) => s + Number(v || 0), 0);
  assert.equal(sum, 50_000, `Aligned channel sum should equal 50000, got ${sum}`);
  assert.ok(
    aligned.systemPrompt + aligned.systemTools >= 14_000,
    `Anchor channels should keep realistic static scale, got ${aligned.systemPrompt + aligned.systemTools}`
  );

  // window-bridge: 顶层 http://127.0.0.1 主窗口放行，嵌套 http:// 子帧拒绝
  assert.equal(
    isAntigravityMainPageTarget({
      type: 'page',
      url: 'http://127.0.0.1:54321/',
      webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/AAA',
    }),
    true
  );
  assert.equal(
    isAntigravityMainPageTarget({
      type: 'page',
      parentId: 'AAA',
      url: 'http://127.0.0.1:54321/c/11111111-2222-3333-4444-555555555555',
      webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/BBB',
    }),
    false
  );
});
