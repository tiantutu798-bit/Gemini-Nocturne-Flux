/**
 * @fileoverview 跨 Backend / Frontend / CLI 共用的纯展示阈值、紧凑格式化、第三方配额分池与精确整数缩放规则。
 */

export const THIRD_PARTY_POOL_RE =
  /3p|claude|anthropic|fable|gpt|openai|oss|sonnet|opus|haiku|third[-_\s]?party/i;

const LEGACY_GEMINI4_ELEMENT_RE = /\b(Gemini)\s+4\s+(Argon|Carbon|Neon|Hydrogen|Helium|Helix)\b/gi;

/**
 * 去掉历史 Gemini 4 元素代号名中的版本号 `"4"`（仅覆盖 6 个元素代号，保留档位和外部渠道后缀，不触碰数字版本模型）。
 *
 * @param {unknown} text
 * @returns {string}
 */
export function stripLegacyGemini4ElementVersion(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  return raw.replace(LEGACY_GEMINI4_ELEMENT_RE, '$1 $2');
}

/**
 * 判断展示名是否属于带 `"4"` 的旧版 Gemini 元素模型命名。
 *
 * @param {unknown} text
 * @returns {boolean}
 */
export function isLegacyGemini4ElementLabel(text) {
  const raw = String(text || '').trim();
  if (!raw) return false;
  LEGACY_GEMINI4_ELEMENT_RE.lastIndex = 0;
  return LEGACY_GEMINI4_ELEMENT_RE.test(raw);
}

/**
 * 生成规范模型分组键，使官方去 `"4"` 后的 Gemini 元素模型与历史记录归入同一统计桶。
 *
 * @param {unknown} label
 * @returns {string}
 */
export function normalizeCanonicalModelGroupKey(label = '') {
  return stripLegacyGemini4ElementVersion(label);
}

/**
 * 在同一模型分组桶内合并展示名：若新旧名称同桶共存，优先升级为去掉 `"4"` 的官方现行名。
 *
 * @param {unknown} currentLabel
 * @param {unknown} candidateLabel
 * @returns {string}
 */
export function preferCanonicalModelGroupLabel(currentLabel = '', candidateLabel = '') {
  const cur = String(currentLabel || '').trim();
  const cand = String(candidateLabel || '').trim();
  if (!cur) return cand;
  if (!cand) return cur;
  if (isLegacyGemini4ElementLabel(cur) && !isLegacyGemini4ElementLabel(cand)) {
    return cand;
  }
  return cur;
}

/**
 * 判断模型或配额桶文本是否归属第三方模型池（Claude & GPT / OSS / 3P）。
 *
 * @param {unknown} text
 * @returns {boolean}
 */
export function isThirdPartyPoolText(text) {
  return THIRD_PARTY_POOL_RE.test(String(text || ''));
}

/**
 * 输出速度四档语义色阶分类（`'muted'|'good'|'info'|'warn'|'danger'`）。
 */
export function classifySpeedTier(tokPerSec) {
  if (tokPerSec == null || !Number.isFinite(Number(tokPerSec)) || Number(tokPerSec) <= 0) {
    return 'muted';
  }
  const v = Number(tokPerSec);
  if (v >= 60) return 'good';
  if (v >= 35) return 'info';
  if (v >= 20) return 'warn';
  return 'danger';
}

/**
 * 缓存命中率四档语义色阶分类（`'muted'|'good'|'info'|'warn'|'danger'`）。
 */
export function classifyCacheTier(cacheHitPct, promptTokens = null) {
  if (cacheHitPct == null || !Number.isFinite(Number(cacheHitPct))) {
    return 'muted';
  }
  const v = Number(cacheHitPct);
  if (promptTokens != null && Number(promptTokens) <= 0 && v <= 0) {
    return 'muted';
  }
  if (v >= 85) return 'good';
  if (v >= 65) return 'info';
  if (v >= 30) return 'warn';
  return 'danger';
}

/**
 * 单步费用告警色阶分类（`''|'warn'|'danger'`）。
 */
export function classifyStepCostTier(costUsd) {
  if (costUsd == null || !Number.isFinite(Number(costUsd))) return '';
  const v = Number(costUsd);
  if (v >= 0.3) return 'danger';
  if (v >= 0.15) return 'warn';
  return '';
}

