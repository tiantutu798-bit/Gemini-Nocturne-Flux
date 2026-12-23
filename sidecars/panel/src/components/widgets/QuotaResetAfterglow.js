/**
 * @fileoverview 额度重置仪式感模块：5 小时 & 周限重置精准检测 + 顶栏胶囊《羽翼余晖》特效 (QuotaResetAfterglow.js).
 *
 * 视觉基因源自 Nocturne Flux 极夜琉纱与羽翼余晖：
 * - 5 小时重置：清透冰青 → 钴蓝 → 冷白星芒双翼展翼余晖（3.0s）；
 * - 周限重置：晨曦冷金 → 鸢尾琉璃紫 → 极夜冰蓝双翼展翼与二次舒翼余震（3.8s）；
 * - 零误报保护：冷启动与账号切换仅建立基线；退租回弹/小波动绝不误触发；同一重置周期指纹去重。
 */

import { h, patchAttr, patchClasses, patchText } from '../../core/domPatch.js';

const RESET_SHIFT_THRESHOLD_MS = 30 * 60 * 1000;
const DURATION_5H_MS = 3500;
const DURATION_WEEKLY_MS = 4500;

const POOL_META_TABLE = Object.freeze([
  {
    match: /\bargon\b/i,
    poolKey: 'Argon',
    weeklyTag: 'A周',
    weeklyMetric: 'argon_weekly',
  },
  {
    match: /\bcarbon\b/i,
    poolKey: 'Carbon',
    fiveHTag: 'Ca5h',
    fiveHMetric: 'carbon_5h',
    weeklyTag: 'Ca周',
    weeklyMetric: 'carbon_weekly',
  },
  {
    match: /\b(?:claude|gpt)\b/i,
    poolKey: 'Claude & GPT',
    fiveHTag: 'C5h',
    fiveHMetric: 'claude_5h',
    weeklyTag: 'C周',
    weeklyMetric: 'claude_weekly',
  },
  {
    match: /\bgemini\b/i,
    poolKey: 'Gemini',
    fiveHTag: 'G5h',
    fiveHMetric: 'gemini_5h',
    weeklyTag: 'G周',
    weeklyMetric: 'gemini_weekly',
  },
]);

function resolvePoolMeta(pool) {
  const idStr = `${pool?.poolKey || ''} ${pool?.family || ''} ${pool?.poolLabel || ''} ${pool?.poolName || ''} ${pool?.id || ''} ${pool?.label || ''}`;
  for (const row of POOL_META_TABLE) {
    if (row.match.test(idStr)) return row;
  }
  return null;
}

