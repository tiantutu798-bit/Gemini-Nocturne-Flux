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

    // 校验译文字体样式严格匹配正文原装字体 (SF Pro + PingFang SC, 16px, line-height 1.7, #F2F2F5)
    const injectedStyle = mockDoc.getElementById('ag-usage-monitor-thought-zh-styles')?.textContent || '';
    assert.ok(injectedStyle.includes('"SF Pro Text"') && injectedStyle.includes('"PingFang SC"'));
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
