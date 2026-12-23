/**
 * @fileoverview 每轮官方配额实测账本与无先验在线差分斜率校准器 (turn-quota-ledger.mjs).
 *
 * 解决旧版仅靠 `usedPct * (turnCost / cycleCost)` 全局均值反推导致的四大失真：
 * 1. 外部消耗 / 跨设备 / 切换账号 / 常驻预占基线 $C_0$ 污染全局分母（常导致周限扣减虚高 2x 以上）；
 * 2. 5h 重置初期服务端租约预占尖峰被全部算到首轮头上，且随后续对话不断缩水漂移；
 * 3. 历史轮次跨周期后退回过时硬编码预算（旧版把 C周 误写成与 C5h 相同的 $4.5）；
 * 4. 服务端 5–25s 配额汇报延迟与退租回弹。
 *
 * 核心机制：
 * - 通过相邻官方配额快照的净增量差分 ($\Delta\text{usedPct} / \Delta\text{cycleCostUsd}$) 天然抵消常驻外部基线与预占常数，
 *   并用滑动窗口中位数在线学习各账号、各配额池（5h / 周限）的真实边际扣减率 (`ratePctPerUsd`)；
 * - 实时追踪单轮起止与费用增量，将干净的官方真实扣减 $\Delta$ 按成本权重归因并锁定至对应轮次；
 * - 对退租回弹自动冲销预占尖峰，对单轮完成后的短时汇报延迟执行有界补收。
 */

import { parseIsoMs } from '../trajectory-metrics.mjs';
import { TURN_QUOTA_LEDGER_FILE, loadJson, lsRuntimeEndpoint, saveJson } from './config.mjs';

const TQL_SCHEMA_VERSION = 1;
const TQL_MAX_RATE_SAMPLES = 20;
const TQL_MAX_CONVS = 80;
const TQL_MAX_TURNS_PER_CONV = 120;
const TQL_PERSIST_MIN_INTERVAL_MS = 6000;
const TQL_RESET_SHIFT_MS = 30 * 60 * 1000;
const TQL_SETTLE_GRACE_MS = 45 * 1000;
const TQL_BOUNCE_WINDOW_MS = 3 * 60 * 1000;
const TQL_MIN_SAMPLE_COST_USD = 0.08;
const TQL_MIN_SAMPLE_DELTA_PCT = 0.1;

const TQL_RATE_BOUNDS = Object.freeze({
  '5h': { min: 0.05, max: 45.0 },
  weekly: { min: 0.02, max: 25.0 },
});

const TQL_POOL_WINDOW_TAGS = Object.freeze({
  Gemini: { '5h': 'G5h', weekly: 'G周' },
  'Claude & GPT': { '5h': 'C5h', weekly: 'C周' },
  Argon: { weekly: 'A周' },
  Carbon: { '5h': 'Ca5h', weekly: 'Ca周' },
});

const TQL_POOL_WINDOW_METRICS = Object.freeze({
  Gemini: { '5h': 'gemini_5h', weekly: 'gemini_weekly' },
  'Claude & GPT': { '5h': 'claude_5h', weekly: 'claude_weekly' },
  Argon: { weekly: 'argon_weekly' },
  Carbon: { '5h': 'carbon_5h', weekly: 'carbon_weekly' },
});

const TQL_MAX_RESET_FINGERPRINTS = 64;
const TQL_PENDING_RESET_TTL_MS = 24 * 3600 * 1000;

function tqlFormatResetLabel(events, kind, isEn = false) {
  const uniqueTags = [];
  for (const ev of events || []) {
    if (ev?.tag && !uniqueTags.includes(ev.tag)) uniqueTags.push(ev.tag);
  }
  const tagText = uniqueTags.join(' · ') || (kind === 'weekly' ? 'G周' : 'G5h');
  if (isEn) {
    return kind === 'weekly' ? `${tagText} Weekly Quota Refreshed` : `${tagText} Quota Refreshed`;
  }
  return kind === 'weekly' ? `${tagText} 周限额度已回满` : `${tagText} 额度已重置`;
}

function tqlClamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function tqlRound(val, digits = 3) {
  const f = 10 ** digits;
  return Math.round(val * f) / f;
}

