// Nocturne Flux (墨曜流光) — 专属极简外观设置面板
// Original companion settings UI for Nocturne Flux (GPL-3.0-only), created 2026-12-08.
// Derived from & compatible with RMvdesi/obsidian-prism runtime hooks.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.__nfSettingsPanel = factory();
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const PANEL_ID = 'nf-flux-settings-sec';
  const STYLE_ID = 'nf-flux-settings-css';

  const CONTROLS = [
    {
      group: '深空黑曜 · 质感与排版',
      items: [
        {
          key: 'accentTone',
          title: '强调色倾向',
          desc: '调节高亮按钮、焦点环与流光主色相',
          type: 'select',
          options: [
            ['follow', '跟随模型'],
            ['cobalt', '钴蓝'],
            ['iris', '鸢尾紫'],
            ['amber', '琥珀金'],
            ['mono', '极简单色'],
          ],
        },
        {
          key: 'cornerStyle',
          title: '界面圆角风格',
          desc: '统一调节输入框、卡片与浮层的几何曲率',
          type: 'select',
          options: [
            ['sharp', '利落锐角'],
            ['balanced', '均衡标准'],
            ['soft', '柔和圆润'],
          ],
        },
        {
          key: 'codeFont',
          title: '代码等宽字体',
          desc: '设置代码块、行内代码与终端片段的首选字体栈',
          type: 'select',
          options: [
            ['default', '系统默认'],
            ['sfmono', 'SF Mono / Consolas'],
            ['jetbrains', 'JetBrains Mono'],
            ['cascadia', 'Cascadia Code'],
          ],
        },
        {
          key: 'codeLigatures',
          title: '代码编程连字',
          desc: '在代码块中启用 =>、!==、>= 等连字渲染',
          type: 'bool',
        },
        {
          key: 'ambientIntensity',
          title: '环境氛围光浓度',
          desc: '控制背景极光与边框折射光晕的不透明度比例',
          type: 'select',
          options: [
            ['0', '关闭 (0%)'],
            ['35', '微光 (35%)'],
            ['70', '柔和 (70%)'],
            ['100', '标准 (100%)'],
          ],
        },
      ],
    },
    {
      group: '流光、极光与细腻微动效',
      items: [
        {
          key: 'motionLevel',
          title: '阻尼弹簧与水墨吐字档位',
          desc: '控制阻尼弹簧、水墨流式吐字淡入与微动态图标丰富度',
          type: 'select',
          options: [
            ['ultra', '完整'],
            ['standard', '标准'],
            ['subtle', '克制'],
            ['off', '关闭'],
          ],
        },
        {
          key: 'targetFps',
          title: '流光目标刷新帧率',
          desc: '边框流光、波纹与水晶条活跃帧率上限（空闲自动休眠）',
          type: 'select',
          options: [
            ['60', '60 FPS'],
            ['120', '120 FPS'],
            ['180', '180 FPS'],
            ['native', '原生满帧'],
          ],
        },
        {
          key: 'homeRipple',
          title: '首页极夜北极光丝幕',
          desc: '在首页铺设冷冽深空北极光丝幕与极简边缘微星（无点击水波纹）',
          type: 'bool',
        },
        {
          key: 'homeGlow',
          title: '首页底部光晕',
          desc: '控制首页底部的冷调环境氛围辉光',
          type: 'bool',
        },
        {
          key: 'convRipple',
          title: '对话页极夜北极光丝幕',
          desc: '在对话页铺设极夜北极光丝幕并控制通透浓度',
          type: 'select',
          options: [
            ['off', '关闭'],
            ['subtle', '标准'],
            ['medium', '丰润'],
            ['full', '鲜明'],
          ],
        },
        {
          key: 'darkAuraStyle',
          title: '深色底部柔雾色相',
          desc: '切换对话页底部 88% 纯柔雾极光的色彩流向（无斜点网格）',
          type: 'select',
          options: [
            ['prism', '冰蓝幽靛柔雾'],
            ['neon', '幽邃极光柔雾'],
          ],
        },
        {
          key: 'darkAura',
          title: '深色极光浓度',
          desc: '调节深色模式下对话页底部极光的亮度与范围',
          type: 'select',
          options: [
            ['subtle', '静谧'],
            ['balanced', '均衡'],
            ['vivid', '绚丽'],
          ],
        },
        {
          key: 'smoothCaret',
          title: '平滑打字光标',
          desc: '启用输入框光标丝滑位移过渡',
          type: 'bool',
        },
        {
          key: 'scrollBottomMotion',
          title: '回到底部高速惯性滚落',
          desc: '点击回到底部按钮时高速滑落并贴底柔刹（滚轮即刻打断）',
          type: 'select',
          options: [
            ['smooth', '高速惯性'],
            ['instant', '原生瞬移'],
          ],
        },
      ],
    },
    {
      group: '气泡、图标与局部色彩统一',
      items: [
        {
          key: 'logoInk',
          title: '模型星标与问候标志着色',
          desc: '设置首页问候星标与棱镜徽标的色彩倾向',
          type: 'select',
          options: [
            ['accent', '主题强调色'],
            ['foreground', '纯白前景色'],
          ],
        },
        {
          key: 'userBubbleStyle',
          title: '用户消息气泡光学质感',
          desc: '为用户消息气泡启用棱镜或极光表面材质',
          type: 'select',
          options: [
            ['prism', '棱镜切面 (Prism)'],
            ['aura', '极光晕染 (Aura)'],
            ['classic', '经典默认'],
          ],
        },
        {
          key: 'permissionIconTone',
          title: '双色棱镜权限图标',
          desc: '将权限提示图标替换为双色扁平棱镜风格',
          type: 'select',
          options: [
            ['duotone', '开启双色'],
            ['off', '原生图标'],
          ],
        },
        {
          key: 'navRailStyle',
          title: '对话左侧导航刻度尺',
          desc: '将左侧微小圆点升级为苹果风流光刻度尺（隐形大热区、逢 5 里程碑刻度、悬停弹簧伸长与序号提示）',
          type: 'select',
          options: [
            ['ruler', '苹果流光刻度尺'],
            ['native', '原生小圆点'],
          ],
        },
        {
          key: 'sidebarTaskGlow',
          title: '侧栏任务液态玻璃呼吸灯',
          desc: '思考中整行呈现液态蓝玻璃呼吸（保留转圈），结束后定格液态蓝+小蓝点，点击进入已读恢复',
          type: 'select',
          options: [
            ['glass', '通透玻璃蓝'],
            ['vivid', '浓郁宝石蓝'],
            ['off', '关闭'],
          ],
        },
        {
          key: 'workbenchEnhancer',
          title: '扩展面板防闪白与终端美化',
          desc: '向右侧扩展面板同步深空黑曜变量并统一底部终端暗色切面',
          type: 'select',
          options: [
            ['on', '开启'],
            ['off', '关闭'],
          ],
        },
      ],
    },
    {
      group: '推理滑块与切工水晶',
      items: [
        {
          key: 'effortSliderModule',
          title: '推理等级星空滑块 & 切工水晶',
          desc: '在模型菜单内置星空滑块，Orchestrator 自动切换为折射切工水晶条',
          type: 'select',
          options: [
            ['on', '开启'],
            ['auto', '智能兼容'],
            ['off', '关闭'],
          ],
        },
        {
          key: 'effortMemory',
          title: '跨模型记住推理档位',
          desc: '切换模型时自动恢复上次选择的推理档位',
          type: 'select',
          options: [
            ['on', '开启'],
            ['off', '关闭'],
          ],
        },
      ],
    },
  ];

  const CSS_TEXT = `
#${PANEL_ID}{margin-top:16px;border-radius:12px;border:1px solid rgba(218,228,255,.12);background:linear-gradient(180deg,rgba(24,26,34,.92),rgba(15,16,22,.96));box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 10px 28px -12px rgba(0,0,0,.6);overflow:hidden;color:#F2F2F5;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','PingFang SC','Hiragino Sans GB',sans-serif}
#${PANEL_ID} .nf-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;cursor:pointer;user-select:none;background:radial-gradient(90% 120% at 0% 0%,rgba(102,157,246,.14),transparent 65%)}
#${PANEL_ID} .nf-title-wrap{display:flex;flex-direction:column;gap:2px}
#${PANEL_ID} .nf-title{font-size:13px;font-weight:600;letter-spacing:.01em;display:flex;align-items:center;gap:8px}
#${PANEL_ID} .nf-badge{font-size:10px;font-weight:600;padding:1px 6px;border-radius:999px;background:rgba(102,157,246,.18);color:#8AB4F8;border:1px solid rgba(102,157,246,.32)}
#${PANEL_ID} .nf-sub{font-size:11px;color:#8A8A98}
#${PANEL_ID} .nf-chevron{font-size:11px;color:#8A8A98;transition:transform .18s ease}
#${PANEL_ID}[data-open="1"] .nf-chevron{transform:rotate(180deg)}
#${PANEL_ID} .nf-body{display:none;padding:4px 14px 14px;border-top:1px solid rgba(218,228,255,.08)}
#${PANEL_ID}[data-open="1"] .nf-body{display:block}
#${PANEL_ID} .nf-grp{margin-top:12px}
#${PANEL_ID} .nf-grp-title{font-size:11px;font-weight:600;color:#8AB4F8;letter-spacing:.03em;margin-bottom:6px}
#${PANEL_ID} .nf-list{border:1px solid rgba(218,228,255,.08);border-radius:10px;background:rgba(10,11,15,.55);overflow:hidden}
#${PANEL_ID} .nf-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 11px;border-bottom:1px solid rgba(218,228,255,.06)}
#${PANEL_ID} .nf-row:last-child{border-bottom:0}
#${PANEL_ID} .nf-row-meta{display:flex;flex-direction:column;gap:2px;min-width:0}
#${PANEL_ID} .nf-row-title{font-size:12.5px;font-weight:500;color:#F2F2F5}
#${PANEL_ID} .nf-row-desc{font-size:11px;color:#8A8A98;line-height:1.35}
#${PANEL_ID} select.nf-select{background:#181A23;color:#F2F2F5;border:1px solid rgba(218,228,255,.16);border-radius:7px;padding:4px 8px;font-size:12px;outline:none;cursor:pointer;flex-shrink:0}
#${PANEL_ID} select.nf-select:hover,#${PANEL_ID} select.nf-select:focus{border-color:rgba(102,157,246,.6)}
#${PANEL_ID} button.nf-switch{position:relative;width:36px;height:20px;border-radius:999px;border:1px solid rgba(218,228,255,.18);background:#1C1E28;cursor:pointer;flex-shrink:0;transition:background .15s ease,border-color .15s ease;padding:0}
#${PANEL_ID} button.nf-switch[data-on="1"]{background:rgba(102,157,246,.85);border-color:rgba(138,180,248,.9)}
#${PANEL_ID} button.nf-switch::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:999px;background:#FFF;transition:transform .15s ease;box-shadow:0 1px 3px rgba(0,0,0,.45)}
#${PANEL_ID} button.nf-switch[data-on="1"]::after{transform:translateX(16px)}
#${PANEL_ID} .nf-foot{margin-top:12px;padding-top:10px;border-top:1px solid rgba(218,228,255,.07);font-size:10.5px;color:#747786;display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px}
`;

  function ensureStyle(doc) {
    if (!doc || doc.getElementById(STYLE_ID)) return;
    const st = doc.createElement('style');
    st.id = STYLE_ID;
    st.textContent = CSS_TEXT;
    (doc.head || doc.documentElement).appendChild(st);
  }

  function readLiveCfg(win) {
    try {
      const st = win.__agPrism?.getState?.();
      if (st && st.cfg && typeof st.cfg === 'object') return st.cfg;
    } catch {}
    return win.__nfBootCfg || {};
  }

  function applyAndPersist(win, key, value) {
    const patch = { [key]: value };
    try {
      win.__nfBootCfg = { ...(win.__nfBootCfg || {}), ...patch };
    } catch {}
    try {
      win.__agPrism?.sync?.(patch);
    } catch {}
    try {
      if (typeof win.__agPrismSetting === 'function') {
        win.__agPrismSetting(JSON.stringify({ key, value }));
      }
    } catch {}
  }

  const APPEARANCE_TITLES = new Set([
    'Appearance', '外观', '外觀', '外観', '외관', '모양',
    'Apariencia', 'Apparence', 'Darstellung', 'Erscheinungsbild', 'Görünüm',
  ]);

  function findAppearancePanel(doc) {
    if (!doc) return null;
    const h2List = Array.from(doc.querySelectorAll('[role="dialog"] h2') || []);
    const anchor =
      h2List.find((h2) => h2.getAttribute?.('data-prism-anchor') === 'appearance') ||
      doc.querySelector?.('[role="dialog"] [data-prism-anchor="appearance"]') ||
      h2List.find((h2) => APPEARANCE_TITLES.has(String(h2.textContent || '').trim()));
    if (anchor) {
      return anchor.closest('div.p-6') || anchor.parentElement?.parentElement || anchor.parentElement;
    }
    return null;
  }

  function buildPanel(win, doc) {
    const cfg = readLiveCfg(win);
    const root = doc.createElement('section');
    root.id = PANEL_ID;
    root.setAttribute('data-open', '1');

    const head = doc.createElement('div');
    head.className = 'nf-head';
    head.innerHTML =
      '<div class="nf-title-wrap">' +
      '<div class="nf-title"><span>Nocturne Flux · 墨曜流光</span><span class="nf-badge">Obsidian Dark</span></div>' +
      '<div class="nf-sub">深空黑曜光学流光、微动效与推理切工水晶控制中心</div>' +
      '</div>' +
      '<div class="nf-chevron">▼</div>';
    head.addEventListener('click', () => {
      root.setAttribute('data-open', root.getAttribute('data-open') === '1' ? '0' : '1');
    });
    root.appendChild(head);

    const body = doc.createElement('div');
    body.className = 'nf-body';

    for (const grp of CONTROLS) {
      const grpEl = doc.createElement('div');
      grpEl.className = 'nf-grp';
      const titleEl = doc.createElement('div');
      titleEl.className = 'nf-grp-title';
      titleEl.textContent = grp.group;
      grpEl.appendChild(titleEl);

      const listEl = doc.createElement('div');
      listEl.className = 'nf-list';

      for (const item of grp.items) {
        const row = doc.createElement('div');
        row.className = 'nf-row';
        const meta = doc.createElement('div');
        meta.className = 'nf-row-meta';
        const t = doc.createElement('div');
        t.className = 'nf-row-title';
        t.textContent = item.title;
        const d = doc.createElement('div');
        d.className = 'nf-row-desc';
        d.textContent = item.desc;
        meta.appendChild(t);
        meta.appendChild(d);
        row.appendChild(meta);

        const curVal = cfg[item.key];
        if (item.type === 'bool') {
          const btn = doc.createElement('button');
          btn.type = 'button';
          btn.className = 'nf-switch';
          btn.setAttribute('data-on', curVal ? '1' : '0');
          btn.addEventListener('click', () => {
            const next = btn.getAttribute('data-on') !== '1';
            btn.setAttribute('data-on', next ? '1' : '0');
            applyAndPersist(win, item.key, next);
          });
          row.appendChild(btn);
        } else {
          const sel = doc.createElement('select');
          sel.className = 'nf-select';
          for (const [val, label] of item.options) {
            const opt = doc.createElement('option');
            opt.value = val;
            opt.textContent = label;
            if (String(curVal) === String(val)) opt.selected = true;
            sel.appendChild(opt);
          }
          sel.addEventListener('change', () => {
            applyAndPersist(win, item.key, sel.value);
          });
          row.appendChild(sel);
        }
        listEl.appendChild(row);
      }

      grpEl.appendChild(listEl);
      body.appendChild(grpEl);
    }

    const foot = doc.createElement('div');
    foot.className = 'nf-foot';
    foot.innerHTML =
      '<span>Nocturne Flux v1.0.0 · GPL-3.0-only</span>' +
      '<span>Built upon Obsidian Prism (RMvdesi) &amp; upstream MIT contributors</span>';
    body.appendChild(foot);

    root.appendChild(body);
    return root;
  }

  function mount(win, doc) {
    if (!win || !doc) return null;
    ensureStyle(doc);
    let destroyed = false;
    let timer = null;

    const tryInject = () => {
      if (destroyed) return;
      const dialog = doc.querySelector?.('[role="dialog"]');
      const existing = doc.getElementById(PANEL_ID);
      if (!dialog) {
        if (existing) existing.remove();
        return;
      }
      const target = findAppearancePanel(doc);
      if (!target) {
        if (existing) existing.remove();
        return;
      }
      if (existing && target.contains(existing)) return;
      if (existing) existing.remove();
      target.appendChild(buildPanel(win, doc));
    };

    const scheduleInject = () => {
      if (destroyed || timer) return;
      timer = setTimeout(() => {
        timer = null;
        tryInject();
      }, 120);
    };

    const SKIP_STREAM_SEL = '[data-testid="autoscroll-viewport"],[data-testid="conversation-view"],.toast-viewport';
    const obs = typeof MutationObserver === 'function'
      ? new MutationObserver((recs) => {
          if (destroyed) return;
          if (Array.isArray(recs) && recs.length) {
            const relevant = recs.some((r) => {
              const t = r?.target;
              const el = t && (t.nodeType === 1 ? t : t.parentElement);
              if (!el || !el.closest) return true;
              if (el.closest('[role="dialog"]')) return true;
              return !el.closest(SKIP_STREAM_SEL);
            });
            if (!relevant) return;
          }
          scheduleInject();
        })
      : null;
    if (obs && doc.documentElement) {
      obs.observe(doc.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'style', 'data-state', 'aria-hidden'],
      });
    }
    tryInject();

    return {
      sync(nextCfg) {
        try {
          if (nextCfg && typeof nextCfg === 'object') {
            win.__nfBootCfg = { ...(win.__nfBootCfg || {}), ...nextCfg };
          }
        } catch {}
      },
      destroy() {
        destroyed = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        try { obs?.disconnect(); } catch {}
        try { doc.getElementById(PANEL_ID)?.remove(); } catch {}
        try { doc.getElementById(STYLE_ID)?.remove(); } catch {}
      },
    };
  }

  return { mount, PANEL_ID, STYLE_ID, CONTROLS };
});
