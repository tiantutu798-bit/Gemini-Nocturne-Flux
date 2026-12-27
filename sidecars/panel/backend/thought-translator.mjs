/**
 * @fileoverview 思考过程英文段落自动翻译代理与持久化 LRU 缓存服务 (`thought-translator.mjs`).
 *
 * 通过插件本地 Bridge 后端 (`POST /api/translate-thought`) 代理请求 Google Translate 免费接口，
 * 具备以下特性：
 * 1. 自动识别中文内容并跳过，不重复翻译已是中文的思考段落；
 * 2. 自动保护反引号行内代码、URL 与文件路径标识符不被翻译破坏；
 * 3. 内存 + 本地持久化 LRU 缓存（最多 800 条），切对话/虚拟滚动回显 0ms 秒出；
 * 4. 相同文本并发请求去重与受控并发（最大并发 3），避免高并发限流。
 */

import { THOUGHT_TRANSLATION_CACHE_FILE, isPlainObject, loadJson, saveJson } from './config.mjs';

const THOUGHT_TRANSLATE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const THOUGHT_TRANSLATE_MAX_CACHE = 800;
const THOUGHT_TRANSLATE_MAX_SEGMENTS = 24;
const THOUGHT_TRANSLATE_MAX_CHARS = 6000;
const THOUGHT_TRANSLATE_CONCURRENCY = 3;
const THOUGHT_TRANSLATE_TIMEOUT_MS = 8000;
const THOUGHT_TRANSLATE_PERSIST_DEBOUNCE_MS = 1800;

/** @type {Map<string, { translated: string, updatedAt: number }>} */
const thoughtTranslationCache = new Map();
/** @type {Map<string, Promise<string>>} */
const thoughtTranslationInFlight = new Map();
let thoughtTranslationCacheLoaded = false;
let thoughtTranslationPersistTimer = null;

/**
 * 轻量稳定双 FNV-1a 哈希（纯 JS，零外部加密依赖，兼容 Node ESM 与 VM 测试沙箱）。
 *
 * @param {string} input
 * @returns {string}
 */
export function hashThoughtText(input) {
  const str = String(input || '');
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch ^ ((i & 0xff) + 17);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}_${str.length}`;
}

function ensureThoughtCacheLoaded() {
  if (thoughtTranslationCacheLoaded) return;
  thoughtTranslationCacheLoaded = true;
  try {
    const raw = loadJson(THOUGHT_TRANSLATION_CACHE_FILE, null);
    const entries = Array.isArray(raw?.entries) ? raw.entries : [];
    for (const item of entries) {
      if (!Array.isArray(item) || item.length < 2) continue;
      const key = String(item[0] || '');
      const val = String(item[1] || '');
      const updatedAt = Number(item[2] || 0);
      if (key && val) {
        thoughtTranslationCache.set(key, { translated: val, updatedAt });
      }
    }
    trimThoughtCacheSize();
  } catch {
    // 忽略缓存读取异常，降级为空缓存
  }
}

function trimThoughtCacheSize() {
  while (thoughtTranslationCache.size > THOUGHT_TRANSLATE_MAX_CACHE) {
    const oldestKey = thoughtTranslationCache.keys().next().value;
    if (oldestKey === undefined) break;
    thoughtTranslationCache.delete(oldestKey);
  }
}

function scheduleThoughtCachePersist() {
  if (thoughtTranslationPersistTimer) return;
  thoughtTranslationPersistTimer = setTimeout(() => {
    thoughtTranslationPersistTimer = null;
    try {
      const entries = [];
      for (const [key, entry] of thoughtTranslationCache.entries()) {
        entries.push([key, entry.translated, entry.updatedAt || 0]);
      }
      saveJson(THOUGHT_TRANSLATION_CACHE_FILE, {
        schemaVersion: 1,
        entries,
      });
    } catch {
      // 忽略磁盘写入异常
    }
  }, THOUGHT_TRANSLATE_PERSIST_DEBOUNCE_MS);
  if (typeof thoughtTranslationPersistTimer?.unref === 'function') {
    thoughtTranslationPersistTimer.unref();
  }
}

export function clearThoughtTranslationRuntimeCache() {
  thoughtTranslationCache.clear();
  thoughtTranslationInFlight.clear();
  thoughtTranslationCacheLoaded = false;
  if (thoughtTranslationPersistTimer) {
    clearTimeout(thoughtTranslationPersistTimer);
    thoughtTranslationPersistTimer = null;
  }
}

/**
 * 判断一段思考文本是否需要翻译为中文：
 * - 剥离行内代码、URL 与文件路径后，若英文拉丁字母过少，或本身已以中文为主，则跳过。
 *
 * @param {string} rawText
 * @returns {boolean}
 */
export function shouldTranslateThoughtText(rawText) {
  const text = String(rawText || '').trim();
  if (text.length < 4) return false;
  const cleaned = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]+`/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/(?:\/[A-Za-z0-9._-]+){2,}/g, ' ');
  const zhMatches = cleaned.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g);
  const latinMatches = cleaned.match(/[A-Za-z]/g);
  const zhCount = zhMatches ? zhMatches.length : 0;
  const latinCount = latinMatches ? latinMatches.length : 0;
  if (latinCount < 8) return false;
  if (zhCount === 0) return true;
  // 混合文本：以汉字为主（每个汉字约相当于 3~4 个拉丁字母的信息量）时视为已是中文思考，跳过翻译
  const weightedRatio = zhCount / (zhCount + latinCount * 0.28);
  if (zhCount >= 6 && weightedRatio >= 0.42) return false;
  return true;
}