function parseResetMs(iso) {
  if (!iso) return 0;
  const ms = Date.parse(String(iso));
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

function resolveRemainingPct(pool, winKey) {
  const remField = winKey === 'weekly' ? 'weeklyRemainingPct' : 'remainingPct';
  const usedField = winKey === 'weekly' ? 'weeklyUsedPct' : 'usedPct';
  const rawRem = pool?.[remField];
  if (rawRem !== undefined && rawRem !== null && Number.isFinite(Number(rawRem))) {
    return Math.max(0, Math.min(100, Number(rawRem)));
  }
  const rawUsed = pool?.[usedField];
  if (rawUsed !== undefined && rawUsed !== null && Number.isFinite(Number(rawUsed))) {
    return Math.max(0, Math.min(100, 100 - Number(rawUsed)));
  }
  return null;
}

function resolveAccountKey(telemetry) {
  const email = String(
    telemetry?.account?.email ||
      telemetry?.account?.accountName ||
      telemetry?.account?.name ||
      telemetry?.activeAccount?.email ||
      ''
  )
    .trim()
    .toLowerCase();
  return email || 'default';
}

function formatResetAnnouncement(events, kind, isEn = false) {
  const uniqueTags = [];
  for (const ev of events) {
    if (ev?.tag && !uniqueTags.includes(ev.tag)) {
      uniqueTags.push(ev.tag);
    }
  }
  const tagText = uniqueTags.join(' · ') || (kind === 'weekly' ? 'G周' : 'G5h');
  if (isEn) {
    return kind === 'weekly' ? `${tagText} Weekly Quota Refreshed` : `${tagText} Quota Refreshed`;
  }
  return kind === 'weekly' ? `${tagText} 周限额度已回满` : `${tagText} 额度已重置`;
}

/**
 * 构建用于手动试看《羽翼余晖》特效的载荷。
 *
 * @param {'5h'|'weekly'} [kind='5h']
 * @param {boolean} [isEn=false]
 */
export function buildPreviewAfterglowPayload(kind = '5h', isEn = false) {
  const isWeekly = kind === 'weekly';
  const tag = isWeekly ? 'G周' : 'G5h';
  const metricKey = isWeekly ? 'gemini_weekly' : 'gemini_5h';
  return {
    kind: isWeekly ? 'weekly' : '5h',
    events: [
      {
        poolKey: 'Gemini',
        windowKey: isWeekly ? 'weekly' : '5h',
        tag,
        metricKey,
        resetMs: 0,
        prevRemPct: 12,
        nextRemPct: 100,
      },
    ],
    metricKeys: [metricKey],
    labelText: isEn
      ? isWeekly
        ? 'G-Wk Weekly Quota Refreshed'
        : 'G5h Quota Refreshed'
      : isWeekly
        ? 'G周 周限额度已回满'
        : 'G5h 额度已重置',
    isPreview: true,
  };
}

/**
 * 创建官方 5h / 周限额度重置检测器。
 * 严格隔离冷启动、切账号、过期快照和退租微幅回弹，仅在真实周期重置时触发。
 */
export function createQuotaResetTracker() {
  let activeAccountKey = null;
  const snapshots = new Map(); // `${poolKey}::${winKey}` -> { resetMs, remPct }
  const firedFingerprints = new Set();

  function resetState(nextAccountKey) {
    activeAccountKey = nextAccountKey;
    snapshots.clear();
  }

  function rememberFingerprint(fp) {
    firedFingerprints.add(fp);
    if (firedFingerprints.size > 64) {
      const oldest = firedFingerprints.values().next().value;
      if (oldest) firedFingerprints.delete(oldest);
    }
  }

  /**
   * 观测一帧遥测快照，若检测到 5h 或周限真实重置则返回特效事件载荷，否则返回 `null`。
   *
   * @param {object|null|undefined} telemetry
   * @param {number} [nowMs=Date.now()]
   */
  function observe(telemetry, nowMs = Date.now()) {
    const quotas = telemetry?.quotas;
    const pools = Array.isArray(quotas?.pools) ? quotas.pools : [];
    if (!quotas || pools.length === 0) return null;
    if (quotas.meta && (quotas.meta.hasOfficialData === false || quotas.meta.isStale === true)) {
      return null;
    }

    const accountKey = resolveAccountKey(telemetry);
    if (activeAccountKey === null || activeAccountKey !== accountKey) {
      // 首次观测或账号切换：仅建立基线快照，绝不误报重置特效
      resetState(accountKey);
      for (const pool of pools) {
        const meta = resolvePoolMeta(pool);
        if (!meta) continue;
        for (const winKey of ['5h', 'weekly']) {
          const remPct = resolveRemainingPct(pool, winKey);
          if (remPct === null) continue;
          const resetMs = parseResetMs(winKey === 'weekly' ? pool?.weeklyResetTime : pool?.resetTime);
          snapshots.set(`${meta.poolKey}::${winKey}`, { resetMs, remPct });
        }
      }
      return null;
    }

    const detected = [];
    for (const pool of pools) {
      const meta = resolvePoolMeta(pool);
      if (!meta) continue;

      for (const winKey of ['5h', 'weekly']) {
        const tag = winKey === 'weekly' ? meta.weeklyTag : meta.fiveHTag;
        const metricKey = winKey === 'weekly' ? meta.weeklyMetric : meta.fiveHMetric;
        if (!tag || !metricKey) continue;

        const curRemPct = resolveRemainingPct(pool, winKey);
        if (curRemPct === null) continue;
        const curResetMs = parseResetMs(
          winKey === 'weekly' ? pool?.weeklyResetTime : pool?.resetTime
        );
        const snapKey = `${meta.poolKey}::${winKey}`;
        const prev = snapshots.get(snapKey);

        if (!prev) {
          snapshots.set(snapKey, { resetMs: curResetMs, remPct: curRemPct });
          continue;
        }

        // 判据 A：官方重置时间向后推进超过 30 分钟且上周期有过消费、新周期回满或明显回升（兼容重置后立刻消耗）
        const resetAdvanced =
          prev.resetMs > 0 &&
          curResetMs > 0 &&
          curResetMs - prev.resetMs > RESET_SHIFT_THRESHOLD_MS;
        const restoredAfterShift =
          resetAdvanced &&
          prev.remPct <= 99.5 &&
          (curRemPct >= 85 || curRemPct - prev.remPct >= 8);

        // 判据 B：当前时间已跨过原重置时间点且额度由不满恢复至 >= 90%
        const crossedDueReset =
          prev.resetMs > 0 &&
          nowMs >= prev.resetMs - 60_000 &&
          prev.remPct <= 99.5 &&
          curRemPct >= 90;

        // 判据 C：显著满血跳变兜底（防止个别池缺少 resetTime 时漏报，且避免小额退租回弹误触）
        const fullRefillJump = prev.remPct <= 90 && curRemPct >= 99;

        if (restoredAfterShift || crossedDueReset || fullRefillJump) {
          const cycleBucket =
            curResetMs > 0
              ? String(Math.round(curResetMs / (10 * 60 * 1000)))
              : String(Math.floor(nowMs / (30 * 60 * 1000)));
          const fp = `${accountKey}::${meta.poolKey}::${winKey}::${cycleBucket}`;
          if (!firedFingerprints.has(fp)) {
            rememberFingerprint(fp);
            detected.push({
              poolKey: meta.poolKey,
              windowKey: winKey,
              tag,
              metricKey,
              resetMs: curResetMs,
              prevRemPct: prev.remPct,
              nextRemPct: curRemPct,
            });
          }
        }

        snapshots.set(snapKey, {
          resetMs: curResetMs > 0 ? curResetMs : prev.resetMs,
          remPct: curRemPct,
        });
      }
    }

    if (detected.length === 0) return null;

    const hasWeekly = detected.some((ev) => ev.windowKey === 'weekly');
    const kind = hasWeekly ? 'weekly' : '5h';
    const isEn = String(telemetry?.settings?.language || '').toLowerCase().startsWith('en');
    const metricKeys = Array.from(new Set(detected.map((ev) => ev.metricKey).filter(Boolean)));
    return {
      kind,
      events: detected,
      metricKeys,
      labelText: formatResetAnnouncement(detected, kind, isEn),
      isPreview: false,
    };
  }

  return {
    observe,
    reset() {
      activeAccountKey = null;
      snapshots.clear();
      firedFingerprints.clear();
    },
  };
}

/**
 * 在顶栏胶囊与全屏 Portal 顶层挂载《羽翼余晖》光学舞台与轻盈提示微标控制器。
 * 特效以顶栏胶囊真实坐标为最亮光心，向整个 Antigravity App 全屏渐变展翼扩散。
 *
 * @param {HTMLElement} capsuleBtn
 * @param {{
 *   portalRoot?: ShadowRoot|HTMLElement|null,
 *   getSlotElements?: () => HTMLElement[],
 *   isComposerDock?: () => boolean
 * }} [options]
 */
export function mountCapsuleWingAfterglow(capsuleBtn, options = {}) {
  if (!capsuleBtn || typeof document === 'undefined') {
    return {
      trigger: () => false,
      isPlaying: () => false,
      dispose: () => {},
    };
  }

  const portalRoot = options.portalRoot || null;
  const getSlotElements =
    typeof options.getSlotElements === 'function' ? options.getSlotElements : () => [];
  const isComposerDock =
    typeof options.isComposerDock === 'function' ? options.isComposerDock : () => false;

  // 1. 胶囊本体光源核图层（保持胶囊处最亮）
  const wingBloom = h('span', { className: 'wm-wing-bloom', 'aria-hidden': 'true' });
  const wingLeft = h('span', { className: 'wm-wing-feather wm-wing-left', 'aria-hidden': 'true' });
  const wingRight = h('span', { className: 'wm-wing-feather wm-wing-right', 'aria-hidden': 'true' });
  const wingRim = h('span', { className: 'wm-wing-rim', 'aria-hidden': 'true' });
  const wingShimmer = h('span', { className: 'wm-wing-shimmer', 'aria-hidden': 'true' });
  const fxLayer = h(
    'span',
    {
      className: 'wm-wing-afterglow',
      'aria-hidden': 'true',
    },
    [wingBloom, wingLeft, wingRight, wingRim, wingShimmer]
  );

  const toastStar = h('span', { className: 'wm-reset-toast-star', 'aria-hidden': 'true' });
  const toastText = h('span', { className: 'wm-reset-toast-text', text: '' });
  const toastEl = h(
    'span',
    {
      className: 'wm-reset-toast',
      role: 'status',
      'aria-live': 'polite',
      hidden: true,
    },
    [toastStar, toastText]
  );

  capsuleBtn.insertBefore(fxLayer, capsuleBtn.firstChild || null);
  capsuleBtn.appendChild(toastEl);

  // 2. 全屏《羽翼余晖》光学舞台（挂在 body 顶层 Portal Shadow Root，穿透顶栏裁切覆盖整个 App）
  let fsStageEl = null;
  if (portalRoot && typeof portalRoot.appendChild === 'function') {
    const fsVeil = h('div', { className: 'wm-fs-wing-veil', 'aria-hidden': 'true' });
    const fsCore = h('div', { className: 'wm-fs-wing-core', 'aria-hidden': 'true' });
    const fsArmLeft = h('div', { className: 'wm-fs-wing-arm wm-fs-wing-arm-left', 'aria-hidden': 'true' });
    const fsArmRight = h('div', { className: 'wm-fs-wing-arm wm-fs-wing-arm-right', 'aria-hidden': 'true' });
    const fsWavePrimary = h('div', { className: 'wm-fs-wing-wave wm-fs-wing-wave-primary', 'aria-hidden': 'true' });
    const fsWaveEcho = h('div', { className: 'wm-fs-wing-wave wm-fs-wing-wave-echo', 'aria-hidden': 'true' });
    fsStageEl = h(
      'div',
      {
        className: 'wm-fs-wing-stage',
        'aria-hidden': 'true',
        hidden: true,
      },
      [fsVeil, fsArmLeft, fsArmRight, fsWavePrimary, fsWaveEcho, fsCore]
    );
    portalRoot.appendChild(fsStageEl);
  }

  let clearTimer = null;
  let playing = false;
  let activeSlotEls = [];

  function syncFullscreenOrigin() {
    if (!fsStageEl || !fsStageEl.style) return;
    const winW =
      (typeof window !== 'undefined' && Number(window.innerWidth)) || 1280;
    const winH =
      (typeof window !== 'undefined' && Number(window.innerHeight)) || 800;
    let ox = Math.round(winW * 0.78);
    let oy = 18;
    try {
      const rect = capsuleBtn.getBoundingClientRect?.();
      if (rect && rect.width > 4 && rect.height > 4) {
        ox = Math.round(rect.left + rect.width * 0.5);
        oy = Math.round(rect.top + rect.height * 0.5);
      }
    } catch {}
    ox = Math.max(24, Math.min(Math.max(24, winW - 24), ox));
    oy = Math.max(8, Math.min(Math.max(8, winH - 24), oy));
    fsStageEl.style.setProperty?.('--wing-ox', `${ox}px`);
    fsStageEl.style.setProperty?.('--wing-oy', `${oy}px`);
  }

  function clearActiveVisuals() {
    if (clearTimer) {
      clearTimeout(clearTimer);
      clearTimer = null;
    }
    playing = false;
    patchClasses(capsuleBtn, { 'is-wing-afterglow': false });
    patchAttr(capsuleBtn, 'data-wing-afterglow', null);
    patchAttr(toastEl, 'hidden', true);
    patchAttr(toastEl, 'data-wing-kind', null);
    patchAttr(toastEl, 'data-toast-dir', null);
    if (fsStageEl) {
      patchClasses(fsStageEl, { 'is-active': false });
      patchAttr(fsStageEl, 'data-wing-afterglow', null);
      patchAttr(fsStageEl, 'hidden', true);
    }
    for (const el of activeSlotEls) {
      patchClasses(el, { 'is-quota-reborn': false });
    }
    activeSlotEls = [];
  }

  function trigger(payload) {
    if (!payload || !capsuleBtn.isConnected) return false;
    const kind = payload.kind === 'weekly' ? 'weekly' : '5h';
    const labelText = String(payload.labelText || '').trim();
    const metricSet = new Set(Array.isArray(payload.metricKeys) ? payload.metricKeys : []);

    // 若正在播上一次（例如连续点击试看），先复位并强制重排以干净重播全部关键帧
    if (playing) {
      clearActiveVisuals();
      try {
        void capsuleBtn.offsetWidth;
        if (fsStageEl) void fsStageEl.offsetWidth;
      } catch {}
    }

    playing = true;
    const toastDir = isComposerDock() ? 'up' : 'down';
    patchAttr(capsuleBtn, 'data-wing-afterglow', kind);
    patchClasses(capsuleBtn, { 'is-wing-afterglow': true });

    if (fsStageEl) {
      syncFullscreenOrigin();
      patchAttr(fsStageEl, 'hidden', false);
      patchAttr(fsStageEl, 'data-wing-afterglow', kind);
      patchClasses(fsStageEl, { 'is-active': true });
    }

    if (labelText) {
      patchText(toastText, labelText);
      patchAttr(toastEl, 'data-wing-kind', kind);
      patchAttr(toastEl, 'data-toast-dir', toastDir);
      patchAttr(toastEl, 'hidden', false);
    } else {
      patchAttr(toastEl, 'hidden', true);
    }

    activeSlotEls = [];
    for (const slotEl of getSlotElements()) {
      if (!slotEl) continue;
      const metric = String(slotEl.getAttribute?.('data-metric') || '');
      if (metric && metricSet.has(metric)) {
        patchClasses(slotEl, { 'is-quota-reborn': true });
        activeSlotEls.push(slotEl);
      }
    }

    const durationMs = kind === 'weekly' ? DURATION_WEEKLY_MS : DURATION_5H_MS;
    clearTimer = setTimeout(() => {
      clearActiveVisuals();
    }, durationMs);
    if (clearTimer && typeof clearTimer.unref === 'function') {
      clearTimer.unref();
    }
    return true;
  }

  return {
    trigger,
    isPlaying: () => playing,
    getFullscreenStageEl: () => fsStageEl,
    dispose() {
      clearActiveVisuals();
      try {
        fxLayer.remove();
      } catch {}
      try {
        toastEl.remove();
      } catch {}
      try {
        fsStageEl?.remove();
      } catch {}
    },
  };
}
