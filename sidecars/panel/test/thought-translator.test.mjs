import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearThoughtTranslationRuntimeCache,
  hashThoughtText,
  protectThoughtTechnicalTokens,
  restoreThoughtTechnicalTokens,
  shouldTranslateThoughtText,
  translateThoughtSegments,
} from '../backend/thought-translator.mjs';
import { BRIDGE_API_PATHS } from '../shared/window-bridge-protocol.mjs';
import {
  DEFAULT_SETTINGS_SCHEMA,
  normalizeFullSettings,
} from '../backend/settings-schema.mjs';
import {
  clearThoughtAutoExpandMemory,
  clearThoughtClientTranslationCache,
  disposeThoughtTranslationsInViewport,
  extractThoughtParagraphs,
  isKeepExpandedCollapsibleTrigger,
  shouldTranslateThoughtClient,
  syncThoughtTranslationsInViewport,
} from '../src/components/widgets/ThoughtTranslatorWidget.js';
import { createMockDom } from './mock-dom.mjs';
import { backendHarness } from './backend-harness.mjs';

test('Thought translation language detection and technical token protection', () => {
  assert.equal(
    shouldTranslateThoughtText(
      'User preference centers on the cosmic starlight and optical atmospheric limb options.'
    ),
    true
  );
  assert.equal(
    shouldTranslateThoughtText(
      '我们已经排查出 `WindowOverlayShell.js` 中的 GPU 合成层频闪根因，准备修复。'
    ),
    false
  );
  assert.equal(shouldTranslateThoughtText('你好世界'), false);
  assert.equal(shouldTranslateThoughtText('12345'), false);
  assert.equal(
    shouldTranslateThoughtClient(
      'Initial plan for a 2x2 grid variant seemed sufficient, but standard uniform layouts risk flattening.'
    ),
    true
  );
  assert.equal(
    shouldTranslateThoughtClient('这个公式里的 `alpha` 和 `beta` 已经验证完毕。'),
    false
  );

  const src =
    'Inspect `[data-testid="thinking-collapsible-trigger"]` and `overlay.css` at https://example.com/docs.';
  const { masked, tokens } = protectThoughtTechnicalTokens(src);
  assert.equal(tokens.length, 3);
  assert.equal(masked.includes('overlay.css'), false);
  assert.equal(masked.includes('AGCODE0X'), true);
  assert.equal(
    restoreThoughtTechnicalTokens('检查 AGCODE0X 和 agcode 1 x，参考 AGCODE2X。', tokens),
    '检查 `[data-testid="thinking-collapsible-trigger"]` 和 `overlay.css`，参考 https://example.com/docs。'
  );
  assert.equal(hashThoughtText('hello'), hashThoughtText('hello'));
  assert.notEqual(hashThoughtText('hello'), hashThoughtText('hello!'));
});

test('Backend translateThoughtSegments caches, deduplicates concurrent calls, skips Chinese, and supports forceRefresh', async () => {
  clearThoughtTranslationRuntimeCache();
  let fetchCalls = 0;
  const mockFetch = async (url, init) => {
    fetchCalls += 1;
    let query = '';
    if (init?.method === 'POST' && typeof init.body === 'string') {
      query = new URLSearchParams(init.body).get('q') || '';
    } else {
      query = new URL(url).searchParams.get('q') || '';
    }
    return {
      ok: true,
      status: 200,
      json: async () => [[[`译文:${query}`, query, null, null, 3]], null, 'en'],
    };
  };

  const p1 = 'User preference centers on `cosmic.css` starlight options.';
  const p2 = '这一段已经是中文思考过程，不需要再次翻译。';

  // 1) 首次批量翻译：英文段落走 mockFetch 且保护代码，中文段落自动跳过
  const res1 = await translateThoughtSegments(
    { segments: [p1, p2], targetLang: 'zh-CN' },
    { fetchFn: mockFetch, persist: false }
  );
  assert.equal(res1.ok, true);
  assert.equal(res1.items.length, 2);
  assert.equal(res1.items[0].skipped, false);
  assert.equal(res1.items[0].cached, false);
  assert.equal(res1.items[0].translated, `译文:${p1}`);
  assert.equal(res1.items[1].skipped, true);
  assert.equal(res1.items[1].translated, p2);
  assert.equal(fetchCalls, 1);

  // 2) 再次请求同一文本：100% 命中 LRU 缓存，不发外网请求
  const res2 = await translateThoughtSegments(
    { segments: [p1], targetLang: 'zh-CN' },
    { fetchFn: mockFetch, persist: false }
  );
  assert.equal(res2.items[0].cached, true);
  assert.equal(res2.items[0].translated, `译文:${p1}`);
  assert.equal(fetchCalls, 1);

  // 3) forceRefresh=true 时绕过缓存重新翻译
  const res3 = await translateThoughtSegments(
    { segments: [p1], targetLang: 'zh-CN', forceRefresh: true },
    { fetchFn: mockFetch, persist: false }
  );
  assert.equal(res3.items[0].cached, false);
  assert.equal(fetchCalls, 2);

  clearThoughtTranslationRuntimeCache();
});

