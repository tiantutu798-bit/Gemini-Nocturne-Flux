/**
 * @fileoverview 对话流「思考了」区块双语中文对照挂件 (`ThoughtTranslatorWidget.js`).
 *
 * 在宿主对话流中自动识别展开的思考过程容器 (`[data-testid="thinking-collapsible-trigger"][aria-expanded="true"] + div`)：
 * 1. 严禁修改或删除 React 管理的原生英文段落节点，仅在思考内容容器末尾追加独立 `<section data-ag-thought-zh="1" data-ag-owned="1">`；
 * 2. 采用「整块上下对照」排版：上方完整保留原英文段落，下方以细虚线分隔并逐段对应呈现中文译文；
 * 3. 智能跳过已是中文的思考内容，对流式输出中的思考段落进行增量分批 + 550ms 防抖实时翻译；
 * 4. 命中本地内存缓存时 0ms 秒出，切对话或虚拟滚动重挂载绝不闪烁、绝不重复请求。
 */

import { callSidecarApi } from '../../core/httpClient.js';
import { getEffectiveLocale } from '../../i18n/index.js';
import { normalizeThoughtTranslationMode } from '../../../shared/settings-normalization.mjs';

const THOUGHT_ZH_STYLE_ID = 'ag-usage-monitor-thought-zh-styles';
const THOUGHT_ZH_ATTR = 'data-ag-thought-zh';
const THOUGHT_TRIGGER_SEL = '[data-testid="thinking-collapsible-trigger"]';
const WORKED_TRIGGER_SEL = '[data-testid="worked-for-collapsible"]';
const TOOL_GROUP_TRIGGER_SEL = '[data-testid="tool-group-collapsible"]';
const EXPANDABLE_BUTTON_QUERY_SEL =
  '[data-testid="worked-for-collapsible"], [data-testid="tool-group-collapsible"], [data-testid="thinking-collapsible-trigger"], [data-testid="autoscroll-viewport"] button[aria-expanded], [data-testid="conversation-view"] button[aria-expanded]';
const THOUGHT_STREAM_DEBOUNCE_MS = 550;
const THOUGHT_STREAM_MAX_WAIT_MS = 1800;
const THOUGHT_CLIENT_CACHE_LIMIT = 600;
const THOUGHT_MAX_PARAGRAPHS = 24;
const THOUGHT_AUTO_EXPAND_COOLDOWN_MS = 120;
const THOUGHT_AUTO_EXPAND_WINDOW_MS = 3000;
const THOUGHT_AUTO_EXPAND_MAX_ATTEMPTS = 3;
const THOUGHT_AUTO_EXPAND_BATCH_LIMIT = 8;
const THOUGHT_COLLAPSED_KEYS_LIMIT = 500;

const THOUGHT_SANS_STACK =
  `var(--font-sans, "Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", Georgia, "Times New Roman", serif)`;
const THOUGHT_MONO_STACK =
  `var(--font-mono, "Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", Georgia, "Times New Roman", serif)`;

const BLOCK_TAG_SET = new Set([
  'P',
  'LI',
  'BLOCKQUOTE',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'PRE',
  'DT',
  'DD',
]);

const THOUGHT_ZH_INLINE_STYLES = `
[data-testid="thinking-collapsible-trigger"][aria-expanded="true"] + div[data-wm-thought-bilingual="1"] > :not([data-ag-thought-zh="1"]) {
  opacity: 0.72;
  transition: opacity 0.16s ease;
}
[data-testid="thinking-collapsible-trigger"][aria-expanded="true"] + div[data-wm-thought-bilingual="1"]:hover > :not([data-ag-thought-zh="1"]) {
  opacity: 0.86;
}
[data-testid="thinking-collapsible-trigger"][aria-expanded="true"] + div[data-wm-thought-zh-only="1"] > :not([data-ag-thought-zh="1"]) {
  display: none !important;
}
section.wm-thought-zh-box {
  display: block !important;
  margin-top: 10px !important;
  padding-top: 9px !important;
  border-top: 1px dashed color-mix(in srgb, currentColor 20%, transparent) !important;
  border-left: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
  color: var(--foreground, #F2F2F5) !important;
  font-family: ${THOUGHT_SANS_STACK} !important;
  font-size: 16px !important;
  font-weight: 400 !important;
  line-height: 1.7 !important;
  letter-spacing: 0.005em !important;
  -webkit-font-smoothing: antialiased !important;
  -moz-osx-font-smoothing: grayscale !important;
  contain: layout style;
  user-select: text;
}
[data-wm-thought-zh-only="1"] > section.wm-thought-zh-box {
  margin-top: 2px !important;
  padding-top: 0 !important;
  border-top: 0 !important;
}
section.wm-thought-zh-box .wm-thought-zh-head {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  margin-bottom: 6px !important;
  min-height: 18px !important;
  user-select: none;
}
section.wm-thought-zh-box .wm-thought-zh-badge {
  display: inline-flex !important;
  align-items: center !important;
  gap: 5px !important;
  font-family: ${THOUGHT_SANS_STACK} !important;
  font-size: 11.5px !important;
  line-height: 16px !important;
  font-weight: 500 !important;
  letter-spacing: 0.01em !important;
  color: color-mix(in srgb, var(--primary, #60a5fa) 78%, var(--foreground, #F2F2F5)) !important;
  opacity: 0.88 !important;
}
section.wm-thought-zh-box .wm-thought-zh-dot {
  width: 5px !important;
  height: 5px !important;
  border-radius: 999px !important;
  background: currentColor !important;
  opacity: 0.72 !important;
  flex-shrink: 0 !important;
}
section.wm-thought-zh-box[data-state="loading"] .wm-thought-zh-dot {
  animation: wm-thought-zh-pulse 1.2s ease-in-out infinite !important;
}
@keyframes wm-thought-zh-pulse {
  0%, 100% { opacity: 0.3; }
  50% { opacity: 1; }
}
section.wm-thought-zh-box .wm-thought-zh-actions {
  display: inline-flex !important;
  align-items: center !important;
  gap: 4px !important;
  opacity: 0.56 !important;
  transition: opacity 0.14s ease !important;
}
section.wm-thought-zh-box:hover .wm-thought-zh-actions,
section.wm-thought-zh-box[data-state="error"] .wm-thought-zh-actions {
  opacity: 1 !important;
}
section.wm-thought-zh-box button.wm-thought-zh-btn {
  appearance: none !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  height: 20px !important;
  padding: 0 7px !important;
  border-radius: 999px !important;
  border: 1px solid color-mix(in srgb, currentColor 18%, transparent) !important;
  background: color-mix(in srgb, currentColor 6%, transparent) !important;
  color: var(--secondary-foreground, currentColor) !important;
  font-family: ${THOUGHT_SANS_STACK} !important;
  font-size: 11px !important;
  line-height: 1 !important;
  font-weight: 500 !important;
  cursor: pointer !important;
  white-space: nowrap !important;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease !important;
}
section.wm-thought-zh-box button.wm-thought-zh-btn:hover:not(:disabled) {
  background: color-mix(in srgb, var(--primary, #60a5fa) 16%, transparent) !important;
  border-color: color-mix(in srgb, var(--primary, #60a5fa) 42%, transparent) !important;
  color: var(--foreground, #F2F2F5) !important;
}
section.wm-thought-zh-box button.wm-thought-zh-btn:disabled {
  opacity: 0.45 !important;
  cursor: progress !important;
}
html [data-testid="thinking-collapsible-trigger"] + div section.wm-thought-zh-box[data-ag-thought-zh="1"] .wm-thought-zh-body,
section.wm-thought-zh-box[data-ag-thought-zh="1"] .wm-thought-zh-body {
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
  font-family: ${THOUGHT_SANS_STACK} !important;
  font-size: 16px !important;
  font-weight: 400 !important;
  line-height: 1.7 !important;
  letter-spacing: 0.005em !important;
  color: var(--foreground, #F2F2F5) !important;
  -webkit-font-smoothing: antialiased !important;
  -moz-osx-font-smoothing: grayscale !important;
}
html [data-testid="thinking-collapsible-trigger"] + div section.wm-thought-zh-box[data-ag-thought-zh="1"] p.wm-thought-zh-p,
section.wm-thought-zh-box[data-ag-thought-zh="1"] p.wm-thought-zh-p {
  margin: 0 !important;
  padding: 0 !important;
  font-family: ${THOUGHT_SANS_STACK} !important;
  font-size: 16px !important;
  font-weight: 400 !important;
  line-height: 1.7 !important;
  letter-spacing: 0.005em !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  color: var(--foreground, #F2F2F5) !important;
  -webkit-font-smoothing: antialiased !important;
  -moz-osx-font-smoothing: grayscale !important;
}
html [data-testid="thinking-collapsible-trigger"] + div section.wm-thought-zh-box[data-ag-thought-zh="1"] p.wm-thought-zh-p.is-pending,
section.wm-thought-zh-box[data-ag-thought-zh="1"] p.wm-thought-zh-p.is-pending {
  opacity: 0.56 !important;
  font-style: italic !important;
}
html [data-testid="thinking-collapsible-trigger"] + div section.wm-thought-zh-box[data-ag-thought-zh="1"] code.wm-thought-zh-code,
section.wm-thought-zh-box[data-ag-thought-zh="1"] code.wm-thought-zh-code {
  font-family: ${THOUGHT_MONO_STACK} !important;
  font-size: 13.5px !important;
  line-height: 1.5 !important;
  padding: 1px 5px !important;
  margin: 0 2px !important;
  border-radius: 5px !important;
  background: color-mix(in srgb, currentColor 9%, transparent) !important;
  border: 1px solid color-mix(in srgb, currentColor 14%, transparent) !important;
  color: var(--foreground, #F2F2F5) !important;
}
section.wm-thought-zh-box .wm-thought-zh-error {
  display: inline-flex !important;
  align-items: center !important;
  gap: 6px !important;
  font-family: ${THOUGHT_SANS_STACK} !important;
  font-size: 13px !important;
  line-height: 1.5 !important;
  color: var(--warning, #f59e0b) !important;
  opacity: 0.92 !important;
}
`;