/**
 * 保护行内代码、URL 与选择器占位，避免机器翻译破坏代码标识符。
 *
 * @param {string} text
 * @returns {{ masked: string, tokens: string[] }}
 */
export function protectThoughtTechnicalTokens(text) {
  const tokens = [];
  const masked = String(text || '').replace(
    /`[^`\n]{1,140}`|https?:\/\/[^\s)<>]+?(?=[.,;:!?'"\]]*(?:\s|$))|\[data-[a-z0-9-]+(?:="[^"\n]*")?\]/gi,
    (match) => {
      const idx = tokens.length;
      tokens.push(match);
      return `AGCODE${idx}X`;
    }
  );
  return { masked, tokens };
}

/**
 * 将翻译结果中的技术占位符无损还原为原始代码/标识符。
 *
 * @param {string} translated
 * @param {string[]} tokens
 * @returns {string}
 */
export function restoreThoughtTechnicalTokens(translated, tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return String(translated || '');
  return String(translated || '').replace(/\bAGCODE\s*(\d+)\s*X\b/gi, (full, idxRaw) => {
    const idx = Number(idxRaw);
    return Number.isInteger(idx) && idx >= 0 && idx < tokens.length ? tokens[idx] : full;
  });
}

function parseGoogleTranslatePayload(payload) {
  if (!Array.isArray(payload) || !Array.isArray(payload[0])) {
    throw new Error('Unexpected translation response format');
  }
  const parts = [];
  for (const seg of payload[0]) {
    if (Array.isArray(seg) && typeof seg[0] === 'string') {
      parts.push(seg[0]);
    }
  }
  return parts.join('').trim();
}

async function fetchGoogleTranslation(text, targetLang, { fetchFn = globalThis.fetch, timeoutMs = THOUGHT_TRANSLATE_TIMEOUT_MS } = {}) {
  if (typeof fetchFn !== 'function') {
    throw new Error('Fetch implementation unavailable');
  }
  const { masked, tokens } = protectThoughtTechnicalTokens(text);
  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'auto',
    tl: targetLang,
    dt: 't',
  });
  const usePost = masked.length > 900;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    let url = `${THOUGHT_TRANSLATE_ENDPOINT}?${params.toString()}`;
    /** @type {RequestInit} */
    const init = {
      method: usePost ? 'POST' : 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0',
      },
      ...(controller ? { signal: controller.signal } : {}),
    };
    if (usePost) {
      init.headers['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
      init.body = new URLSearchParams({ q: masked }).toString();
    } else {
      url = `${url}&q=${encodeURIComponent(masked)}`;
    }
    const res = await fetchFn(url, init);
    if (!res || !res.ok) {
      throw new Error(`Translate upstream HTTP ${res?.status || 'error'}`);
    }
    const json = await res.json();
    const rawTranslated = parseGoogleTranslatePayload(json);
    if (!rawTranslated) {
      throw new Error('Empty translation result');
    }
    return restoreThoughtTechnicalTokens(rawTranslated, tokens);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function normalizeTargetLang(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'zh-CN';
  if (/^zh[-_](?:tw|hk|mo|hant)/i.test(s)) return 'zh-TW';
  if (/^zh/i.test(s)) return 'zh-CN';
  return /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,4})?$/.test(s) ? s : 'zh-CN';
}

async function translateSingleThoughtSegment(
  rawText,
  { targetLang = 'zh-CN', forceRefresh = false, fetchFn = globalThis.fetch, persist = true } = {}
) {
  const text = String(rawText || '').trim();
  if (!text) {
    return { text: '', translated: '', skipped: true, cached: false, error: null };
  }
  const clipped = text.length > THOUGHT_TRANSLATE_MAX_CHARS ? text.slice(0, THOUGHT_TRANSLATE_MAX_CHARS) : text;
  if (!shouldTranslateThoughtText(clipped)) {
    return { text: clipped, translated: clipped, skipped: true, cached: false, error: null };
  }

  ensureThoughtCacheLoaded();
  const cacheKey = `${targetLang}:${hashThoughtText(clipped)}`;
  if (!forceRefresh && thoughtTranslationCache.has(cacheKey)) {
    const hit = thoughtTranslationCache.get(cacheKey);
    // 刷新 LRU 顺序
    thoughtTranslationCache.delete(cacheKey);
    thoughtTranslationCache.set(cacheKey, { translated: hit.translated, updatedAt: Date.now() });
    return { text: clipped, translated: hit.translated, skipped: false, cached: true, error: null };
  }

  let promise = !forceRefresh ? thoughtTranslationInFlight.get(cacheKey) : null;
  if (!promise) {
    promise = (async () => {
      try {
        const translated = await fetchGoogleTranslation(clipped, targetLang, { fetchFn });
        thoughtTranslationCache.delete(cacheKey);
        thoughtTranslationCache.set(cacheKey, { translated, updatedAt: Date.now() });
        trimThoughtCacheSize();
        if (persist) scheduleThoughtCachePersist();
        return translated;
      } finally {
        if (thoughtTranslationInFlight.get(cacheKey) === promise) {
          thoughtTranslationInFlight.delete(cacheKey);
        }
      }
    })();
    thoughtTranslationInFlight.set(cacheKey, promise);
  }

  try {
    const translated = await promise;
    return { text: clipped, translated, skipped: false, cached: false, error: null };
  } catch (err) {
    return {
      text: clipped,
      translated: '',
      skipped: false,
      cached: false,
      error: err?.message || 'Translation failed',
    };
  }
}

/**
 * 批量翻译思考过程段落数组（受控并发 + 去重 + 持久化 LRU 缓存）。
 *
 * @param {{ segments?: unknown[], targetLang?: string, forceRefresh?: boolean }} requestData
 * @param {{ fetchFn?: typeof fetch, persist?: boolean }} [options]
 */
export async function translateThoughtSegments(requestData, options = {}) {
  const safeReq = isPlainObject(requestData) ? requestData : {};
  const rawList = Array.isArray(safeReq.segments) ? safeReq.segments : [];
  const targetLang = normalizeTargetLang(safeReq.targetLang);
  const forceRefresh = safeReq.forceRefresh === true;
  const limited = rawList.slice(0, THOUGHT_TRANSLATE_MAX_SEGMENTS);

  const results = new Array(limited.length);
  let cursor = 0;

  async function worker() {
    while (cursor < limited.length) {
      const idx = cursor;
      cursor += 1;
      const item = limited[idx];
      const text = typeof item === 'string' ? item : String(item?.text || '');
      results[idx] = await translateSingleThoughtSegment(text, {
        targetLang,
        forceRefresh,
        fetchFn: options.fetchFn,
        persist: options.persist !== false,
      });
    }
  }

  const workerCount = Math.min(THOUGHT_TRANSLATE_CONCURRENCY, Math.max(1, limited.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const hasAnyError = results.some((r) => Boolean(r?.error));
  const hasAnySuccess = results.some((r) => !r?.error && Boolean(r?.translated));
  return {
    ok: !hasAnyError || hasAnySuccess,
    targetLang,
    items: results,
    error: hasAnyError && !hasAnySuccess ? results.find((r) => r?.error)?.error || 'Translation failed' : null,
  };
}