test('Bridge protocol allowlist and settings schema defaults support thinking zh_only translation and keep-expanded', () => {
  assert.equal(BRIDGE_API_PATHS.includes('/api/translate-thought'), true);
  assert.equal(DEFAULT_SETTINGS_SCHEMA.enableThoughtTranslation, true);
  assert.equal(DEFAULT_SETTINGS_SCHEMA.thoughtTranslationMode, 'zh_only');
  assert.equal(DEFAULT_SETTINGS_SCHEMA.keepThinkingExpanded, true);

  const normDefault = normalizeFullSettings({});
  assert.equal(normDefault.enableThoughtTranslation, true);
  assert.equal(normDefault.thoughtTranslationMode, 'zh_only');
  assert.equal(normDefault.keepThinkingExpanded, true);

  const normCustom = normalizeFullSettings({
    enableThoughtTranslation: false,
    thoughtTranslationMode: 'bilingual',
    keepThinkingExpanded: false,
  });
  assert.equal(normCustom.enableThoughtTranslation, false);
  assert.equal(normCustom.thoughtTranslationMode, 'bilingual');
  assert.equal(normCustom.keepThinkingExpanded, false);

  const harness = backendHarness({});
  const def = harness.loadSettings();
  assert.equal(def.enableThoughtTranslation, true);
  assert.equal(def.thoughtTranslationMode, 'zh_only');
  assert.equal(def.keepThinkingExpanded, true);
});