/** @type {Map<string, { translated: string, skipped: boolean }>} */
const thoughtClientCache = new Map();
/** @type {WeakMap<Element, ThoughtPanelState>} */
const thoughtPanelStates = new WeakMap();
/** @type {Set<Element>} */
const activeObservedPanels = new Set();
/** @type {WeakSet<Element>} */
let userCollapsedTriggers = new WeakSet();
/** @type {Set<string>} */
const userCollapsedKeys = new Set();
/** @type {WeakSet<Element>} */
const programmaticClickingTriggers = new WeakSet();
/** @type {WeakMap<Element, { count: number, windowStart: number, lastClickAt: number }>} */
let autoExpandAttemptMap = new WeakMap();
/** @type {WeakMap<Document, { onClick: Function, onKeyDown: Function }>} */
const attachedDocInteractionListeners = new WeakMap();
/** @type {WeakMap<Document, ReturnType<typeof setTimeout>>} */
const pendingAutoExpandRecheckTimers = new WeakMap();

let latestTranslateCaller = (payload) =>
  callSidecarApi('/api/translate-thought', { method: 'POST', body: payload });

function readThoughtReactFiber(el) {
  if (!el || typeof el !== 'object') return null;
  try {
    const keys = Object.keys(el);
    for (let i = 0; i < keys.length; i += 1) {
      if (keys[i].startsWith('__reactFiber$') || keys[i].startsWith('__reactInternalInstance$')) {
        return el[keys[i]];
      }
    }
  } catch {}
  return null;
}

/**
 * 判断一个 DOM 元素是否属于需要默认保持展开的三级思考/步骤折叠标题：
 * - 第一级：`[data-testid="worked-for-collapsible"]`（已工作 Xm）
 * - 第二级：`[data-testid="tool-group-collapsible"]` 或对话流中的步骤/工具分组按钮（如 `Explored files, ran commands`）
 * - 第三级：`[data-testid="thinking-collapsible-trigger"]`（思考了 XX 秒）
 *
 * 严格排除单条命令执行行（`div[role="button"]`）、弹窗/菜单按钮（`[aria-haspopup]`）、图标动作按钮（`.agy-button`）
 * 以及输入框、侧栏、文件变更卡片中的无关控件。
 *
 * @param {unknown} el
 * @returns {boolean}
 */