/**
 * 首字延迟告警色阶分类（`'muted'|''|'warn'|'danger'`）。
 */
export function classifyTtftTier(ttftSec) {
  if (ttftSec == null || !Number.isFinite(Number(ttftSec)) || Number(ttftSec) < 0) {
    return 'muted';
  }
  const v = Number(ttftSec);
  if (v >= 30) return 'danger';
  if (v >= 18) return 'warn';
  return '';
}

export function formatCompactTokens(num) {
  const n = Number(num || 0);
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

export function formatCompactCapsuleCost(costUsd) {
  if (costUsd == null || !Number.isFinite(Number(costUsd))) return '--';
  const val = Math.max(0, Number(costUsd));
  if (val === 0) return '$0.00';
  if (val < 0.001) return '<$0.001';
  if (val < 1) return `$${val.toFixed(3)}`;
  if (val < 100) return `$${val.toFixed(2)}`;
  return `$${Math.round(val)}`;
}

export function formatCompactCapsuleTtft(ttftSec) {
  if (ttftSec == null || !Number.isFinite(Number(ttftSec)) || Number(ttftSec) < 0) return '--s';
  const val = Number(ttftSec);
  if (val < 1) return `${val.toFixed(2)}s`;
  if (val < 100) return `${val.toFixed(1)}s`;
  return `${Math.round(val)}s`;
}

/**
 * 解析胶囊指定配额槽位（`quota_auto` / `gemini_5h` / `gemini_weekly` / `claude_5h` / `claude_weekly` / `argon_weekly`）的整数剩余百分比。
 *
 * @param {object|null|undefined} quotas
 * @param {string} slotKey
 * @returns {number|null}
 */
export function resolveCapsuleQuotaSlotPct(quotas, slotKey) {
  if (!quotas || typeof quotas !== 'object') return null;
  const pools = Array.isArray(quotas.pools) ? quotas.pools : [];
  const activePool = quotas.activePool || null;
  const weekly = quotas.weekly || null;

  if (slotKey === 'quota_auto') {
    const candidates = [];
    if (activePool && Number.isFinite(Number(activePool.remainingPct))) {
      candidates.push(Number(activePool.remainingPct));
    }
    if (activePool && Number.isFinite(Number(activePool.weeklyRemainingPct))) {
      candidates.push(Number(activePool.weeklyRemainingPct));
    }
    if (!candidates.length && weekly && Number.isFinite(Number(weekly.remainingPct))) {
      candidates.push(Number(weekly.remainingPct));
    }
    if (!candidates.length && pools.length > 0) {
      for (const p of pools) {
        if (p && Number.isFinite(Number(p.remainingPct))) candidates.push(Number(p.remainingPct));
        if (p && Number.isFinite(Number(p.weeklyRemainingPct))) {
          candidates.push(Number(p.weeklyRemainingPct));
        }
      }
    }
    if (!candidates.length) return null;
    return Math.max(0, Math.min(100, Math.round(Math.min(...candidates))));
  }

  if (slotKey === 'argon_weekly') {
    const argonPool =
      pools.find((p) => p?.poolKey === 'Argon') ||
      pools.find((p) => /\bargon\b/i.test(String(p?.poolKey || p?.poolLabel || '')));
    const cand = argonPool?.weeklyRemainingPct ?? argonPool?.remainingPct;
    if (cand != null && Number.isFinite(Number(cand))) {
      return Math.max(0, Math.min(100, Math.round(Number(cand))));
    }
    return null;
  }

  const isClaude = slotKey.startsWith('claude_');
  const isWeekly = slotKey.endsWith('_weekly');
  let rawPct = null;

  if (isClaude) {
    const claudePool =
      pools.find((p) => p?.poolKey === 'Claude & GPT') ||
      pools.find((p) => isThirdPartyPoolText(p?.poolKey || p?.poolLabel || ''));
    const cand = isWeekly ? claudePool?.weeklyRemainingPct : claudePool?.remainingPct;
    if (cand != null && Number.isFinite(Number(cand))) {
      rawPct = Number(cand);
    } else if (activePool && isThirdPartyPoolText(activePool.family || activePool.poolLabel || '')) {
      const fb = isWeekly ? activePool.weeklyRemainingPct : activePool.remainingPct;
      if (fb != null && Number.isFinite(Number(fb))) rawPct = Number(fb);
    }
  } else {
    const stdGemini =
      pools.find((p) => p?.poolKey === 'Gemini') ||
      pools.find(
        (p) =>
          /gemini/i.test(String(p?.poolKey || p?.poolLabel || '')) &&
          !/carbon|argon/i.test(String(p?.poolKey || ''))
      );
    const geminiFamilyPools = pools.filter((p) =>
      /gemini|carbon|argon/i.test(String(p?.poolKey || p?.poolLabel || ''))
    );
    const primaryCand = isWeekly ? stdGemini?.weeklyRemainingPct : stdGemini?.remainingPct;
    if (primaryCand != null && Number.isFinite(Number(primaryCand))) {
      rawPct = Number(primaryCand);
    } else {
      const familyVals = geminiFamilyPools
        .map((p) => (isWeekly ? p?.weeklyRemainingPct : p?.remainingPct))
        .filter((v) => v != null && Number.isFinite(Number(v)))
        .map(Number);
      if (familyVals.length > 0) {
        rawPct = Math.min(...familyVals);
      } else if (
        activePool &&
        !isThirdPartyPoolText(activePool.family || activePool.poolLabel || '')
      ) {
        const fb = isWeekly ? activePool.weeklyRemainingPct : activePool.remainingPct;
        if (fb != null && Number.isFinite(Number(fb))) rawPct = Number(fb);
      }
      if (
        rawPct == null &&
        isWeekly &&
        weekly &&
        !isThirdPartyPoolText(weekly.poolFamily || '') &&
        weekly.remainingPct != null &&
        Number.isFinite(Number(weekly.remainingPct))
      ) {
        rawPct = Number(weekly.remainingPct);
      }
    }
  }

  if (rawPct == null || !Number.isFinite(rawPct)) return null;
  return Math.max(0, Math.min(100, Math.round(rawPct)));
}

/**
 * 使用最大余数法（Hamilton 方法）将各非零分桶等比缩放至目标整数总和，
 * 保证 0 值通道绝不被凭空分配余数，且缩放后各分桶之和精确等于 `targetTotal`。
 *
 * @param {Record<string, number>} buckets
 * @param {readonly string[]} keys
 * @param {number} targetTotal
 * @returns {Record<string, number>}
 */
export function scaleBucketsExact(buckets, keys, targetTotal) {
  const safeTarget = Math.max(0, Math.round(Number(targetTotal || 0)));
  const out = {};
  let currentSum = 0;
  for (const k of keys) {
    const val = Math.max(0, Number(buckets[k] || 0));
    out[k] = val;
    currentSum += val;
  }
  if (safeTarget === 0 || currentSum <= 0) {
    for (const k of keys) out[k] = 0;
    return out;
  }
  if (currentSum === safeTarget) {
    for (const k of keys) out[k] = Math.round(out[k]);
    return out;
  }
  const remainders = [];
  let assigned = 0;
  for (const k of keys) {
    const rawVal = out[k];
    if (rawVal <= 0) {
      out[k] = 0;
      continue;
    }
    const exact = (rawVal * safeTarget) / currentSum;
    const floored = Math.floor(exact);
    out[k] = floored;
    assigned += floored;
    remainders.push({ key: k, rem: exact - floored, orig: rawVal });
  }
  const diff = safeTarget - assigned;
  if (diff > 0 && remainders.length > 0) {
    remainders.sort((a, b) => b.rem - a.rem || b.orig - a.orig);
    for (let i = 0; i < diff; i++) {
      out[remainders[i % remainders.length].key] += 1;
    }
  }
  return out;
}

export const CONTEXT_ANCHOR_CHANNEL_KEYS = [
  'systemTools',
  'mcpTools',
  'skills',
  'systemPrompt',
  'userRules',
  'checkpoint',
];

export const CONTEXT_DYNAMIC_CHANNEL_KEYS = [
  'userInput',
  'assistant',
  'toolResults',
  'subagent',
];

const ALL_CONTEXT_CHANNEL_KEYS = [
  ...CONTEXT_DYNAMIC_CHANNEL_KEYS,
  ...CONTEXT_ANCHOR_CHANNEL_KEYS,
];

/**
 * 判断单步模型 API 返回的计费输入（`inputTokens + cacheReadTokens`）是否具备完整的请求级上下文口径，
 * 既放行多图/截图高估和历史思考剥离导致的 `< 0.5` 真实回执，又拦截漏传 `cacheReadTokens` 的残缺网关与微型测试桩。
 */
export function isReliableApiContextPrompt({
  promptTokens,
  cacheReadTokens = 0,
  rawBreakdownTotal,
  nonEvictableRawTotal = 0,
  prevPromptTokens = 0,
}) {
  const prompt = Math.max(0, Number(promptTokens || 0));
  const rawTotal = Math.max(0, Number(rawBreakdownTotal || 0));
  if (prompt <= 0 || rawTotal <= 0) return false;
  if (prompt >= rawTotal * 0.5) return true;

  const cache = Math.max(0, Number(cacheReadTokens || 0));
  const nonEvictRaw = Math.max(0, Number(nonEvictableRawTotal || 0));
  const prevPrompt = Math.max(0, Number(prevPromptTokens || 0));

  if (prompt < 1500 || prompt < rawTotal * 0.08) return false;
  if (nonEvictRaw > 0 && prompt < nonEvictRaw * 0.45) return false;
  if (cache > 0) return true;
  if (prevPrompt > 0 && prompt < prevPrompt * 0.5) return false;
  const uncachedMinRatio = nonEvictRaw > 0 ? 0.12 : 0.2;
  return prompt >= rawTotal * uncachedMinRatio;
}

/**
 * 将宿主发请求前的 10 通道本地预估对齐至云端回执的真实计费输入总和：
 * 当多图/截图高估或历史思考剥离导致整体比例 `< 0.65` 时，先对不可淘汰的纯文本静态通道按正常分词比定锚，
 * 再将虚高泡沫从动态历史通道中精确挤出。
 */
export function alignContextChannelsToPrompt(channels, targetPromptTokens, options = {}) {
  const safeTarget = Math.max(0, Math.round(Number(targetPromptTokens || 0)));
  let anchorRaw = 0;
  let dynamicRaw = 0;
  for (const k of CONTEXT_ANCHOR_CHANNEL_KEYS) {
    anchorRaw += Math.max(0, Number(channels?.[k] || 0));
  }
  for (const k of CONTEXT_DYNAMIC_CHANNEL_KEYS) {
    dynamicRaw += Math.max(0, Number(channels?.[k] || 0));
  }
  const rawTotal = anchorRaw + dynamicRaw;
  if (safeTarget === 0 || rawTotal <= 0) {
    return scaleBucketsExact(channels || {}, ALL_CONTEXT_CHANNEL_KEYS, 0);
  }
  const overallScale = safeTarget / rawTotal;
  if (overallScale >= 0.65 || anchorRaw <= 0 || dynamicRaw <= 0) {
    return scaleBucketsExact(channels, ALL_CONTEXT_CHANNEL_KEYS, safeTarget);
  }
  const prefScale = Number(options?.preferredStaticScale || 0);
  const staticScale =
    Number.isFinite(prefScale) && prefScale >= 0.55 && prefScale <= 1.05 ? prefScale : 0.72;
  const desiredAnchor = Math.round(anchorRaw * staticScale);
  const maxAnchorShare = dynamicRaw >= anchorRaw ? 0.85 : 0.92;
  const cappedAnchor = Math.min(desiredAnchor, Math.round(safeTarget * maxAnchorShare));
  const minProportionalAnchor = Math.round(anchorRaw * overallScale);
  const anchorTarget = Math.max(minProportionalAnchor, Math.min(safeTarget, cappedAnchor));
  if (anchorTarget <= 0 || anchorTarget >= safeTarget) {
    return scaleBucketsExact(channels, ALL_CONTEXT_CHANNEL_KEYS, safeTarget);
  }
  const alignedAnchors = scaleBucketsExact(channels, CONTEXT_ANCHOR_CHANNEL_KEYS, anchorTarget);
  const alignedDynamic = scaleBucketsExact(
    channels,
    CONTEXT_DYNAMIC_CHANNEL_KEYS,
    safeTarget - anchorTarget
  );
  return {
    ...alignedDynamic,
    ...alignedAnchors,
  };
}