test('ThoughtTranslatorWidget defaults to zh_only with response typography, auto-expands until user manually closes, and cleans up', async () => {
  clearThoughtClientTranslationCache();
  clearThoughtAutoExpandMemory();
  const { document: mockDoc } = createMockDom();
  const prevMutationObserver = globalThis.MutationObserver;
  globalThis.MutationObserver = undefined;

  try {
    // 1) 构造一个展开的英文多段思考块
    const wrap1 = mockDoc.createElement('div');
    const trig1 = mockDoc.createElement('button');
    trig1.setAttribute('data-testid', 'thinking-collapsible-trigger');
    trig1.setAttribute('aria-expanded', 'true');
    trig1.textContent = '思考了 16 秒';

    const content1 = mockDoc.createElement('div');
    const innerMd1 = mockDoc.createElement('div');
    const p1 = mockDoc.createElement('p');
    p1.textContent = 'User preference centers on the cosmic starlight and optical atmospheric limb options.';
    const p2 = mockDoc.createElement('p');
    const txtBefore = mockDoc.createTextNode('Check ');
    const codeNode = mockDoc.createElement('code');
    codeNode.textContent = 'overlay.css';
    const txtAfter = mockDoc.createTextNode(' for the Rayleigh scattering gradient.');
    p2.appendChild(txtBefore);
    p2.appendChild(codeNode);
    p2.appendChild(txtAfter);
    innerMd1.appendChild(p1);
    innerMd1.appendChild(p2);
    content1.appendChild(innerMd1);
    wrap1.appendChild(trig1);
    wrap1.appendChild(content1);
    mockDoc.body.appendChild(wrap1);

    // 2) 构造一个默认折叠的英文思考块（开启 keepThinkingExpanded 时会自动点击展开，且仅在用户手动点关闭后才保持折叠）
    const wrapAuto = mockDoc.createElement('div');
    const trigAuto = mockDoc.createElement('button');
    trigAuto.setAttribute('data-testid', 'thinking-collapsible-trigger');
    trigAuto.setAttribute('aria-expanded', 'false');
    trigAuto.textContent = '思考了 5 秒';
    let autoTriggerClicks = 0;
    const contentAuto = mockDoc.createElement('div');
    const pAuto = mockDoc.createElement('p');
    pAuto.textContent = 'This thought auto-expands by default unless manually closed.';
    contentAuto.appendChild(pAuto);
    trigAuto.click = () => {
      autoTriggerClicks += 1;
      const next = trigAuto.getAttribute('aria-expanded') === 'true' ? 'false' : 'true';
      trigAuto.setAttribute('aria-expanded', next);
    };
    wrapAuto.appendChild(trigAuto);
    wrapAuto.appendChild(contentAuto);
    mockDoc.body.appendChild(wrapAuto);

    // 3) 构造一个展开的中文思考块（自动跳过，不挂载译文框）
    const wrapZh = mockDoc.createElement('div');
    const trigZh = mockDoc.createElement('button');
    trigZh.setAttribute('data-testid', 'thinking-collapsible-trigger');
    trigZh.setAttribute('aria-expanded', 'true');
    trigZh.textContent = '思考了 3 秒';
    const contentZh = mockDoc.createElement('div');
    const pZh = mockDoc.createElement('p');
    pZh.textContent = '用户希望在思考内容下方增加中英文对照译文，不需要重复翻译中文。';
    contentZh.appendChild(pZh);
    wrapZh.appendChild(trigZh);
    wrapZh.appendChild(contentZh);
    mockDoc.body.appendChild(wrapZh);

    // 校验段落提取结果保留行内代码反引号
    assert.deepEqual(extractThoughtParagraphs(content1), [
      'User preference centers on the cosmic starlight and optical atmospheric limb options.',
      'Check `overlay.css` for the Rayleigh scattering gradient.',
    ]);

    const calls = [];
    const mockTranslateFn = async (payload) => {
      calls.push(payload);
      return {
        ok: true,
        targetLang: payload.targetLang,
        items: payload.segments.map((seg) => ({
          text: seg,
          translated: seg.includes('overlay.css')
            ? '检查 `overlay.css` 中的瑞利散射渐变。'
            : seg.includes('auto-expands')
              ? '此思考默认保持展开，除非手动关闭。'
              : '用户偏好集中在宇宙星光与光学大气边缘方案。',
          skipped: false,
          cached: false,
          error: null,
        })),
      };
    };

    // 默认模式：zh_only + keepThinkingExpanded: true
    syncThoughtTranslationsInViewport({
      rootDoc: mockDoc,
      settings: {
        enableThoughtTranslation: true,
        thoughtTranslationMode: 'zh_only',
        keepThinkingExpanded: true,
      },
      translateFn: mockTranslateFn,
    });

    await new Promise((r) => setTimeout(r, 20));

    // 默认折叠的思考块被自动点开 1 次并成功渲染译文
    assert.equal(autoTriggerClicks, 1);
    assert.equal(trigAuto.getAttribute('aria-expanded'), 'true');
    assert.equal(calls.length, 2);

    // 默认仅看中文（隐藏原英文），且不修改原英文节点内容
    assert.equal(
      p1.textContent,
      'User preference centers on the cosmic starlight and optical atmospheric limb options.'
    );
    assert.equal(content1.getAttribute('data-wm-thought-zh-only'), '1');
    assert.equal(content1.getAttribute('data-wm-thought-bilingual'), null);

    // 校验译文字体样式统一匹配全 App 宋体衬线字体 (Songti SC, 16px, line-height 1.7, #F2F2F5)
    const injectedStyle = mockDoc.getElementById('ag-usage-monitor-thought-zh-styles')?.textContent || '';
    assert.ok(injectedStyle.includes('"Songti SC"') && injectedStyle.includes('"STSong"'));
    assert.ok(injectedStyle.includes('font-size: 16px !important;'));
    assert.ok(injectedStyle.includes('line-height: 1.7 !important;'));
    assert.ok(injectedStyle.includes('letter-spacing: 0.005em !important;'));
    assert.ok(injectedStyle.includes('color: var(--foreground, #F2F2F5) !important;'));

    const box = content1.querySelector('section[data-ag-thought-zh="1"]');
    assert.ok(box, 'Expanded English thought must mount translation box');
    assert.equal(box.getAttribute('data-ag-owned'), '1');
    assert.equal(content1.lastElementChild, box);
    assert.equal(box.getAttribute('data-state'), 'ready');

    const zhParas = box.querySelectorAll('p.wm-thought-zh-p');
    assert.equal(zhParas.length, 2);
    assert.equal(zhParas[0].textContent, '用户偏好集中在宇宙星光与光学大气边缘方案。');
    assert.equal(zhParas[1].querySelector('code.wm-thought-zh-code')?.textContent, 'overlay.css');

    // 中文思考块不挂载译文区
    assert.equal(contentZh.querySelector('section[data-ag-thought-zh="1"]'), null);

    // 模拟思考完成时宿主 React 自动将 trigAuto 合上（无用户点击）：下一次同步应自动重新展开！
    trigAuto.setAttribute('aria-expanded', 'false');
    syncThoughtTranslationsInViewport({
      rootDoc: mockDoc,
      settings: {
        enableThoughtTranslation: true,
        thoughtTranslationMode: 'zh_only',
        keepThinkingExpanded: true,
      },
      translateFn: mockTranslateFn,
    });
    assert.equal(trigAuto.getAttribute('aria-expanded'), 'true', 'Host auto-collapse after thinking finishes must be re-expanded');
    assert.equal(autoTriggerClicks, 2);

    // 模拟用户亲手点击 trigAuto 关闭：应记住手动关闭，之后同步绝对不再自动弹开！
    mockDoc.dispatchEvent({ type: 'click', target: trigAuto });
    trigAuto.setAttribute('aria-expanded', 'false');
    syncThoughtTranslationsInViewport({
      rootDoc: mockDoc,
      settings: {
        enableThoughtTranslation: true,
        thoughtTranslationMode: 'zh_only',
        keepThinkingExpanded: true,
      },
      translateFn: mockTranslateFn,
    });
    assert.equal(trigAuto.getAttribute('aria-expanded'), 'false', 'Manually collapsed thought must stay closed');
    assert.equal(autoTriggerClicks, 2);

    // 模拟用户再次亲手点开 trigAuto：清除手动关闭记忆
    mockDoc.dispatchEvent({ type: 'click', target: trigAuto });
    trigAuto.setAttribute('aria-expanded', 'true');
    syncThoughtTranslationsInViewport({
      rootDoc: mockDoc,
      settings: {
        enableThoughtTranslation: true,
        thoughtTranslationMode: 'zh_only',
        keepThinkingExpanded: true,
      },
      translateFn: mockTranslateFn,
    });
    assert.equal(trigAuto.getAttribute('aria-expanded'), 'true');

    // 二次同步（命中缓存）：不重复发翻译请求
    assert.equal(calls.length, 2);

    // 单条点击「显示原文」切换按钮：无损切到中英对照，再点切回仅看中文
    const modeBtn = box.querySelector('button.wm-thought-zh-mode-btn');
    assert.ok(modeBtn);
    modeBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
    assert.equal(content1.getAttribute('data-wm-thought-zh-only'), null);
    assert.equal(content1.getAttribute('data-wm-thought-bilingual'), '1');
    modeBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
    assert.equal(content1.getAttribute('data-wm-thought-zh-only'), '1');

    // 同时关闭翻译与保持展开后彻底卸载译文区与样式表
    syncThoughtTranslationsInViewport({
      rootDoc: mockDoc,
      settings: {
        enableThoughtTranslation: false,
        thoughtTranslationMode: 'zh_only',
        keepThinkingExpanded: false,
      },
      translateFn: mockTranslateFn,
    });
    assert.equal(content1.querySelector('section[data-ag-thought-zh="1"]'), null);
    assert.equal(mockDoc.getElementById('ag-usage-monitor-thought-zh-styles'), null);
  } finally {
    disposeThoughtTranslationsInViewport(mockDoc);
    clearThoughtClientTranslationCache();
    clearThoughtAutoExpandMemory();
    globalThis.MutationObserver = prevMutationObserver;
  }
});