function tqlMedian(values) {
  if (!Array.isArray(values) || values.length === 0) return null;
  const sorted = values
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function tqlClampRate(rate, winKey) {
  const n = Number(rate);
  if (!Number.isFinite(n) || n <= 0) return null;
  const bounds = TQL_RATE_BOUNDS[winKey] || TQL_RATE_BOUNDS['5h'];
  if (n < bounds.min || n > bounds.max) return null;
  return tqlRound(n, 4);
}

function tqlNormalizeAccountKey(accountName) {
  const s = String(accountName || '').trim().toLowerCase();
  return s || 'default';
}

function tqlResolvePoolExactUsedPct(poolObj, winKey) {
  if (!poolObj || typeof poolObj !== 'object') return null;
  const usedField = winKey === 'weekly' ? 'weeklyUsedPct' : 'usedPct';
  const remField = winKey === 'weekly' ? 'weeklyRemainingPct' : 'remainingPct';
  const rawUsed = poolObj[usedField];
  if (rawUsed !== undefined && rawUsed !== null && Number.isFinite(Number(rawUsed))) {
    return tqlClamp(Number(rawUsed), 0, 100);
  }
  const rawRem = poolObj[remField];
  if (rawRem !== undefined && rawRem !== null && Number.isFinite(Number(rawRem))) {
    return tqlClamp(100 - Number(rawRem), 0, 100);
  }
  return null;
}

function tqlResolvePoolResetMs(poolObj, winKey) {
  const iso = winKey === 'weekly' ? poolObj?.weeklyResetTime : poolObj?.resetTime;
  return parseIsoMs(iso) || 0;
}

function tqlResolvePoolCycleCost(poolObj, winKey) {
  const cyc = winKey === 'weekly' ? poolObj?.cycleWeekly : poolObj?.cycle5h;
  const n = Number(cyc?.costUsd || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function tqlCreateEmptyWindowState() {
  return {
    lastResetMs: 0,
    lastUsedPct: null,
    lastCycleCost: 0,
    lastObservedAtMs: 0,
    pendingDeltaPct: 0,
    pendingDeltaCost: 0,
    pendingSinceMs: 0,
    rateSamples: [],
    ratePctPerUsd: null,
    lastAttribution: null, // { convId, turnIndex, tag, addedPct, atMs }
  };
}

function tqlSanitizeWindowState(raw, winKey) {
  const base = tqlCreateEmptyWindowState();
  if (!raw || typeof raw !== 'object') return base;
  const samples = Array.isArray(raw.rateSamples)
    ? raw.rateSamples
        .map((v) => tqlClampRate(v, winKey))
        .filter((v) => v !== null)
        .slice(-TQL_MAX_RATE_SAMPLES)
    : [];
  const med = tqlMedian(samples);
  return {
    ...base,
    lastResetMs: Math.max(0, Number(raw.lastResetMs) || 0),
    lastUsedPct:
      raw.lastUsedPct !== undefined && raw.lastUsedPct !== null && Number.isFinite(Number(raw.lastUsedPct))
        ? tqlClamp(Number(raw.lastUsedPct), 0, 100)
        : null,
    lastCycleCost: Math.max(0, Number(raw.lastCycleCost) || 0),
    lastObservedAtMs: Math.max(0, Number(raw.lastObservedAtMs) || 0),
    rateSamples: samples,
    ratePctPerUsd: med !== null ? tqlRound(med, 4) : tqlClampRate(raw.ratePctPerUsd, winKey),
  };
}

function tqlSanitizeConvRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const turns = {};
  if (raw.turns && typeof raw.turns === 'object') {
    const keys = Object.keys(raw.turns)
      .map((k) => Number(k))
      .filter((n) => Number.isInteger(n) && n > 0)
      .sort((a, b) => a - b)
      .slice(-TQL_MAX_TURNS_PER_CONV);
    for (const k of keys) {
      const tRaw = raw.turns[String(k)];
      if (!tRaw || typeof tRaw !== 'object') continue;
      const drops = {};
      if (tRaw.drops && typeof tRaw.drops === 'object') {
        for (const [tag, entry] of Object.entries(tRaw.drops)) {
          if (!entry || typeof entry !== 'object') continue;
          const dropPct = Math.max(0, Number(entry.dropPct) || 0);
          const attributedCostUsd = Math.max(0, Number(entry.attributedCostUsd) || 0);
          const totalCostUsd = Math.max(0, Number(entry.totalCostUsd) || 0);
          if (dropPct > 0 || attributedCostUsd > 0) {
            drops[tag] = {
              dropPct: tqlRound(dropPct, 3),
              attributedCostUsd: tqlRound(attributedCostUsd, 5),
              totalCostUsd: tqlRound(totalCostUsd, 5),
              updatedAtMs: Math.max(0, Number(entry.updatedAtMs) || 0),
            };
          }
        }
      }
      if (Object.keys(drops).length > 0) {
        turns[String(k)] = {
          drops,
          updatedAtMs: Math.max(0, Number(tRaw.updatedAtMs) || 0),
        };
      }
    }
  }
  return {
    updatedAtMs: Math.max(0, Number(raw.updatedAtMs) || 0),
    turns,
  };
}

/**
 * 创建每轮官方配额实测账本与在线斜率校准器实例（支持单元测试依赖注入）。
 *
 * @param {{
 *   loadState?: (() => object|null)|null,
 *   saveState?: ((payload: object) => void)|null,
 *   persistMinIntervalMs?: number
 * }} [options]
 */
export function createTurnQuotaLedger({
  loadState = null,
  saveState = null,
  persistMinIntervalMs = TQL_PERSIST_MIN_INTERVAL_MS,
} = {}) {
  let hydrated = typeof loadState !== 'function';
  let lastPersistMs = 0;
  let dirty = false;

  // key: `${accountKey}::${poolKey}::${winKey}` -> windowState
  const windowStates = new Map();
  // key: `${accountKey}::${cascadeId}` -> { updatedAtMs, turns: { [turnIdx]: { drops: { [tag]: ... } } } }
  const convRecords = new Map();
  // 跨重启持久化：已播报的周期重置指纹与尚未被前端播放确认的重置事件
  const firedResetFingerprints = new Set();
  const pendingResetEvents = new Map(); // accountKey -> { eventId, kind, events, metricKeys, detectedAtMs }
  // 纯内存态（不落盘）：支持右侧辅助栏设置页跨窗口触发主窗口全屏《羽翼余晖》试看
  let pendingPreviewEvent = null; // { eventId, kind, events, metricKeys, expiresAtMs }
  // 内存态（不落盘）：记录上一次观测时某会话每轮在各池子上的累计费用，用于求本拍净增量
  // key: `${accountKey}::${cascadeId}` -> { turnCosts: Map<number, Record<string, number>>, lastActiveTurn: number, lastActiveAtMs: number }
  const liveConvCursors = new Map();

  function rememberResetFingerprint(fp) {
    firedResetFingerprints.add(fp);
    if (firedResetFingerprints.size > TQL_MAX_RESET_FINGERPRINTS) {
      const oldest = firedResetFingerprints.values().next().value;
      if (oldest) firedResetFingerprints.delete(oldest);
    }
  }

  function ensureHydrated() {
    if (hydrated) return;
    hydrated = true;
    try {
      const raw = loadState();
      if (!raw || typeof raw !== 'object') return;
      if (raw.windows && typeof raw.windows === 'object') {
        for (const [k, v] of Object.entries(raw.windows)) {
          const parts = k.split('::');
          const winKey = parts[2] === 'weekly' ? 'weekly' : '5h';
          windowStates.set(k, tqlSanitizeWindowState(v, winKey));
        }
      }
      if (raw.conversations && typeof raw.conversations === 'object') {
        for (const [k, v] of Object.entries(raw.conversations)) {
          const clean = tqlSanitizeConvRecord(v);
          if (clean && Object.keys(clean.turns).length > 0) {
            convRecords.set(k, clean);
          }
        }
      }
      if (Array.isArray(raw.firedResetFingerprints)) {
        for (const fp of raw.firedResetFingerprints.slice(-TQL_MAX_RESET_FINGERPRINTS)) {
          if (typeof fp === 'string' && fp.trim()) firedResetFingerprints.add(fp.trim());
        }
      }
      if (raw.pendingResetEvents && typeof raw.pendingResetEvents === 'object') {
        const now = Date.now();
        for (const [acctKey, ev] of Object.entries(raw.pendingResetEvents)) {
          if (!ev || typeof ev !== 'object' || !ev.eventId || !Array.isArray(ev.events)) continue;
          const detectedAtMs = Number(ev.detectedAtMs) || 0;
          if (detectedAtMs > 0 && now - detectedAtMs > TQL_PENDING_RESET_TTL_MS) continue;
          pendingResetEvents.set(acctKey, {
            eventId: String(ev.eventId),
            kind: ev.kind === 'weekly' ? 'weekly' : '5h',
            events: ev.events.filter((x) => x && typeof x === 'object' && x.tag),
            metricKeys: Array.isArray(ev.metricKeys)
              ? ev.metricKeys.filter((x) => typeof x === 'string' && x)
              : [],
            detectedAtMs: detectedAtMs || now,
          });
        }
      }
    } catch {
      // 忽略损坏的历史账本文件，重新学习即可
    }
  }

  function pruneOldConvs() {
    if (convRecords.size <= TQL_MAX_CONVS) return;
    const sorted = Array.from(convRecords.entries()).sort(
      (a, b) => (a[1]?.updatedAtMs || 0) - (b[1]?.updatedAtMs || 0)
    );
    const excess = convRecords.size - TQL_MAX_CONVS;
    for (let i = 0; i < excess; i += 1) {
      convRecords.delete(sorted[i][0]);
    }
  }

  function serializeState(nowMs) {
    const windows = {};
    for (const [k, st] of windowStates.entries()) {
      windows[k] = {
        lastResetMs: st.lastResetMs,
        lastUsedPct: st.lastUsedPct,
        lastCycleCost: tqlRound(st.lastCycleCost, 4),
        lastObservedAtMs: st.lastObservedAtMs,
        rateSamples: st.rateSamples.slice(-TQL_MAX_RATE_SAMPLES),
        ratePctPerUsd: st.ratePctPerUsd,
      };
    }
    pruneOldConvs();
    const conversations = {};
    for (const [k, rec] of convRecords.entries()) {
      if (rec && rec.turns && Object.keys(rec.turns).length > 0) {
        conversations[k] = rec;
      }
    }
    const pendingResetsObj = {};
    for (const [acctKey, ev] of pendingResetEvents.entries()) {
      if (!ev || !ev.eventId || !Array.isArray(ev.events) || ev.events.length === 0) continue;
      if (ev.detectedAtMs > 0 && nowMs - ev.detectedAtMs > TQL_PENDING_RESET_TTL_MS) continue;
      pendingResetsObj[acctKey] = ev;
    }
    return {
      schemaVersion: TQL_SCHEMA_VERSION,
      updatedAtMs: nowMs,
      windows,
      conversations,
      firedResetFingerprints: Array.from(firedResetFingerprints).slice(-TQL_MAX_RESET_FINGERPRINTS),
      pendingResetEvents: pendingResetsObj,
    };
  }

  function maybePersist(nowMs, force = false) {
    if (typeof saveState !== 'function' || !dirty) return;
    if (!force && nowMs - lastPersistMs < persistMinIntervalMs) return;
    dirty = false;
    lastPersistMs = nowMs;
    try {
      saveState(serializeState(nowMs));
    } catch {
      // 账本落盘失败不阻断主遥测响应
    }
  }

  function getOrCreateWindowState(accountKey, poolKey, winKey) {
    const key = `${accountKey}::${poolKey}::${winKey}`;
    let st = windowStates.get(key);
    if (!st) {
      st = tqlCreateEmptyWindowState();
      windowStates.set(key, st);
    }
    return st;
  }

  function getOrCreateConvRecord(accountKey, cascadeId, nowMs) {
    const key = `${accountKey}::${cascadeId}`;
    let rec = convRecords.get(key);
    if (!rec) {
      rec = { updatedAtMs: nowMs, turns: {} };
      convRecords.set(key, rec);
    }
    return rec;
  }

  function addTurnObservedDrop(accountKey, cascadeId, turnIndex, tag, addPct, addCost, totalTurnCost, nowMs) {
    if (!cascadeId || !(turnIndex > 0) || !tag) return;
    const rec = getOrCreateConvRecord(accountKey, cascadeId, nowMs);
    const tKey = String(turnIndex);
    if (!rec.turns[tKey]) {
      rec.turns[tKey] = { drops: {}, updatedAtMs: nowMs };
    }
    const cur = rec.turns[tKey].drops[tag] || {
      dropPct: 0,
      attributedCostUsd: 0,
      totalCostUsd: 0,
      updatedAtMs: nowMs,
    };
    cur.dropPct = tqlRound(Math.max(0, cur.dropPct + addPct), 3);
    cur.attributedCostUsd = tqlRound(Math.max(0, cur.attributedCostUsd + addCost), 5);
    cur.totalCostUsd = tqlRound(Math.max(cur.totalCostUsd, totalTurnCost), 5);
    cur.updatedAtMs = nowMs;
    rec.turns[tKey].drops[tag] = cur;
    rec.turns[tKey].updatedAtMs = nowMs;
    rec.updatedAtMs = nowMs;

    // 限制单会话轮次上限
    const tKeys = Object.keys(rec.turns);
    if (tKeys.length > TQL_MAX_TURNS_PER_CONV) {
      const oldest = tKeys
        .map((n) => Number(n))
        .sort((a, b) => a - b)
        .slice(0, tKeys.length - TQL_MAX_TURNS_PER_CONV);
      for (const oldIdx of oldest) delete rec.turns[String(oldIdx)];
    }
    dirty = true;
  }

  function revertTurnObservedDrop(accountKey, attr, refundPct, nowMs) {
    if (!attr || !attr.convId || !(attr.turnIndex > 0) || !attr.tag) return;
    const key = `${accountKey}::${attr.convId}`;
    const rec = convRecords.get(key);
    const entry = rec?.turns?.[String(attr.turnIndex)]?.drops?.[attr.tag];
    if (!entry) return;
    const deduct = Math.min(entry.dropPct, Math.min(attr.addedPct, refundPct));
    if (deduct <= 0) return;
    entry.dropPct = tqlRound(Math.max(0, entry.dropPct - deduct), 3);
    entry.updatedAtMs = nowMs;
    rec.updatedAtMs = nowMs;
    dirty = true;
  }

  /**
   * 观测一次完整的官方配额快照与当前活跃会话轮次费用变化，更新在线差分斜率与单轮实测账本。
   *
   * @param {{
   *   accountName?: string,
   *   quotaPoolsMap?: Map<string, object>|null,
   *   hasOfficialData?: boolean,
   *   isQuotaStale?: boolean,
   *   activeCascadeId?: string,
   *   activeTurnPoolCosts?: Map<number, Record<string, number>>|null,
   *   activeConvRunning?: boolean,
   *   nowMs?: number
   * }} params
   */
  function observe({
    accountName = '',
    quotaPoolsMap = null,
    hasOfficialData = false,
    isQuotaStale = false,
    activeCascadeId = '',
    activeTurnPoolCosts = null,
    activeConvRunning = false,
    nowMs = Date.now(),
  } = {}) {
    ensureHydrated();
    const accountKey = tqlNormalizeAccountKey(accountName);

    // 1. 计算当前活跃会话每轮在各池上的本拍新增费用
    const turnDeltasByPool = new Map(); // poolKey -> Array<{ turnIndex, deltaCost, totalCost }>
    let latestActiveTurnByPool = new Map(); // poolKey -> { turnIndex, totalCost, lastActiveAtMs }

    if (activeCascadeId && activeTurnPoolCosts instanceof Map) {
      const cursorKey = `${accountKey}::${activeCascadeId}`;
      let cursor = liveConvCursors.get(cursorKey);
      if (!cursor) {
        // 首次看见该会话：初始化游标而不把历史总费当成这一拍的新增费用
        const snapMap = new Map();
        for (const [tIdx, poolsObj] of activeTurnPoolCosts.entries()) {
          snapMap.set(tIdx, { ...poolsObj });
        }
        cursor = {
          turnCosts: snapMap,
          lastActiveByPool: new Map(),
          wasRunning: Boolean(activeConvRunning),
        };
        liveConvCursors.set(cursorKey, cursor);
      } else {
        for (const [tIdx, poolsObj] of activeTurnPoolCosts.entries()) {
          const prevPools = cursor.turnCosts.get(tIdx) || {};
          for (const [poolKey, curCostRaw] of Object.entries(poolsObj || {})) {
            const curCost = Math.max(0, Number(curCostRaw) || 0);
            const prevCost = Math.max(0, Number(prevPools[poolKey]) || 0);
            const diff = curCost - prevCost;
            if (diff > 0.0005) {
              if (!turnDeltasByPool.has(poolKey)) turnDeltasByPool.set(poolKey, []);
              turnDeltasByPool.get(poolKey).push({
                turnIndex: tIdx,
                deltaCost: diff,
                totalCost: curCost,
              });
              const prevActive = cursor.lastActiveByPool.get(poolKey);
              const nextObservedCost =
                prevActive && prevActive.turnIndex === tIdx
                  ? (prevActive.observedCost || 0) + diff
                  : diff;
              cursor.lastActiveByPool.set(poolKey, {
                turnIndex: tIdx,
                totalCost: curCost,
                observedCost: nextObservedCost,
                lastActiveAtMs: nowMs,
              });
            }
          }
          cursor.turnCosts.set(tIdx, { ...poolsObj });
        }
        cursor.wasRunning = Boolean(activeConvRunning);
        latestActiveTurnByPool = cursor.lastActiveByPool;
      }
    }

    // 2. 仅当拿到真实且非过期官方配额数据时执行斜率学习、单轮差分归因与跨重启重置检测
    const detectedResetsThisTick = [];
    if (hasOfficialData && !isQuotaStale && quotaPoolsMap instanceof Map && quotaPoolsMap.size > 0) {
      for (const [poolKey, poolObj] of quotaPoolsMap.entries()) {
        const tagMap = TQL_POOL_WINDOW_TAGS[poolKey];
        if (!tagMap) continue;

        for (const winKey of ['5h', 'weekly']) {
          const tag = tagMap[winKey];
          if (!tag) continue;
          const usedPct = tqlResolvePoolExactUsedPct(poolObj, winKey);
          if (usedPct === null) continue;
          const resetMs = tqlResolvePoolResetMs(poolObj, winKey);
          const cycleCost = tqlResolvePoolCycleCost(poolObj, winKey);
          const st = getOrCreateWindowState(accountKey, poolKey, winKey);

          // 检测周期重置（覆盖在线重置 + 彻底退出重启后的离线期间重置）
          const resetAdvanced =
            st.lastResetMs > 0 && resetMs > 0 && resetMs - st.lastResetMs > TQL_RESET_SHIFT_MS;
          const resetShifted =
            st.lastResetMs > 0 && resetMs > 0 && Math.abs(resetMs - st.lastResetMs) > TQL_RESET_SHIFT_MS;
          const hardRollover =
            st.lastUsedPct !== null &&
            usedPct + 1.5 < st.lastUsedPct &&
            (cycleCost + 0.05 < st.lastCycleCost || usedPct < 1.0);

          if (st.lastUsedPct !== null) {
            // 判据 1：官方 resetTime 向后推进超过 30min，且上周期有过消费、新周期明显回落（兼容重置后立即发消息消耗 5-15%）
            const restoredAfterShift =
              resetAdvanced &&
              st.lastUsedPct >= 0.5 &&
              (usedPct <= 15 || st.lastUsedPct - usedPct >= 8);
            // 判据 2：已跨过上周期记录的重置时刻，且上周期有过消费、新周期回到低位/满血（兼容新周期 resetTime 暂空）
            const crossedDueReset =
              st.lastResetMs > 0 &&
              nowMs >= st.lastResetMs - 60_000 &&
              st.lastUsedPct >= 0.5 &&
              usedPct <= 10;
            // 判据 3：显著满血跳变兜底（兼容无 resetTime 字段的池子，同时拦截小幅退租回弹）
            const fullRefillJump = st.lastUsedPct >= 10 && usedPct <= 1.0;
            if (restoredAfterShift || crossedDueReset || fullRefillJump) {
              const cycleBucket =
                resetMs > 0
                  ? String(Math.round(resetMs / (10 * 60 * 1000)))
                  : String(Math.floor(nowMs / (30 * 60 * 1000)));
              const fp = `${accountKey}::${poolKey}::${winKey}::${cycleBucket}`;
              if (!firedResetFingerprints.has(fp)) {
                rememberResetFingerprint(fp);
                detectedResetsThisTick.push({
                  poolKey,
                  windowKey: winKey,
                  tag,
                  metricKey: TQL_POOL_WINDOW_METRICS[poolKey]?.[winKey] || '',
                  resetMs,
                  prevRemPct: tqlRound(100 - st.lastUsedPct, 1),
                  nextRemPct: tqlRound(100 - usedPct, 1),
                });
              }
            }
          }

          if (st.lastUsedPct === null || resetShifted || hardRollover) {
            st.lastResetMs = resetMs;
            st.lastUsedPct = usedPct;
            st.lastCycleCost = cycleCost;
            st.lastObservedAtMs = nowMs;
            st.pendingDeltaPct = 0;
            st.pendingDeltaCost = 0;
            st.pendingSinceMs = 0;
            st.lastAttribution = null;
            dirty = true;
            continue;
          }

          const deltaPct = usedPct - st.lastUsedPct;
          const deltaCost = Math.max(0, cycleCost - st.lastCycleCost);
          const poolTurnDeltas = turnDeltasByPool.get(poolKey) || [];
          const activeTurnDeltaSum = poolTurnDeltas.reduce((s, d) => s + d.deltaCost, 0);
          const effectiveDeltaCost = Math.max(deltaCost, activeTurnDeltaSum);

          // A. 退租回弹处理（官方剩余回升 / usedPct 下降）
          if (deltaPct < -0.05) {
            const refundPct = Math.abs(deltaPct);
            // 冲销 pending 桶中的虚拟增量，并冲销近期归因的预占尖峰
            if (st.pendingDeltaPct > 0) {
              st.pendingDeltaPct = Math.max(0, st.pendingDeltaPct - refundPct);
            }
            if (st.lastAttribution && nowMs - st.lastAttribution.atMs <= TQL_BOUNCE_WINDOW_MS) {
              revertTurnObservedDrop(accountKey, st.lastAttribution, refundPct, nowMs);
            }
            st.lastUsedPct = usedPct;
            if (cycleCost > st.lastCycleCost) st.lastCycleCost = cycleCost;
            if (resetMs > 0) st.lastResetMs = resetMs;
            st.lastObservedAtMs = nowMs;
            dirty = true;
            continue;
          }

          // B. 纯外部/预占跳变过滤，以及刚完成轮次在 45s 内的服务端汇报延迟补收
          if (deltaPct > 0.001 && effectiveDeltaCost < 0.015) {
            const recentActive = latestActiveTurnByPool.get(poolKey);
            const expectedRate = st.ratePctPerUsd;
            const refCost = Math.max(0.25, recentActive?.observedCost || recentActive?.totalCost || 0);
            const maxPlausibleLagPct = expectedRate
              ? Math.max(0.5, expectedRate * refCost * 1.8)
              : 2.5;
            if (
              activeCascadeId &&
              recentActive &&
              nowMs - recentActive.lastActiveAtMs <= TQL_SETTLE_GRACE_MS &&
              deltaPct <= maxPlausibleLagPct
            ) {
              const existingEntry =
                convRecords.get(`${accountKey}::${activeCascadeId}`)?.turns?.[
                  String(recentActive.turnIndex)
                ]?.drops?.[tag];
              const unsettledCost = Math.max(
                0,
                (recentActive.observedCost || 0) - Number(existingEntry?.attributedCostUsd || 0)
              );
              addTurnObservedDrop(
                accountKey,
                activeCascadeId,
                recentActive.turnIndex,
                tag,
                deltaPct,
                unsettledCost,
                recentActive.totalCost,
                nowMs
              );
              st.lastAttribution = {
                convId: activeCascadeId,
                turnIndex: recentActive.turnIndex,
                tag,
                addedPct: deltaPct,
                atMs: nowMs,
              };
              // 若 pending 桶里刚积攒了这轮的成本但此前尚未收到官方跳变，合并成一个真实斜率样本
              if (st.pendingDeltaCost > 0 && nowMs - st.pendingSinceMs <= TQL_SETTLE_GRACE_MS) {
                st.pendingDeltaPct += deltaPct;
                if (
                  st.pendingDeltaCost >= TQL_MIN_SAMPLE_COST_USD &&
                  st.pendingDeltaPct >= TQL_MIN_SAMPLE_DELTA_PCT
                ) {
                  const combinedPct = st.pendingDeltaPct;
                  const candidateRate = tqlClampRate(combinedPct / st.pendingDeltaCost, winKey);
                  const curMed = st.ratePctPerUsd;
                  const isSpike =
                    curMed !== null &&
                    candidateRate !== null &&
                    candidateRate > curMed * 3.0 &&
                    combinedPct >= 1.2;
                  if (candidateRate !== null && !isSpike) {
                    st.rateSamples.push(candidateRate);
                    if (st.rateSamples.length > TQL_MAX_RATE_SAMPLES) {
                      st.rateSamples = st.rateSamples.slice(-TQL_MAX_RATE_SAMPLES);
                    }
                    const nextMed = tqlMedian(st.rateSamples);
                    if (nextMed !== null) st.ratePctPerUsd = tqlRound(nextMed, 4);
                  }
                  st.pendingDeltaPct = 0;
                  st.pendingDeltaCost = 0;
                  st.pendingSinceMs = 0;
                }
              }
            }
            st.lastUsedPct = usedPct;
            if (resetMs > 0) st.lastResetMs = resetMs;
            st.lastObservedAtMs = nowMs;
            dirty = true;
            continue;
          }

          // C. 常规正向消耗：累积量化差分桶并学习在线中位斜率
          if (effectiveDeltaCost > 0.001 || deltaPct > 0.001) {
            const curMed = st.ratePctPerUsd;
            const instantRate = effectiveDeltaCost > 0.01 ? deltaPct / effectiveDeltaCost : null;
            const isReservationSpike = Boolean(
              curMed !== null &&
                instantRate !== null &&
                instantRate > curMed * 3.0 &&
                deltaPct >= 1.2
            );

            if (!isReservationSpike) {
              if (st.pendingSinceMs === 0 || nowMs - st.pendingSinceMs > 10 * 60 * 1000) {
                st.pendingDeltaPct = 0;
                st.pendingDeltaCost = 0;
                st.pendingSinceMs = nowMs;
              }
              st.pendingDeltaPct += Math.max(0, deltaPct);
              st.pendingDeltaCost += effectiveDeltaCost;

              if (
                st.pendingDeltaCost >= TQL_MIN_SAMPLE_COST_USD &&
                st.pendingDeltaPct >= TQL_MIN_SAMPLE_DELTA_PCT
              ) {
                const candidateRate = tqlClampRate(st.pendingDeltaPct / st.pendingDeltaCost, winKey);
                if (candidateRate !== null) {
                  st.rateSamples.push(candidateRate);
                  if (st.rateSamples.length > TQL_MAX_RATE_SAMPLES) {
                    st.rateSamples = st.rateSamples.slice(-TQL_MAX_RATE_SAMPLES);
                  }
                  const nextMed = tqlMedian(st.rateSamples);
                  if (nextMed !== null) {
                    st.ratePctPerUsd = tqlRound(nextMed, 4);
                  }
                }
                st.pendingDeltaPct = 0;
                st.pendingDeltaCost = 0;
                st.pendingSinceMs = 0;
              }

              // 将干净的官方正向增量按成本份额归因到当前活跃轮次
              if (activeCascadeId && deltaPct > 0 && poolTurnDeltas.length > 0) {
                const denomCost = Math.max(effectiveDeltaCost, activeTurnDeltaSum);
                for (const td of poolTurnDeltas) {
                  const share = Math.min(1, td.deltaCost / Math.max(1e-6, denomCost));
                  const attributed = deltaPct * share;
                  if (attributed > 0.001) {
                    const existingEntry =
                      convRecords.get(`${accountKey}::${activeCascadeId}`)?.turns?.[
                        String(td.turnIndex)
                      ]?.drops?.[tag];
                    const activeInfo = latestActiveTurnByPool.get(poolKey);
                    const unsettled =
                      activeInfo && activeInfo.turnIndex === td.turnIndex
                        ? Math.max(
                            td.deltaCost,
                            (activeInfo.observedCost || 0) - Number(existingEntry?.attributedCostUsd || 0)
                          )
                        : td.deltaCost;
                    addTurnObservedDrop(
                      accountKey,
                      activeCascadeId,
                      td.turnIndex,
                      tag,
                      attributed,
                      unsettled,
                      td.totalCost,
                      nowMs
                    );
                    st.lastAttribution = {
                      convId: activeCascadeId,
                      turnIndex: td.turnIndex,
                      tag,
                      addedPct: attributed,
                      atMs: nowMs,
                    };
                  }
                }
              }
            }

            st.lastUsedPct = usedPct;
            st.lastCycleCost = Math.max(st.lastCycleCost, cycleCost);
            if (resetMs > 0) st.lastResetMs = resetMs;
            st.lastObservedAtMs = nowMs;
            dirty = true;
          }
        }
      }
    }

    if (detectedResetsThisTick.length > 0) {
      const existing = pendingResetEvents.get(accountKey);
      const mergedEvents =
        existing &&
        Array.isArray(existing.events) &&
        nowMs - (existing.detectedAtMs || 0) <= TQL_PENDING_RESET_TTL_MS
          ? [...existing.events]
          : [];
      for (const ev of detectedResetsThisTick) {
        if (
          !mergedEvents.some(
            (m) => m.poolKey === ev.poolKey && m.windowKey === ev.windowKey && m.tag === ev.tag
          )
        ) {
          mergedEvents.push(ev);
        }
      }
      const kind = mergedEvents.some((ev) => ev.windowKey === 'weekly') ? 'weekly' : '5h';
      const metricKeys = Array.from(
        new Set(mergedEvents.map((ev) => ev.metricKey).filter(Boolean))
      );
      pendingResetEvents.set(accountKey, {
        eventId: `${accountKey}:${kind}:${nowMs}:${mergedEvents.map((e) => e.tag).join('+')}`,
        kind,
        events: mergedEvents,
        metricKeys,
        detectedAtMs: nowMs,
      });
      dirty = true;
      maybePersist(nowMs, true);
      return;
    }

    maybePersist(nowMs);
  }

  /**
   * 导出当前账号各配额池的在线实测费率校准表（供前端 `TurnUsageCardWidget` 精准估算历史轮次与冷启动轮次）。
   */
  function getPoolCalibration(accountName = '') {
    ensureHydrated();
    const accountKey = tqlNormalizeAccountKey(accountName);
    const out = {};
    for (const poolKey of Object.keys(TQL_POOL_WINDOW_TAGS)) {
      const st5h = windowStates.get(`${accountKey}::${poolKey}::5h`);
      const stWk = windowStates.get(`${accountKey}::${poolKey}::weekly`);
      const r5h = st5h?.ratePctPerUsd ?? null;
      const rWk = stWk?.ratePctPerUsd ?? null;
      if (r5h !== null || rWk !== null) {
        out[poolKey] = {
          rate5hPerUsd: r5h,
          rateWeeklyPerUsd: rWk,
          samples5h: st5h?.rateSamples?.length || 0,
          samplesWeekly: stWk?.rateSamples?.length || 0,
        };
      }
    }
    return out;
  }

  /**
   * 导出指定会话已锁定的每轮官方实测扣减表。
   * 仅当某轮某标签的观测成本覆盖率足够（或累计实测值稳定）时作为 `'observed'` 黄金真值返回。
   */
  function getConversationTurnLedger(accountName = '', cascadeId = '') {
    ensureHydrated();
    if (!cascadeId) return {};
    const accountKey = tqlNormalizeAccountKey(accountName);
    const rec = convRecords.get(`${accountKey}::${cascadeId}`);
    if (!rec || !rec.turns) return {};
    const out = {};
    for (const [tKey, tRec] of Object.entries(rec.turns)) {
      const cleanDrops = {};
      for (const [tag, entry] of Object.entries(tRec?.drops || {})) {
        const dropPct = Number(entry?.dropPct || 0);
        const attrCost = Number(entry?.attributedCostUsd || 0);
        const totCost = Number(entry?.totalCostUsd || 0);
        const coverage = totCost > 0.005 ? attrCost / totCost : 1;
        // 只有覆盖了该轮 >= 55% 费用（或费用极小且实测 > 0）才视为完整单轮实测真值，防止中途启动插件只录到半截步数
        if (dropPct > 0 && coverage >= 0.55) {
          cleanDrops[tag] = {
            dropPct: tqlRound(dropPct, 2),
            source: 'observed',
            coverage: tqlRound(Math.min(1, coverage), 2),
          };
        }
      }
      if (Object.keys(cleanDrops).length > 0) {
        out[tKey] = cleanDrops;
      }
    }
    return out;
  }

  /**
   * 写入一条 15 秒内存态预览事件，让辅助栏 iframe 点试看也能联动主窗口全屏绽放《羽翼余晖》。
   */
  function queuePreviewResetEvent(kind = '5h', nowMs = Date.now()) {
    const isWeekly = kind === 'weekly';
    const tag = isWeekly ? 'G周' : 'G5h';
    const metricKey = isWeekly ? 'gemini_weekly' : 'gemini_5h';
    pendingPreviewEvent = {
      eventId: `preview:${isWeekly ? 'weekly' : '5h'}:${nowMs}`,
      kind: isWeekly ? 'weekly' : '5h',
      events: [{ poolKey: 'Gemini', windowKey: isWeekly ? 'weekly' : '5h', tag, metricKey }],
      metricKeys: [metricKey],
      detectedAtMs: nowMs,
      expiresAtMs: nowMs + 15_000,
      isPreview: true,
    };
    return pendingPreviewEvent.eventId;
  }

  /**
   * 获取指定账号尚未被前端播放确认的跨重启/实时重置事件（含 5h 与周限），以及跨窗口试看事件。
   */
  function getPendingResetEvent(accountName = '', isEn = false, nowMs = Date.now()) {
    ensureHydrated();
    if (pendingPreviewEvent) {
      if (nowMs <= pendingPreviewEvent.expiresAtMs) {
        return {
          eventId: pendingPreviewEvent.eventId,
          accountName: tqlNormalizeAccountKey(accountName),
          kind: pendingPreviewEvent.kind,
          events: pendingPreviewEvent.events,
          metricKeys: pendingPreviewEvent.metricKeys,
          labelText: tqlFormatResetLabel(pendingPreviewEvent.events, pendingPreviewEvent.kind, isEn),
          detectedAtMs: pendingPreviewEvent.detectedAtMs,
          isPreview: true,
        };
      }
      pendingPreviewEvent = null;
    }
    const accountKey = tqlNormalizeAccountKey(accountName);
    const ev = pendingResetEvents.get(accountKey);
    if (!ev || !ev.eventId || !Array.isArray(ev.events) || ev.events.length === 0) return null;
    if (ev.detectedAtMs > 0 && nowMs - ev.detectedAtMs > TQL_PENDING_RESET_TTL_MS) {
      pendingResetEvents.delete(accountKey);
      dirty = true;
      return null;
    }
    return {
      eventId: ev.eventId,
      accountName: accountKey,
      kind: ev.kind === 'weekly' ? 'weekly' : '5h',
      events: ev.events,
      metricKeys: ev.metricKeys,
      labelText: tqlFormatResetLabel(ev.events, ev.kind, isEn),
      detectedAtMs: ev.detectedAtMs,
    };
  }

  /**
   * 确认前端已向用户播放过该重置事件，立即持久化防再次重启时重复播放。
   */
  function ackResetEvent(accountName = '', eventId = '', nowMs = Date.now()) {
    ensureHydrated();
    const cleanId = String(eventId || '').trim();
    if (pendingPreviewEvent && (!cleanId || pendingPreviewEvent.eventId === cleanId)) {
      pendingPreviewEvent = null;
      return true;
    }
    const accountKey = tqlNormalizeAccountKey(accountName);
    let removed = false;
    const cur = pendingResetEvents.get(accountKey);
    if (cur && (!cleanId || cur.eventId === cleanId)) {
      pendingResetEvents.delete(accountKey);
      removed = true;
    } else if (cleanId) {
      for (const [k, v] of pendingResetEvents.entries()) {
        if (v?.eventId === cleanId) {
          pendingResetEvents.delete(k);
          removed = true;
        }
      }
    }
    if (removed) {
      dirty = true;
      maybePersist(nowMs, true);
    }
    return removed;
  }

  function flush(nowMs = Date.now()) {
    maybePersist(nowMs, true);
  }

  return {
    observe,
    getPoolCalibration,
    getConversationTurnLedger,
    queuePreviewResetEvent,
    getPendingResetEvent,
    ackResetEvent,
    flush,
  };
}

let defaultTurnQuotaLedger = null;

/**
 * 获取进程级默认的每轮官方配额实测账本实例（单测沙箱下自动禁用磁盘 I/O）。
 */
export function getDefaultTurnQuotaLedger() {
  if (!defaultTurnQuotaLedger) {
    const isTestEnv = lsRuntimeEndpoint?.addr === 'test.invalid';
    defaultTurnQuotaLedger = createTurnQuotaLedger({
      loadState: isTestEnv ? null : () => loadJson(TURN_QUOTA_LEDGER_FILE, null),
      saveState: isTestEnv ? null : (payload) => saveJson(TURN_QUOTA_LEDGER_FILE, payload),
    });
  }
  return defaultTurnQuotaLedger;
}