export function isKeepExpandedCollapsibleTrigger(el) {
  if (!el || typeof el !== 'object' || el.nodeType !== 1) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag !== 'BUTTON') return false;
  if (typeof el.hasAttribute === 'function' ? !el.hasAttribute('aria-expanded') : el.getAttribute?.('aria-expanded') == null) {
    return false;
  }

  const tid = String(el.getAttribute?.('data-testid') || '').trim();
  if (
    tid === 'worked-for-collapsible' ||
    tid === 'tool-group-collapsible' ||
    tid === 'thinking-collapsible-trigger'
  ) {
    return true;
  }
  // 带有其他显式 data-testid 的按钮（如 model-selector-trigger / add-context-button 等）不自动展开
  if (tid) return false;

  // 排除任何弹窗/下拉菜单触发器与图标动作按钮（如 Fork 对话、复制、更多等）
  if (el.getAttribute?.('aria-haspopup')) return false;
  const cls = String(el.className || '');
  if (/\bagy-button\b/.test(cls)) return false;

  // 排除非对话步骤区域内的按钮（注意 sidebar-split 是整个主窗口根容器，不能排除；仅排除左侧边栏 conversation-list-sidebar 与后台任务完成通知 system-message-row）
  if (
    typeof el.closest === 'function' &&
    el.closest(
      '[data-testid="agent-input-box"],[data-testid="changed-files-card"],[data-testid="conversation-list-sidebar"],[data-testid="system-message-row"],[data-testid="background-task-command"],[role="dialog"],[role="menu"],[data-ag-owned="1"],[data-ag-thought-zh="1"]'
    )
  ) {
    return false;
  }

  const text = String(el.textContent || '').replace(/\s+/g, ' ').trim();
  if (!text) return false;

  const inWorkedBody =
    typeof el.closest === 'function' && Boolean(el.closest(`${WORKED_TRIGGER_SEL} + div`));
  const inConvStream =
    inWorkedBody ||
    (typeof el.closest === 'function' &&
      Boolean(el.closest('[data-testid="autoscroll-viewport"],[data-testid="conversation-view"]')));
  if (!inConvStream) return false;

  // Antigravity 步骤分组折叠标题 (J0 组件) 具备撑满整行左对齐标题特征，或直接位于「已工作」内容区内部
  const hasFullRowCollapsibleStyle = /\bw-full\b/.test(cls) && /\btext-left\b/.test(cls);
  return hasFullRowCollapsibleStyle || inWorkedBody;
}

function getCollapsibleTriggerTier(el) {
  const tid = String(el?.getAttribute?.('data-testid') || '').trim();
  if (tid === 'worked-for-collapsible') return 1;
  if (tid === 'thinking-collapsible-trigger') return 3;
  return 2;
}

function resolveThoughtTriggerStableKey(triggerEl) {
  if (!triggerEl || typeof triggerEl !== 'object') return '';
  let convId = '';
  try {
    const convView = triggerEl.closest?.('[data-testid="conversation-view"]');
    convId = String(convView?.getAttribute?.('data-cascade-id') || '').trim();
  } catch {}
  if (!convId && typeof window !== 'undefined') {
    convId = String(window.location?.pathname || '').trim();
  }
  const explicitStepAttr = String(
    triggerEl.getAttribute?.('data-step-index') ||
      triggerEl.getAttribute?.('data-step-id') ||
      ''
  ).trim();
  if (explicitStepAttr) return `${convId}::attr:${explicitStepAttr}`;

  try {
    for (let depth = 0, fiber = readThoughtReactFiber(triggerEl); depth < 12 && fiber; depth += 1, fiber = fiber.return) {
      const p = fiber.memoizedProps;
      if (p && typeof p === 'object') {
        const stepIdx = p.stepIndex ?? p.step?.stepIndex ?? p.index;
        const createdAt =
          p.step?.metadata?.createdAt ??
          p.metadata?.createdAt ??
          p.createdAt ??
          p.timestamp;
        const stableId = p.stepId || p.step?.id || p.step?.uuid || p.id;
        if (stableId && String(stableId).trim()) {
          return `${convId}::sid:${String(stableId).trim()}`;
        }
        if (createdAt && (typeof createdAt === 'string' || typeof createdAt === 'number')) {
          return `${convId}::ts:${String(createdAt)}`;
        }
        if (Number.isInteger(stepIdx) && stepIdx >= 0) {
          return `${convId}::idx:${stepIdx}`;
        }
      }
      if (typeof fiber.key === 'string' && fiber.key.trim().length >= 4 && !/^\.?\d+$/.test(fiber.key.trim())) {
        return `${convId}::fk:${fiber.key.trim()}`;
      }
    }
  } catch {}

  const domId = String(triggerEl.id || '').trim();
  if (domId) return `${convId}::id:${domId}`;
  return '';
}

function markTriggerUserCollapsed(triggerEl) {
  if (!triggerEl) return;
  userCollapsedTriggers.add(triggerEl);
  const stableKey = resolveThoughtTriggerStableKey(triggerEl);
  if (stableKey) {
    userCollapsedKeys.delete(stableKey);
    userCollapsedKeys.add(stableKey);
    while (userCollapsedKeys.size > THOUGHT_COLLAPSED_KEYS_LIMIT) {
      const oldest = userCollapsedKeys.values().next().value;
      if (oldest === undefined) break;
      userCollapsedKeys.delete(oldest);
    }
  }
}

function clearTriggerUserCollapsed(triggerEl) {
  if (!triggerEl) return;
  userCollapsedTriggers.delete(triggerEl);
  const stableKey = resolveThoughtTriggerStableKey(triggerEl);
  if (stableKey) {
    userCollapsedKeys.delete(stableKey);
  }
}

function isTriggerUserCollapsed(triggerEl) {
  if (!triggerEl) return false;
  if (userCollapsedTriggers.has(triggerEl)) return true;
  const stableKey = resolveThoughtTriggerStableKey(triggerEl);
  return Boolean(stableKey && userCollapsedKeys.has(stableKey));
}

function findThoughtTriggerFromTarget(target) {
  if (!target || typeof target !== 'object') return null;
  let cur = target.nodeType === 1 ? target : target.parentElement || target.parentNode;
  while (cur && cur.nodeType === 1) {
    if (isKeepExpandedCollapsibleTrigger(cur)) return cur;
    cur = cur.parentElement || cur.parentNode;
  }
  return null;
}

function handleUserThoughtTriggerToggle(ev) {
  const trigger = findThoughtTriggerFromTarget(ev?.target);
  if (!trigger) return;
  if (programmaticClickingTriggers.has(trigger)) return;
  const wasExpanded = trigger.getAttribute?.('aria-expanded') === 'true';
  if (wasExpanded) {
    // 用户亲手点击已展开的思考标题 -> 记为手动关闭，后续不再自动展开
    markTriggerUserCollapsed(trigger);
  } else {
    // 用户亲手重新点开 -> 恢复保持展开态
    clearTriggerUserCollapsed(trigger);
    autoExpandAttemptMap.delete(trigger);
  }
}

function ensureDocInteractionListeners(rootDoc) {
  if (!rootDoc || typeof rootDoc.addEventListener !== 'function') return;
  if (attachedDocInteractionListeners.has(rootDoc)) return;
  const onClick = (ev) => handleUserThoughtTriggerToggle(ev);
  const onKeyDown = (ev) => {
    const key = ev?.key;
    if (key === 'Enter' || key === ' ') {
      handleUserThoughtTriggerToggle(ev);
    }
  };
  rootDoc.addEventListener('click', onClick, true);
  rootDoc.addEventListener('keydown', onKeyDown, true);
  attachedDocInteractionListeners.set(rootDoc, { onClick, onKeyDown });
}