test('Three-tier auto-expand cascades Worked-For -> Explored/Tool Group -> Thinking without touching command rows or popovers', async () => {
  clearThoughtClientTranslationCache();
  clearThoughtAutoExpandMemory();
  const { document: mockDoc } = createMockDom();
  const prevMutationObserver = globalThis.MutationObserver;
  globalThis.MutationObserver = undefined;

  try {
    // 模拟真实 Antigravity 2.43+ 外层布局：sidebar-split 包裹左侧会话列表栏 + 右侧对话主视口
    const sidebarSplit = mockDoc.createElement('div');
    sidebarSplit.setAttribute('data-testid', 'sidebar-split');
    const leftSidebar = mockDoc.createElement('div');
    leftSidebar.setAttribute('data-testid', 'conversation-list-sidebar');
    let sidebarBtnClicks = 0;
    const sidebarProjectBtn = mockDoc.createElement('button');
    sidebarProjectBtn.className = 'w-full text-left';
    sidebarProjectBtn.setAttribute('aria-expanded', 'false');
    sidebarProjectBtn.textContent = 'PGT-4D重建实验';
    sidebarProjectBtn.click = () => { sidebarBtnClicks += 1; };
    leftSidebar.appendChild(sidebarProjectBtn);
    sidebarSplit.appendChild(leftSidebar);

    const convView = mockDoc.createElement('div');
    convView.setAttribute('data-testid', 'conversation-view');
    convView.setAttribute('data-cascade-id', 'conv-3tier');
    const viewport = mockDoc.createElement('div');
    viewport.setAttribute('data-testid', 'autoscroll-viewport');
    convView.appendChild(viewport);
    sidebarSplit.appendChild(convView);
    mockDoc.body.appendChild(sidebarSplit);

    // Level 3: 嵌套在第二级内部的「思考了 12 秒」（折叠）
    const thoughtWrap = mockDoc.createElement('div');
    const trigL3 = mockDoc.createElement('button');
    trigL3.setAttribute('data-testid', 'thinking-collapsible-trigger');
    trigL3.setAttribute('aria-expanded', 'false');
    trigL3.textContent = '思考了 12 秒';
    const contentL3 = mockDoc.createElement('div');
    const pL3 = mockDoc.createElement('p');
    pL3.textContent = 'We should audit every pipeline step before modifying the reconstruction graph.';
    contentL3.appendChild(pL3);
    trigL3.click = () => {
      const next = trigL3.getAttribute('aria-expanded') === 'true' ? 'false' : 'true';
      trigL3.setAttribute('aria-expanded', next);
      if (next === 'true' && !contentL3.parentNode) thoughtWrap.appendChild(contentL3);
      if (next === 'false' && contentL3.parentNode) contentL3.remove();
    };
    thoughtWrap.appendChild(trigL3);

    // 干扰项 1：单条命令执行行（div[role="button"]，绝对不能自动点开）
    let cmdRowClicks = 0;
    const cmdRow = mockDoc.createElement('div');
    cmdRow.setAttribute('role', 'button');
    cmdRow.setAttribute('aria-expanded', 'false');
    cmdRow.textContent = '已执行 inspect TJR-M5-Validation 3DGS codebase';
    cmdRow.click = () => { cmdRowClicks += 1; };

    // Level 2: 无 data-testid 的「Explored files, ran commands」（折叠）
    const groupWrap1 = mockDoc.createElement('div');
    const trigL2A = mockDoc.createElement('button');
    trigL2A.className = 'group flex items-center gap-1 text-left text-base px-2 min-h-8 py-1 rounded-lg w-full';
    trigL2A.setAttribute('aria-expanded', 'false');
    trigL2A.textContent = 'Explored files, ran commands';
    const contentL2A = mockDoc.createElement('div');
    contentL2A.appendChild(thoughtWrap);
    contentL2A.appendChild(cmdRow);
    trigL2A.click = () => {
      const next = trigL2A.getAttribute('aria-expanded') === 'true' ? 'false' : 'true';
      trigL2A.setAttribute('aria-expanded', next);
      if (next === 'true' && !contentL2A.parentNode) groupWrap1.appendChild(contentL2A);
      if (next === 'false' && contentL2A.parentNode) contentL2A.remove();
    };
    groupWrap1.appendChild(trigL2A);

    // 同名第二条 Level 2（验证手动关掉第一条不会误伤同名第二条）
    const groupWrap2 = mockDoc.createElement('div');
    const trigL2B = mockDoc.createElement('button');
    trigL2B.className = 'group flex items-center gap-1 text-left text-base px-2 min-h-8 py-1 rounded-lg w-full';
    trigL2B.setAttribute('aria-expanded', 'false');
    trigL2B.textContent = 'Explored files, ran commands';
    trigL2B.click = () => {
      const next = trigL2B.getAttribute('aria-expanded') === 'true' ? 'false' : 'true';
      trigL2B.setAttribute('aria-expanded', next);
    };
    groupWrap2.appendChild(trigL2B);

    // Level 2C：真实 2.43+ 带显式 data-testid="tool-group-collapsible" 的步骤分组
    const groupWrap3 = mockDoc.createElement('div');
    const trigL2C = mockDoc.createElement('button');
    trigL2C.setAttribute('data-testid', 'tool-group-collapsible');
    trigL2C.className = 'group flex items-center gap-1 text-left text-base px-2 min-h-8 py-1 rounded-lg w-full';
    trigL2C.setAttribute('aria-expanded', 'false');
    trigL2C.textContent = 'Ran command, edited file';
    trigL2C.click = () => {
      const next = trigL2C.getAttribute('aria-expanded') === 'true' ? 'false' : 'true';
      trigL2C.setAttribute('aria-expanded', next);
    };
    groupWrap3.appendChild(trigL2C);

    // 干扰项 4：system-message-row 中的后台任务完成通知卡片（无 data-testid 但不可误展开）
    let sysNoticeClicks = 0;
    const sysRow = mockDoc.createElement('div');
    sysRow.setAttribute('data-testid', 'system-message-row');
    const sysNoticeBtn = mockDoc.createElement('button');
    sysNoticeBtn.className = 'group flex items-center gap-1 text-left text-base px-2 min-h-8 py-1 rounded-lg w-full';
    sysNoticeBtn.setAttribute('aria-expanded', 'false');
    sysNoticeBtn.textContent = 'Benchmark real P01 plant rendering speed finished';
    sysNoticeBtn.click = () => { sysNoticeClicks += 1; };
    sysRow.appendChild(sysNoticeBtn);

    // Level 1: 「已工作 3m」（初始折叠，点击后才把内部 div 挂载到 DOM）
    const workedWrap = mockDoc.createElement('div');
    const trigL1 = mockDoc.createElement('button');
    trigL1.setAttribute('data-testid', 'worked-for-collapsible');
    trigL1.setAttribute('aria-expanded', 'false');
    trigL1.textContent = '已工作 3m';
    const contentL1 = mockDoc.createElement('div');
    contentL1.appendChild(groupWrap1);
    contentL1.appendChild(groupWrap2);
    contentL1.appendChild(groupWrap3);
    contentL1.appendChild(sysRow);
    trigL1.click = () => {
      const next = trigL1.getAttribute('aria-expanded') === 'true' ? 'false' : 'true';
      trigL1.setAttribute('aria-expanded', next);
      if (next === 'true' && !contentL1.parentNode) workedWrap.appendChild(contentL1);
      if (next === 'false' && contentL1.parentNode) contentL1.remove();
    };
    workedWrap.appendChild(trigL1);
    viewport.appendChild(workedWrap);

    // 干扰项 2：Fork 弹窗图标按钮（button.agy-button[aria-haspopup="dialog"]）
    let forkClicks = 0;
    const forkBtn = mockDoc.createElement('button');
    forkBtn.className = 'agy-button agy-button-icon';
    forkBtn.setAttribute('aria-haspopup', 'dialog');
    forkBtn.setAttribute('aria-expanded', 'false');
    forkBtn.click = () => { forkClicks += 1; };
    viewport.appendChild(forkBtn);

    // 干扰项 3：输入框内模型选择器按钮
    let modelBtnClicks = 0;
    const inputBox = mockDoc.createElement('div');
    inputBox.setAttribute('data-testid', 'agent-input-box');
    const modelBtn = mockDoc.createElement('button');
    modelBtn.setAttribute('data-testid', 'model-selector-trigger');
    modelBtn.setAttribute('aria-expanded', 'false');
    modelBtn.textContent = 'Gemini Neon 极高';
    modelBtn.click = () => { modelBtnClicks += 1; };
    inputBox.appendChild(modelBtn);
    convView.appendChild(inputBox);

    assert.equal(isKeepExpandedCollapsibleTrigger(trigL1), true);
    assert.equal(isKeepExpandedCollapsibleTrigger(trigL2C), true);
    assert.equal(isKeepExpandedCollapsibleTrigger(cmdRow), false);
    assert.equal(isKeepExpandedCollapsibleTrigger(forkBtn), false);
    assert.equal(isKeepExpandedCollapsibleTrigger(modelBtn), false);
    assert.equal(isKeepExpandedCollapsibleTrigger(sidebarProjectBtn), false);
    assert.equal(isKeepExpandedCollapsibleTrigger(sysNoticeBtn), false);

    const mockTranslateFn = async (payload) => ({
      ok: true,
      targetLang: payload.targetLang,
      items: payload.segments.map((seg) => ({
        text: seg,
        translated: '在修改重建管线前，我们应先审查每一步流程。',
        skipped: false,
        cached: false,
        error: null,
      })),
    });

    const settings = {
      enableThoughtTranslation: true,
      thoughtTranslationMode: 'zh_only',
      keepThinkingExpanded: true,
    };

    // 触发一次同步，等待级联定时器自动把 Level 1 -> Level 2 -> Level 3 全部铺开并译出中文
    syncThoughtTranslationsInViewport({ rootDoc: mockDoc, settings, translateFn: mockTranslateFn });
    await new Promise((r) => setTimeout(r, 150));

    assert.equal(trigL1.getAttribute('aria-expanded'), 'true', 'Level 1 (worked-for) must auto-expand');
    assert.equal(trigL2A.getAttribute('aria-expanded'), 'true', 'Level 2 (Explored group A) must auto-expand');
    assert.equal(trigL2B.getAttribute('aria-expanded'), 'true', 'Level 2 (Explored group B) must auto-expand');
    assert.equal(trigL2C.getAttribute('aria-expanded'), 'true', 'Level 2 (tool-group-collapsible) must auto-expand');
    assert.equal(trigL3.getAttribute('aria-expanded'), 'true', 'Level 3 (thinking) inside Level 2 must auto-expand');
    assert.equal(cmdRowClicks, 0, 'Command execution row div[role="button"] must NEVER be auto-expanded');
    assert.equal(forkClicks, 0, 'Fork dialog icon button must NEVER be auto-expanded');
    assert.equal(modelBtnClicks, 0, 'Composer model selector trigger must NEVER be auto-expanded');
    assert.equal(sidebarBtnClicks, 0, 'Left sidebar project button must NEVER be auto-expanded');
    assert.equal(sysNoticeClicks, 0, 'Background task finished system-message-row button must NEVER be auto-expanded');

    const zhBox = contentL3.querySelector('section[data-ag-thought-zh="1"]');
    assert.ok(zhBox, 'Nested Level 3 thinking block must render Chinese translation automatically');
    assert.equal(zhBox.querySelector('p.wm-thought-zh-p')?.textContent, '在修改重建管线前，我们应先审查每一步流程。');

    // 用户手动点击关闭 Level 2A：只保持 2A 关闭，不误伤同名 2B
    mockDoc.dispatchEvent({ type: 'click', target: trigL2A });
    trigL2A.setAttribute('aria-expanded', 'false');
    trigL2B.setAttribute('aria-expanded', 'false'); // 模拟宿主自动合上 2B
    syncThoughtTranslationsInViewport({ rootDoc: mockDoc, settings, translateFn: mockTranslateFn });
    assert.equal(trigL2A.getAttribute('aria-expanded'), 'false', 'Manually closed Level 2A must stay closed');
    assert.equal(trigL2B.getAttribute('aria-expanded'), 'true', 'Unclosed same-title Level 2B must still auto-expand');

    // 用户手动点击关闭 Level 1（已工作 3m）：之后同步不再自动弹开
    mockDoc.dispatchEvent({ type: 'click', target: trigL1 });
    trigL1.setAttribute('aria-expanded', 'false');
    syncThoughtTranslationsInViewport({ rootDoc: mockDoc, settings, translateFn: mockTranslateFn });
    assert.equal(trigL1.getAttribute('aria-expanded'), 'false', 'Manually closed Level 1 must stay closed');
  } finally {
    disposeThoughtTranslationsInViewport(mockDoc);
    clearThoughtClientTranslationCache();
    clearThoughtAutoExpandMemory();
    globalThis.MutationObserver = prevMutationObserver;
  }
});