function removeDocInteractionListeners(rootDoc) {
  if (!rootDoc) return;
  const entry = attachedDocInteractionListeners.get(rootDoc);
  if (!entry) return;
  try {
    rootDoc.removeEventListener?.('click', entry.onClick, true);
    rootDoc.removeEventListener?.('keydown', entry.onKeyDown, true);
  } catch {}
  attachedDocInteractionListeners.delete(rootDoc);
}

function tryAutoExpandThoughtTrigger(triggerEl, rootDoc, settingsForRecheck) {
  if (!triggerEl || triggerEl.isConnected === false) return false;
  if (triggerEl.disabled === true || triggerEl.getAttribute?.('aria-disabled') === 'true') {
    return false;
  }
  if (isTriggerUserCollapsed(triggerEl)) return false;

  const now = Date.now();
  let rec = autoExpandAttemptMap.get(triggerEl);
  if (!rec || now - rec.windowStart > THOUGHT_AUTO_EXPAND_WINDOW_MS) {
    rec = { count: 0, windowStart: now, lastClickAt: 0 };
  }
  if (rec.lastClickAt > 0 && now - rec.lastClickAt < THOUGHT_AUTO_EXPAND_COOLDOWN_MS) {
    // 冷却窗口内被宿主再次合上时，安排冷却结束后补检一次，避免漏展开
    if (rootDoc && !pendingAutoExpandRecheckTimers.has(rootDoc)) {
      const waitMs = Math.max(24, THOUGHT_AUTO_EXPAND_COOLDOWN_MS - (now - rec.lastClickAt) + 16);
      const tid = setTimeout(() => {
        pendingAutoExpandRecheckTimers.delete(rootDoc);
        syncThoughtTranslationsInViewport({ rootDoc, settings: settingsForRecheck });
      }, waitMs);
      pendingAutoExpandRecheckTimers.set(rootDoc, tid);
    }
    return false;
  }
  if (rec.count >= THOUGHT_AUTO_EXPAND_MAX_ATTEMPTS) {
    return false;
  }
  rec.count += 1;
  rec.lastClickAt = now;
  autoExpandAttemptMap.set(triggerEl, rec);

  programmaticClickingTriggers.add(triggerEl);
  try {
    if (typeof triggerEl.click === 'function') {
      triggerEl.click();
    } else if (typeof triggerEl.dispatchEvent === 'function') {
      triggerEl.dispatchEvent({ type: 'click', bubbles: true, target: triggerEl });
    }
    if (triggerEl.getAttribute?.('aria-expanded') === 'true') {
      autoExpandAttemptMap.delete(triggerEl);
    }
    return true;
  } catch {
    return false;
  } finally {
    programmaticClickingTriggers.delete(triggerEl);
  }
}

export function clearThoughtAutoExpandMemory() {
  userCollapsedTriggers = new WeakSet();
  userCollapsedKeys.clear();
  autoExpandAttemptMap = new WeakMap();
}

function setThoughtClientCache(key, entry) {
  thoughtClientCache.delete(key);
  thoughtClientCache.set(key, entry);
  while (thoughtClientCache.size > THOUGHT_CLIENT_CACHE_LIMIT) {
    const oldest = thoughtClientCache.keys().next().value;
    if (oldest === undefined) break;
    thoughtClientCache.delete(oldest);
  }
}

function getThoughtClientCache(key) {
  if (!thoughtClientCache.has(key)) return null;
  const hit = thoughtClientCache.get(key);
  thoughtClientCache.delete(key);
  thoughtClientCache.set(key, hit);
  return hit;
}

export function clearThoughtClientTranslationCache() {
  thoughtClientCache.clear();
}

/**
 * 轻量判断思考文本是否需要发送翻译（过滤纯中文与过短符号）。
 *
 * @param {string} rawText
 * @returns {boolean}
 */
export function shouldTranslateThoughtClient(rawText) {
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
  const weightedRatio = zhCount / (zhCount + latinCount * 0.28);
  if (zhCount >= 6 && weightedRatio >= 0.42) return false;
  return true;
}

function isOwnedThoughtNode(node) {
  if (!node || typeof node !== 'object') return false;
  if (node.nodeType !== 1) return false;
  return (
    node.getAttribute?.(THOUGHT_ZH_ATTR) === '1' ||
    node.getAttribute?.('data-ag-owned') === '1' ||
    node.getAttribute?.('data-ag-turn-usage') === 'true'
  );
}

function serializeInlineNodeText(node) {
  if (!node) return '';
  if (node.nodeType === 3) {
    return String(node.nodeValue ?? node.textContent ?? '');
  }
  if (node.nodeType !== 1 || isOwnedThoughtNode(node)) return '';
  const tag = String(node.tagName || '').toUpperCase();
  if (tag === 'BR') return '\n';
  if (tag === 'CODE') {
    const codeTxt = String(node.textContent || '').trim();
    return codeTxt ? `\`${codeTxt}\`` : '';
  }
  const kids = node.childNodes ? Array.from(node.childNodes) : Array.from(node.children || []);
  if (kids.length === 0) return String(node.textContent || '');
  let out = '';
  for (const ch of kids) {
    out += serializeInlineNodeText(ch);
  }
  return out;
}

function hasDirectBlockDescendant(el) {
  const kids = el?.children ? Array.from(el.children) : [];
  for (const ch of kids) {
    if (isOwnedThoughtNode(ch)) continue;
    const tag = String(ch.tagName || '').toUpperCase();
    if (BLOCK_TAG_SET.has(tag) || tag === 'DIV' || tag === 'UL' || tag === 'OL' || tag === 'SECTION') {
      return true;
    }
  }
  return false;
}

/**
 * 从展开的思考正文容器中按自然段落提取原生文本数组（严格忽略自有译文节点）。
 *
 * @param {Element} contentEl
 * @returns {string[]}
 */
export function extractThoughtParagraphs(contentEl) {
  if (!contentEl) return [];
  const rawParagraphs = [];

  const pushText = (raw) => {
    const normalized = String(raw || '')
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (!normalized) return;
    if (normalized.includes('\n\n')) {
      for (const part of normalized.split(/\n{2,}/)) {
        const clean = part.trim();
        if (clean) rawParagraphs.push(clean);
      }
    } else {
      rawParagraphs.push(normalized);
    }
  };

  const walk = (el) => {
    if (!el || isOwnedThoughtNode(el)) return;
    const kids = el.children ? Array.from(el.children) : [];
    const nonOwnedKids = kids.filter((ch) => !isOwnedThoughtNode(ch));
    if (nonOwnedKids.length === 0) {
      pushText(serializeInlineNodeText(el));
      return;
    }
    let inlineBuf = '';
    const flushInline = () => {
      if (inlineBuf.trim()) pushText(inlineBuf);
      inlineBuf = '';
    };
    const nodes = el.childNodes ? Array.from(el.childNodes) : nonOwnedKids;
    for (const node of nodes) {
      if (node.nodeType === 3) {
        inlineBuf += String(node.nodeValue ?? node.textContent ?? '');
        continue;
      }
      if (node.nodeType !== 1 || isOwnedThoughtNode(node)) continue;
      const tag = String(node.tagName || '').toUpperCase();
      if (tag === 'UL' || tag === 'OL') {
        flushInline();
        walk(node);
      } else if (BLOCK_TAG_SET.has(tag)) {
        flushInline();
        if (tag === 'PRE') {
          // 代码块原样跳过翻译，不打扰技术内容
          continue;
        }
        if (tag === 'LI' && hasDirectBlockDescendant(node)) {
          walk(node);
        } else {
          pushText(serializeInlineNodeText(node));
        }
      } else if (tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE') {
        flushInline();
        if (hasDirectBlockDescendant(node)) {
          walk(node);
        } else {
          pushText(serializeInlineNodeText(node));
        }
      } else {
        inlineBuf += serializeInlineNodeText(node);
      }
    }
    flushInline();
  };

  walk(contentEl);
  return rawParagraphs.slice(0, THOUGHT_MAX_PARAGRAPHS);
}

function ensureThoughtZhStylesInjected(rootDoc) {
  if (!rootDoc || !rootDoc.createElement) return;
  if (rootDoc.getElementById?.(THOUGHT_ZH_STYLE_ID)) return;
  const styleEl = rootDoc.createElement('style');
  styleEl.id = THOUGHT_ZH_STYLE_ID;
  styleEl.setAttribute('data-ag-owned', '1');
  styleEl.textContent = THOUGHT_ZH_INLINE_STYLES;
  const host = rootDoc.head || rootDoc.documentElement || rootDoc.body;
  host?.appendChild?.(styleEl);
}

function removeThoughtZhStyles(rootDoc) {
  const existing = rootDoc?.getElementById?.(THOUGHT_ZH_STYLE_ID);
  if (existing && typeof existing.remove === 'function') {
    existing.remove();
  }
}

function isThoughtCurrentlyStreaming(triggerEl, contentEl) {
  if (!triggerEl || !contentEl) return false;
  if (contentEl.getAttribute?.('data-ag-cs-thought-streaming') === '1') return true;
  if (triggerEl.getAttribute?.('data-op-thought-state') === 'streaming') return true;
  if (triggerEl.getAttribute?.('data-ag-cs-spark-streaming') === '1') return true;
  const label = String(triggerEl.textContent || '').trim();
  if (/^(?:thinking|思考中|正在思考)/i.test(label) && !/\d/.test(label)) return true;
  return false;
}

function renderInlineFormattedText(doc, targetEl, text) {
  const str = String(text || '');
  const parts = str.split(/(`[^`\n]{1,140}`)/g);
  if (parts.length === 1) {
    targetEl.textContent = str;
    return;
  }
  targetEl.textContent = '';
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      const codeEl = doc.createElement('code');
      codeEl.className = 'wm-thought-zh-code';
      codeEl.textContent = part.slice(1, -1);
      targetEl.appendChild(codeEl);
    } else if (typeof doc.createTextNode === 'function') {
      targetEl.appendChild(doc.createTextNode(part));
    } else {
      const span = doc.createElement('span');
      span.textContent = part;
      targetEl.appendChild(span);
    }
  }
}

function resolveTargetLang() {
  const loc = String(getEffectiveLocale?.() || 'zh-CN').trim();
  if (/^zh[-_](?:tw|hk|mo|hant)/i.test(loc)) return 'zh-TW';
  return 'zh-CN';
}

function getUiLabels(targetLang) {
  const isTw = targetLang === 'zh-TW';
  return {
    badgeReady: isTw ? '譯 · 中文對照' : '译 · 中文对照',
    badgeZhOnly: isTw ? '譯 · 中文譯文' : '译 · 中文译文',
    badgeLoading: isTw ? '譯 · 翻譯中…' : '译 · 翻译中…',
    badgeError: isTw ? '譯 · 翻譯暫不可用' : '译 · 翻译暂不可用',
    btnZhOnly: isTw ? '僅看中文' : '仅看中文',
    btnBilingual: isTw ? '顯示原文' : '显示原文',
    btnRetranslate: isTw ? '重譯' : '重译',
    btnRetry: isTw ? '重試' : '重试',
    pendingParagraph: isTw ? '正在翻譯此段…' : '正在翻译此段…',
    errorHint: isTw ? '暫時無法連接翻譯服務' : '暂时无法连接翻译服务',
  };
}

function cleanupPanelState(contentEl, removeDom = true) {
  const st = thoughtPanelStates.get(contentEl);
  if (st) {
    if (st.debounceTimer) {
      clearTimeout(st.debounceTimer);
      st.debounceTimer = null;
    }
    try {
      st.observer?.disconnect?.();
    } catch {}
    st.observer = null;
    thoughtPanelStates.delete(contentEl);
  }
  activeObservedPanels.delete(contentEl);
  if (removeDom && contentEl) {
    contentEl.removeAttribute?.('data-wm-thought-bilingual');
    contentEl.removeAttribute?.('data-wm-thought-zh-only');
    const boxes = contentEl.querySelectorAll?.(`section[${THOUGHT_ZH_ATTR}="1"]`) || [];
    for (const box of boxes) {
      box.remove?.();
    }
  }
}

function ensureBoxElement(rootDoc, contentEl, st) {
  let box = contentEl.querySelector?.(`:scope > section[${THOUGHT_ZH_ATTR}="1"]`) ||
    contentEl.querySelector?.(`section[${THOUGHT_ZH_ATTR}="1"]`);
  if (!box) {
    box = rootDoc.createElement('section');
    box.className = 'wm-thought-zh-box';
    box.setAttribute(THOUGHT_ZH_ATTR, '1');
    box.setAttribute('data-ag-owned', '1');

    const head = rootDoc.createElement('div');
    head.className = 'wm-thought-zh-head';
    head.setAttribute('data-ag-owned', '1');

    const badge = rootDoc.createElement('span');
    badge.className = 'wm-thought-zh-badge';
    const dot = rootDoc.createElement('span');
    dot.className = 'wm-thought-zh-dot';
    const badgeText = rootDoc.createElement('span');
    badgeText.className = 'wm-thought-zh-badge-text';
    badge.appendChild(dot);
    badge.appendChild(badgeText);

    const actions = rootDoc.createElement('div');
    actions.className = 'wm-thought-zh-actions';
    actions.setAttribute('data-ag-owned', '1');

    const modeBtn = rootDoc.createElement('button');
    modeBtn.type = 'button';
    modeBtn.className = 'wm-thought-zh-btn wm-thought-zh-mode-btn';
    modeBtn.addEventListener?.('click', (ev) => {
      ev?.stopPropagation?.();
      const curState = thoughtPanelStates.get(contentEl);
      if (!curState) return;
      const curEffective = curState.localModeOverride || curState.globalMode;
      curState.localModeOverride = curEffective === 'zh_only' ? 'bilingual' : 'zh_only';
      renderThoughtPanelState(rootDoc, contentEl, curState);
    });

    const retryBtn = rootDoc.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'wm-thought-zh-btn wm-thought-zh-retry-btn';
    retryBtn.addEventListener?.('click', (ev) => {
      ev?.stopPropagation?.();
      const curState = thoughtPanelStates.get(contentEl);
      if (!curState) return;
      void requestMissingParagraphs(rootDoc, contentEl, curState, { forceRefresh: true });
    });

    actions.appendChild(modeBtn);
    actions.appendChild(retryBtn);
    head.appendChild(badge);
    head.appendChild(actions);

    const body = rootDoc.createElement('div');
    body.className = 'wm-thought-zh-body';
    body.setAttribute('data-ag-owned', '1');

    box.appendChild(head);
    box.appendChild(body);
    contentEl.appendChild(box);
  } else if (contentEl.lastElementChild !== box) {
    // 若 React 在流式输出时追加了新 <p> 到末尾，确保译文区始终紧跟在最底部
    contentEl.appendChild(box);
  }
  st.boxEl = box;
  return box;
}

function renderThoughtPanelState(rootDoc, contentEl, st) {
  if (!contentEl || contentEl.isConnected === false) return;
  const targetLang = st.targetLang || resolveTargetLang();
  const labels = getUiLabels(targetLang);
  const paragraphs = st.paragraphs || [];
  const translatableCount = paragraphs.filter((p) => shouldTranslateThoughtClient(p)).length;

  // 若整块思考内容本身已是中文或无可译英文段落，不渲染冗余译文块
  if (translatableCount === 0) {
    contentEl.removeAttribute?.('data-wm-thought-bilingual');
    contentEl.removeAttribute?.('data-wm-thought-zh-only');
    const staleBox = contentEl.querySelector?.(`section[${THOUGHT_ZH_ATTR}="1"]`);
    staleBox?.remove?.();
    st.lastRenderSig = '';
    return;
  }

  const box = ensureBoxElement(rootDoc, contentEl, st);
  const effectiveMode = st.localModeOverride || st.globalMode || 'zh_only';

  let readyCount = 0;
  let pendingCount = 0;
  const renderedLines = [];
  for (const rawP of paragraphs) {
    if (!shouldTranslateThoughtClient(rawP)) {
      renderedLines.push({ kind: 'ready', text: rawP });
      readyCount += 1;
      continue;
    }
    const hit = getThoughtClientCache(`${targetLang}:${rawP}`);
    if (hit && hit.translated) {
      renderedLines.push({ kind: 'ready', text: hit.translated });
      readyCount += 1;
    } else {
      renderedLines.push({ kind: 'pending', text: '' });
      pendingCount += 1;
    }
  }

  const hasAnyReady = readyCount > 0;
  const visualState = st.loading
    ? 'loading'
    : st.lastError && !hasAnyReady
      ? 'error'
      : pendingCount > 0
        ? 'loading'
        : 'ready';

  const applyZhOnly = effectiveMode === 'zh_only' && hasAnyReady;
  if (applyZhOnly) {
    if (contentEl.getAttribute?.('data-wm-thought-zh-only') !== '1') {
      contentEl.setAttribute?.('data-wm-thought-zh-only', '1');
    }
    contentEl.removeAttribute?.('data-wm-thought-bilingual');
  } else {
    contentEl.removeAttribute?.('data-wm-thought-zh-only');
    if (contentEl.getAttribute?.('data-wm-thought-bilingual') !== '1') {
      contentEl.setAttribute?.('data-wm-thought-bilingual', '1');
    }
  }

  const renderSig = [
    visualState,
    effectiveMode,
    applyZhOnly ? '1' : '0',
    st.lastError || '',
    ...renderedLines.map((l) => `${l.kind}:${l.text}`),
  ].join('\u0001');

  if (st.lastRenderSig === renderSig) return;
  st.lastRenderSig = renderSig;

  box.setAttribute('data-state', visualState);
  const badgeTextEl = box.querySelector?.('.wm-thought-zh-badge-text');
  if (badgeTextEl) {
    badgeTextEl.textContent =
      visualState === 'loading'
        ? labels.badgeLoading
        : visualState === 'error'
          ? labels.badgeError
          : applyZhOnly
            ? labels.badgeZhOnly
            : labels.badgeReady;
  }

  const modeBtn = box.querySelector?.('.wm-thought-zh-mode-btn');
  if (modeBtn) {
    modeBtn.textContent = applyZhOnly ? labels.btnBilingual : labels.btnZhOnly;
    modeBtn.style.display = hasAnyReady ? '' : 'none';
  }

  const retryBtn = box.querySelector?.('.wm-thought-zh-retry-btn');
  if (retryBtn) {
    retryBtn.textContent = visualState === 'error' ? labels.btnRetry : labels.btnRetranslate;
    retryBtn.disabled = Boolean(st.loading);
  }

  const bodyEl = box.querySelector?.('.wm-thought-zh-body');
  if (!bodyEl) return;
  bodyEl.textContent = '';

  if (visualState === 'error' && !hasAnyReady) {
    const errEl = rootDoc.createElement('div');
    errEl.className = 'wm-thought-zh-error';
    errEl.textContent = labels.errorHint;
    bodyEl.appendChild(errEl);
    return;
  }

  for (const line of renderedLines) {
    const pEl = rootDoc.createElement('p');
    pEl.className = line.kind === 'pending' ? 'wm-thought-zh-p is-pending' : 'wm-thought-zh-p';
    if (line.kind === 'pending') {
      pEl.textContent = labels.pendingParagraph;
    } else {
      renderInlineFormattedText(rootDoc, pEl, line.text);
    }
    bodyEl.appendChild(pEl);
  }
}

async function requestMissingParagraphs(rootDoc, contentEl, st, { forceRefresh = false, onlyBeforeLast = false } = {}) {
  if (!contentEl || contentEl.isConnected === false) return;
  const targetLang = st.targetLang || resolveTargetLang();
  const allParagraphs = st.paragraphs || [];
  const candidateSlice =
    onlyBeforeLast && allParagraphs.length > 1 ? allParagraphs.slice(0, -1) : allParagraphs;

  const missing = [];
  const seen = new Set();
  for (const p of candidateSlice) {
    if (!shouldTranslateThoughtClient(p)) continue;
    const cacheKey = `${targetLang}:${p}`;
    if (!forceRefresh && getThoughtClientCache(cacheKey)) continue;
    if (seen.has(p)) continue;
    seen.add(p);
    missing.push(p);
  }

  if (missing.length === 0) {
    st.loading = false;
    st.lastError = null;
    renderThoughtPanelState(rootDoc, contentEl, st);
    return;
  }

  const reqSeq = (st.requestSeq || 0) + 1;
  st.requestSeq = reqSeq;
  st.loading = true;
  st.lastError = null;
  st.lastDispatchAt = Date.now();
  renderThoughtPanelState(rootDoc, contentEl, st);

  try {
    const res = await latestTranslateCaller({
      segments: missing,
      targetLang,
      forceRefresh,
    });
    const items = Array.isArray(res?.items) ? res.items : [];
    let anyTranslated = false;
    let firstErr = res?.error || null;
    for (let i = 0; i < missing.length; i += 1) {
      const srcText = missing[i];
      const item = items[i];
      if (item && !item.error && typeof item.translated === 'string' && item.translated.trim()) {
        setThoughtClientCache(`${targetLang}:${srcText}`, {
          translated: item.translated.trim(),
          skipped: Boolean(item.skipped),
        });
        anyTranslated = true;
      } else if (item?.error && !firstErr) {
        firstErr = item.error;
      }
    }
    if (st.requestSeq === reqSeq) {
      st.loading = false;
      st.lastError = !anyTranslated && firstErr ? String(firstErr) : null;
    }
  } catch (err) {
    if (st.requestSeq === reqSeq) {
      st.loading = false;
      st.lastError = err?.message || 'Translation request failed';
    }
  }

  if (thoughtPanelStates.get(contentEl) === st && contentEl.isConnected !== false) {
    renderThoughtPanelState(rootDoc, contentEl, st);
  }
}

function processExpandedThoughtPanel(rootDoc, triggerEl, contentEl, globalMode) {
  let st = thoughtPanelStates.get(contentEl);
  if (!st) {
    st = {
      triggerEl,
      globalMode,
      localModeOverride: null,
      targetLang: resolveTargetLang(),
      paragraphs: [],
      paragraphsSig: '',
      lastRenderSig: '',
      loading: false,
      lastError: null,
      requestSeq: 0,
      debounceTimer: null,
      lastDispatchAt: 0,
      observer: null,
      boxEl: null,
    };
    thoughtPanelStates.set(contentEl, st);
    activeObservedPanels.add(contentEl);

    // 针对已展开的单个思考内容区挂轻量专用观察器，实时捕捉流式逐字增长，不污染全局 body 观察器
    if (typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver((records) => {
        const isOwnOnly =
          Array.isArray(records) &&
          records.length > 0 &&
          records.every((r) => {
            const tgt = r?.target;
            if (!tgt) return true;
            if (isOwnedThoughtNode(tgt)) return true;
            if (tgt.parentElement && isOwnedThoughtNode(tgt.parentElement)) return true;
            if (typeof tgt.closest === 'function' && tgt.closest(`[${THOUGHT_ZH_ATTR}="1"],[data-ag-owned="1"]`)) {
              return true;
            }
            const nodes = [...Array.from(r.addedNodes || []), ...Array.from(r.removedNodes || [])];
            return nodes.length > 0 && nodes.every((n) => isOwnedThoughtNode(n));
          });
        if (isOwnOnly) return;
        const cur = thoughtPanelStates.get(contentEl);
        if (!cur || contentEl.isConnected === false) return;
        processExpandedThoughtPanel(rootDoc, cur.triggerEl, contentEl, cur.globalMode);
      });
      try {
        obs.observe(contentEl, { childList: true, characterData: true, subtree: true });
        st.observer = obs;
      } catch {
        // 忽略模拟 DOM 环境无完整 observe 支持时的异常
      }
    }
  }

  st.triggerEl = triggerEl;
  st.globalMode = globalMode;
  st.targetLang = resolveTargetLang();

  const paragraphs = extractThoughtParagraphs(contentEl);
  const paragraphsSig = paragraphs.join('\u0002');
  const changed = paragraphsSig !== st.paragraphsSig;
  st.paragraphs = paragraphs;
  st.paragraphsSig = paragraphsSig;

  const translatable = paragraphs.filter((p) => shouldTranslateThoughtClient(p));
  if (translatable.length === 0) {
    renderThoughtPanelState(rootDoc, contentEl, st);
    return;
  }

  const targetLang = st.targetLang;
  const hasMissing = translatable.some((p) => !getThoughtClientCache(`${targetLang}:${p}`));
  renderThoughtPanelState(rootDoc, contentEl, st);
  if (!hasMissing) return;

  const streaming = isThoughtCurrentlyStreaming(triggerEl, contentEl);
  if (!streaming && !changed && st.loading) return;

  if (!streaming) {
    if (st.debounceTimer) {
      clearTimeout(st.debounceTimer);
      st.debounceTimer = null;
    }
    if (!st.loading && !st.lastError) {
      void requestMissingParagraphs(rootDoc, contentEl, st);
    }
    return;
  }

  // 流式思考中：已写完的前序段落立即翻译，末尾正在打字的段落按 550ms 防抖（且超过 1.8s 自动刷新一次）
  const priorHasMissing =
    paragraphs.length > 1 &&
    paragraphs
      .slice(0, -1)
      .some((p) => shouldTranslateThoughtClient(p) && !getThoughtClientCache(`${targetLang}:${p}`));
  if (priorHasMissing && !st.loading) {
    void requestMissingParagraphs(rootDoc, contentEl, st, { onlyBeforeLast: true });
  }

  const now = Date.now();
  if (st.lastDispatchAt > 0 && now - st.lastDispatchAt >= THOUGHT_STREAM_MAX_WAIT_MS && !st.loading) {
    if (st.debounceTimer) {
      clearTimeout(st.debounceTimer);
      st.debounceTimer = null;
    }
    void requestMissingParagraphs(rootDoc, contentEl, st);
    return;
  }

  if (st.debounceTimer) {
    clearTimeout(st.debounceTimer);
  }
  st.debounceTimer = setTimeout(() => {
    st.debounceTimer = null;
    const cur = thoughtPanelStates.get(contentEl);
    if (!cur || contentEl.isConnected === false) return;
    if (cur.triggerEl?.getAttribute?.('aria-expanded') !== 'true') return;
    void requestMissingParagraphs(rootDoc, contentEl, cur);
  }, THOUGHT_STREAM_DEBOUNCE_MS);
}

/**
 * 扫描当前窗口内所有展开的思考区块并同步双语中文译文。
 *
 * @param {{
 *   rootDoc?: Document,
 *   settings?: Record<string, any> | null,
 *   translateFn?: (payload: any) => Promise<any>,
 * }} [options]
 */
function scheduleAutoExpandRecheck(rootDoc, settingsForRecheck, delayMs = 40) {
  if (!rootDoc || pendingAutoExpandRecheckTimers.has(rootDoc)) return;
  const tid = setTimeout(() => {
    pendingAutoExpandRecheckTimers.delete(rootDoc);
    syncThoughtTranslationsInViewport({ rootDoc, settings: settingsForRecheck });
  }, Math.max(16, delayMs));
  pendingAutoExpandRecheckTimers.set(rootDoc, tid);
}

function collectKeepExpandedTriggers(rootDoc) {
  if (!rootDoc?.querySelectorAll) return [];
  const raw = Array.from(rootDoc.querySelectorAll(EXPANDABLE_BUTTON_QUERY_SEL));
  const seen = new Set();
  const matched = [];
  for (const el of raw) {
    if (!el || seen.has(el)) continue;
    seen.add(el);
    if (isKeepExpandedCollapsibleTrigger(el)) {
      matched.push(el);
    }
  }
  // 优先由外向内展开：第 1 级（已工作）→ 第 2 级（Explored / 工具分组）→ 第 3 级（思考了）
  matched.sort((a, b) => getCollapsibleTriggerTier(a) - getCollapsibleTriggerTier(b));
  return matched;
}

export function syncThoughtTranslationsInViewport({
  rootDoc = typeof document !== 'undefined' ? document : null,
  settings = null,
  translateFn = null,
} = {}) {
  if (!rootDoc || typeof rootDoc.querySelectorAll !== 'function') return;
  if (typeof translateFn === 'function') {
    latestTranslateCaller = translateFn;
  }

  const translationEnabled = settings?.enableThoughtTranslation !== false;
  const keepExpanded = settings?.keepThinkingExpanded !== false;

  if (!translationEnabled && !keepExpanded) {
    disposeThoughtTranslationsInViewport(rootDoc);
    return;
  }

  if (keepExpanded) {
    ensureDocInteractionListeners(rootDoc);
  } else {
    removeDocInteractionListeners(rootDoc);
  }

  const globalMode = normalizeThoughtTranslationMode(settings?.thoughtTranslationMode);
  if (translationEnabled) {
    ensureThoughtZhStylesInjected(rootDoc);
  } else {
    for (const panel of Array.from(activeObservedPanels)) {
      cleanupPanelState(panel, true);
    }
    removeThoughtZhStyles(rootDoc);
  }

  // 1) 三级联展：已工作 (Level 1) → Explored / 工具分组 (Level 2) → 思考了 (Level 3)
  if (keepExpanded) {
    const collapsibleTriggers = collectKeepExpandedTriggers(rootDoc);
    let expandedInBatch = 0;
    let needsCascadeRecheck = false;
    for (const trigger of collapsibleTriggers) {
      const expanded = trigger?.getAttribute?.('aria-expanded') === 'true';
      if (expanded) {
        autoExpandAttemptMap.delete(trigger);
        continue;
      }
      if (expandedInBatch >= THOUGHT_AUTO_EXPAND_BATCH_LIMIT) {
        if (!isTriggerUserCollapsed(trigger)) {
          needsCascadeRecheck = true;
        }
        continue;
      }
      if (tryAutoExpandThoughtTrigger(trigger, rootDoc, settings)) {
        expandedInBatch += 1;
        // 外层（已工作 / 工具分组）刚展开后，内层思考块可能异步渲染挂载，安排一次级联补检
        if (getCollapsibleTriggerTier(trigger) < 3) {
          needsCascadeRecheck = true;
        }
      }
    }
    if (needsCascadeRecheck) {
      scheduleAutoExpandRecheck(rootDoc, settings, 40);
    }
  }

  // 2) 对所有当前已展开的「思考了」区块执行中文翻译与对照渲染
  const thoughtTriggers = Array.from(rootDoc.querySelectorAll(THOUGHT_TRIGGER_SEL));
  const currentExpandedPanels = new Set();

  for (const trigger of thoughtTriggers) {
    const expanded = trigger?.getAttribute?.('aria-expanded') === 'true';
    const contentEl = trigger?.nextElementSibling;
    if (!contentEl) continue;
    if (!expanded) {
      if (thoughtPanelStates.has(contentEl)) {
        cleanupPanelState(contentEl, false);
      }
      continue;
    }
    if (!translationEnabled) continue;
    currentExpandedPanels.add(contentEl);
    processExpandedThoughtPanel(rootDoc, trigger, contentEl, globalMode);
  }

  // 清理已从 DOM 卸载或已折叠的观察器，防止虚拟滚动内存泄漏
  for (const panel of Array.from(activeObservedPanels)) {
    if (!panel.isConnected || !currentExpandedPanels.has(panel)) {
      cleanupPanelState(panel, !panel.isConnected);
    }
  }
}

/**
 * 彻底卸载所有注入的思考翻译译文区、观察器与样式表。
 *
 * @param {Document} [rootDoc]
 */
export function disposeThoughtTranslationsInViewport(
  rootDoc = typeof document !== 'undefined' ? document : null
) {
  if (rootDoc && pendingAutoExpandRecheckTimers.has(rootDoc)) {
    clearTimeout(pendingAutoExpandRecheckTimers.get(rootDoc));
    pendingAutoExpandRecheckTimers.delete(rootDoc);
  }
  removeDocInteractionListeners(rootDoc);
  for (const panel of Array.from(activeObservedPanels)) {
    cleanupPanelState(panel, true);
  }
  if (rootDoc?.querySelectorAll) {
    for (const el of Array.from(rootDoc.querySelectorAll(`[data-wm-thought-bilingual], [data-wm-thought-zh-only]`))) {
      el.removeAttribute?.('data-wm-thought-bilingual');
      el.removeAttribute?.('data-wm-thought-zh-only');
    }
    for (const box of Array.from(rootDoc.querySelectorAll(`section[${THOUGHT_ZH_ATTR}="1"]`))) {
      box.remove?.();
    }
  }
  removeThoughtZhStyles(rootDoc);
}
