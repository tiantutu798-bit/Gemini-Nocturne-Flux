// Nocturne Flux — Amber Gold Satin Nebula Dust Background Host (方案 B · 琥珀金银河丝绒光带)
// GPU-composited diagonal amber-gold satin nebula ribbon with deterministic fine stardust SVG & 3D parallax.
(function (root) {
  'use strict';
  const M = Math, { max, min, abs } = M, G = root || (typeof globalThis !== 'undefined' ? globalThis : window);
  if (!G) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const HA = 'data-has-browser-hole', DHA = 'data-has-drawer-browser-hole', PMA = 'data-ag-cs-perf-mode';
  const CA = 'data-ag-cs-conv-ripple', HHA = 'data-ag-cs-conv-ripple-host', LA = 'data-conv-level', WB = 'data-ag-cs-win-blur';
  const PP_OPEN = 'data-ag-pp-open', SL = 'data-ripple-sleep', TONE_A = 'data-nf-sd-tone';
  const SB = 'aside,[data-side-panel-body]', GCLS = 'ag-cs-brand-glow nf-sd-horizon-glow', GTID = 'onboarding-brand-glow';
  const MAX_RINGS = 5, RING_MS = 960, SWELL_MS = 920, IDLE_MS = 1250;
  const CONV_SCALE = { off: 0, subtle: 0.78, medium: 0.90, full: 1 };

  // 确定性伪随机生成器，沿斜向银河丝绒光带生成 96 颗针尖级琥珀金×星银微尘（彻底零硬圆球与模糊坨）
  function buildNebulaDustSpecs() {
    let seed = 20261227;
    const rand = () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = M.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + M.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const specs = [];
    for (let i = 0; i < 96; i++) {
      const t = rand();
      // 高斯感集中分布：中心星带较细密，向两侧深空自然渐隐消散
      const spread = (rand() + rand() - 1) * 145;
      const x = +(t * 1160 + 20).toFixed(1);
      const y = +(118 + t * 324 + spread).toFixed(1);
      if (y < 12 || y > 588) continue;
      const distNorm = min(1, abs(spread) / 145);
      const r = +(0.62 + (1 - distNorm) * 0.92 * rand()).toFixed(2);
      const kind = rand() < 0.74 ? 'gold' : 'ice';
      const op = +((1 - distNorm * 0.62) * (0.28 + rand() * 0.62)).toFixed(2);
      const halo = i % 11 === 0 && distNorm < 0.55 ? +(r * 3.1).toFixed(1) : 0;
      specs.push([x, y, r, kind, op, (i % 3) + 1, halo]);
    }
    return specs;
  }
  const NEBULA_DUST = buildNebulaDustSpecs();

  const isF = (v) => typeof v === 'function', isFin = Number.isFinite;
  const ga = (e, k) => e?.getAttribute?.(k), ra = (e, k) => { if (e?.hasAttribute?.(k)) e.removeAttribute(k); };
  const T = (f) => { try { return f(); } catch {} }, gbr = (e) => e?.getBoundingClientRect?.();
  const hasH = (e) => ga(e, HA) === 'true' || ga(e, DHA) === 'true';
  const docOf = () => (typeof document !== 'undefined' ? document : null), winOf = () => (typeof window !== 'undefined' ? window : null);
  const nowOf = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const cl = (v, a, b) => max(a, min(b, v));
  const hasRaf = () => typeof requestAnimationFrame === 'function';
  const cAF = (id) => { if (id && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); return 0; };
  const rAF = (fn) => (hasRaf() ? requestAnimationFrame(fn) : 0);
  const cT = (id) => { if (id) clearTimeout(id); return 0; };
  const ST = (fn, ms) => (typeof setTimeout === 'function' ? setTimeout(fn, ms) : 0);
  const pAmb = (r) => (G.__agPrismRipple?.parseAmbientScale ? G.__agPrismRipple.parseAmbientScale(r) : r == null || r === '' ? 1 : cl(+r > 1 ? +r / 100 : isFin(+r) ? +r : 1, 0, 1));

  function createHomeRippleController({ isDestroyed: isD, isAllowed, isGlowAllowed, isConvAllowed, getConvLevel, isConvRunning, isDarkTheme, motionReduced: mRed, getAmbientIntensity, getAccentTone, setAttrIfChanged: sa, onPointerPressMascot } = {}) {
    const safeSa = isF(sa) ? sa : (el, k, v) => { if (el && el.getAttribute?.(k) !== v) el.setAttribute?.(k, v); };
    const safeDestroyed = isF(isD) ? isD : () => false;
    const safeRed = isF(mRed) ? mRed : () => false;
    const safeDark = isF(isDarkTheme) ? isDarkTheme : () => true;

    let rm = null, cHost = null, unWin = null, syncMFn = null, strChk = null, refLv = null;
    const html = () => docOf()?.documentElement || null, gH = (k) => ga(html(), k);
    const fAll = () => (isF(isAllowed) ? !!isAllowed() : true);
    const gAll = () => (isF(isGlowAllowed) ? !!isGlowAllowed() : fAll());
    const pMode = () => String(html()?.dataset?.agCsPerfMode || gH(PMA) || '').trim().toLowerCase();

    const setCS = (on, el) => {
      const h = html();
      if (h) on ? safeSa(h, CA, '1') : ra(h, CA);
      if (cHost && cHost !== el) ra(cHost, HHA);
      cHost = on && el ? el : null;
      if (cHost) safeSa(cHost, HHA, '1');
    };

    let hAt = -1, hV = false;
    const HS = `[${HA}="true"],[${DHA}="true"]`;
    const isWpOn = () => {
      const h = html();
      if (!h || ga(h, 'data-ag-prism-wallpaper-hole') === '1') return false;
      const lv = ga(h, 'data-ag-wp-live');
      return ga(h, 'data-ag-prism-wallpaper') === 'on' || lv === '1' || lv === 'dark';
    };
    const isCB = (f) => {
      const d = docOf(), h = html();
      if (safeRed() || ga(h, 'data-ag-cs-motion') === 'off' || isWpOn() || hasH(h) || hasH(d?.body)) return true;
      const n = nowOf();
      if (!f && hAt >= 0 && abs(n - hAt) < 250) return hV;
      hAt = n;
      return (hV = !!(d?.querySelector?.(HS)));
    };
    const convLv = () => {
      if (isF(isConvAllowed) && !isConvAllowed()) return 'off';
      if (isF(getConvLevel)) {
        const v = getConvLevel();
        return v === true || v === 'true' || v === 'on' ? 'medium' : v === 'subtle' || v === 'medium' || v === 'full' ? v : 'off';
      }
      return isF(isConvAllowed) && isConvAllowed() ? 'medium' : 'off';
    };

    function resolveTarget() {
      const d = docOf();
      if (!d || isWpOn()) return null;
      const home = d.querySelector('.agy-home');
      if (home) {
        const wf = fAll(), wg = gAll();
        return wf || wg ? { mode: 'home', root: home, level: 'off', wf, wg } : null;
      }
      const lv = convLv();
      if (lv === 'off' || isCB(true) || !isF(d.querySelectorAll)) return null;
      const vs = Array.from(d.querySelectorAll('[data-testid="conversation-view"]')).filter(
        (v) => !v.hidden && v.style?.display !== 'none' && v.style?.visibility !== 'hidden' && !v.closest?.('[data-testid="subagent-tab-conversation"]'),
      );
      if (!vs.length) return null;
      const ok = (el) => !!(
        el && el !== d.documentElement && el !== d.body &&
        ga(el, 'data-testid') !== 'conversation-view' &&
        !hasH(el) && !el.closest?.(SB) &&
        !el.querySelector?.(SB + ',[data-testid="sidebar-split"]>div:first-child') &&
        vs.every((v) => !isF(el.contains) || el.contains(v))
      );
      const v0 = vs[0];
      for (const s of ['[data-main-content-body]', '.agy-sheet', '[data-split-panes]', '.agy-inset-shell']) {
        const c = v0.closest?.(s);
        if (ok(c)) return { mode: 'conv', root: c, level: lv, wf: true, wg: false };
      }
      let p = v0.parentElement;
      if (vs.length > 1) {
        while (p && p !== d.body && p !== d.documentElement && !vs.every((v) => p.contains?.(v))) p = p.parentElement;
      } else if (p && (ga(p, 'data-ag-cs-conv-seat') === '1' || p.hasAttribute?.('data-tiling-pane')) && ok(p.parentElement)) {
        p = p.parentElement;
      }
      return ok(p) ? { mode: 'conv', root: p, level: lv, wf: true, wg: false } : null;
    }

    const ambScale = () => pAmb(isF(getAmbientIntensity) ? getAmbientIntensity() : gH('data-ag-cs-ambient'));
    // 默认即高定琥珀金（amber），同时尊重用户显式切换的 mono / cobalt / iris
    function specTone() {
      const t = (isF(getAccentTone) ? getAccentTone() : null) || gH('data-ag-cs-accent') || 'follow';
      if (t === 'mono' || t === 'cobalt' || t === 'iris') return t;
      return 'amber';
    }

    const bindR = (el, m, add) => {
      const fn = add ? 'addEventListener' : 'removeEventListener', o = add ? { passive: true } : undefined;
      el[fn]('pointerdown', m.onPress, o);
      if (m.onMove) el[fn]('pointermove', m.onMove, o);
      if (m.onLeave) el[fn]('pointerleave', m.onLeave, o);
    };
    const detR = (m) => { if (m?.root) { bindR(m.root, m, false); m.root = null; } };

    function parkRipple() {
      hAt = -1; setCS(false, null);
      if (!rm) return;
      rm.stopLoop?.(); detR(rm); rm.host.remove(); rm.sleeping = rm.parked = true;
    }
    function unmountRipple() {
      hAt = -1; setCS(false, null);
      if (!rm) return;
      const m = rm; m.stopLoop?.(); m.clearRings?.(); unWin?.(); detR(m);
      m.host.remove();
      rm = unWin = syncMFn = strChk = refLv = null;
    }
    function isIgnC(t, press) {
      if (!t?.closest) return false;
      if (t.closest(SB + ',.agy-overlay,.aux-drawer-popup')) return true;
      const role = ga(t.closest('[role]'), 'role') || '';
      if (role === 'dialog') return true;
      return !!(press && (/^(?:button|textbox|menu|listbox|menuitem|tab|switch)$/.test(role) || t.closest('button,a,input,textarea,select,label,summary,[contenteditable="true"],[data-testid="agent-input-box"],.surface-composer-card,.monaco-editor')));
    }
    function mountR(m, mode, tr) {
      m.root = tr; m.parked = false;
      setCS(mode === 'conv', tr);
      if (tr.firstChild) tr.insertBefore(m.host, tr.firstChild);
      else tr.appendChild(m.host);
      bindR(tr, m, true);
    }

    function mkEl(d, tag, cls) {
      const el = d.createElement(tag);
      if (cls) el.className = cls;
      safeSa(el, 'aria-hidden', 'true');
      return el;
    }

    function mkSvg(d, tag, attrs) {
      const el = isF(d.createElementNS) ? d.createElementNS(SVG_NS, tag) : d.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'class') { el.setAttribute?.('class', String(v)); if (typeof el.className === 'string') el.className = String(v); }
        else el.setAttribute?.(k, String(v));
      }
      return el;
    }

    function buildDustSvg(d) {
      const svg = mkSvg(d, 'svg', {
        class: 'nf-sd-dust-svg',
        viewBox: '0 0 1200 600',
        preserveAspectRatio: 'xMidYMid slice',
        'aria-hidden': 'true',
      });
      for (const [x, y, r, kind, op, grp, halo] of NEBULA_DUST) {
        if (halo > 0) {
          svg.appendChild(mkSvg(d, 'circle', {
            class: `nf-sd-halo nf-sd-halo-${kind} nf-sd-tw-${grp}`,
            cx: x, cy: y, r: halo, opacity: +(op * 0.34).toFixed(2),
          }));
        }
        svg.appendChild(mkSvg(d, 'circle', {
          class: `nf-sd-star nf-sd-star-${kind} nf-sd-tw-${grp}`,
          cx: x, cy: y, r, opacity: op,
        }));
      }
      return svg;
    }

    function syncRipple() {
      if (!fAll() && !gAll() && convLv() === 'off') return unmountRipple();
      const tgt = resolveTarget();
      if (!tgt) { setCS(false, null); if (rm && !rm.parked) parkRipple(); return; }
      const mode = tgt.mode, tr = tgt.root, wf = tgt.wf, wg = tgt.wg, lv = tgt.level || 'off';
      if (rm) {
        const mc = rm.mode !== mode, lc = rm.convLevel !== lv, sc = rm._f !== wf || rm._g !== wg;
        if (rm.parked || rm.root !== tr || !rm.host.isConnected || mc || sc) {
          detR(rm);
          rm.convLevel = lv; safeSa(rm.host, LA, lv); rm._f = wf; rm._g = wg;
          if (mc || sc) { rm.mode = mode; safeSa(rm.host, 'data-ripple-mode', mode); syncMFn?.(mode, wf, wg); }
          mountR(rm, mode, tr); rm.reattach?.();
        } else {
          setCS(mode === 'conv', tr);
          if (lc) { rm.convLevel = lv; safeSa(rm.host, LA, lv); refLv?.(); }
          else if (mode === 'conv') strChk?.();
        }
        return;
      }

      const d = docOf();
      if (!d) return;
      const host = mkEl(d, 'div', 'ag-cs-ripple-host');
      safeSa(host, 'data-ripple-mode', mode);
      safeSa(host, LA, lv);
      safeSa(host, 'data-nf-bg', 'amber-satin-nebula');

      let stage = null, glowEl = null, ribbonLayer = null, dustLayer = null, ringsEl = null;
      let rafId = 0, swellT = 0, wb = false, slp = false, cRect = null, cRectAt = 0;
      let tx = 0, ty = 0, cx = 0, cy = 0, lastMoveAt = 0;
      const ringTimers = new Set();

      const st = {
        mode, convLevel: lv, _f: wf, _g: wg, root: tr, host,
        stage: null, glowEl: null, sleeping: false, parked: false,
        kind: 'amber-satin-nebula',
      };

      const dead = () => safeDestroyed() || st.parked;
      const isC = () => st.mode === 'conv';
      const isPerf = () => { const m = pMode(); return m === 'performance' || m === 'eco'; };
      const isAB = () => gH(WB) === '1';
      const isPp = () => gH(PP_OPEN) === '1' && (!isC() || isPerf());
      const isStr = () => isC() && isF(isConvRunning) && !!isConvRunning(true);
      const isPaused = () => !!(d.hidden || wb || isAB() || isPp() || isWpOn() || safeRed() || ga(html(), 'data-ag-cs-motion') === 'off' || (isC() && isCB()) || isStr());

      function applyVisualTokens() {
        const amb = ambScale();
        const lvScale = isC() ? (CONV_SCALE[st.convLevel] ?? 0.78) : 1;
        const tone = specTone();
        safeSa(host, TONE_A, tone);
        safeSa(host, 'data-nf-sd-dark', safeDark() ? '1' : '0');
        host.style?.setProperty?.('--nf-sd-amb', String(+amb.toFixed(3)));
        host.style?.setProperty?.('--nf-sd-lv', String(+lvScale.toFixed(3)));
        if (glowEl?.style) glowEl.style.opacity = amb <= 0.001 ? '0' : '';
      }

      function applyParallax() {
        const px = isC() ? 0.72 : 1;
        if (ribbonLayer?.style) ribbonLayer.style.transform = `translate3d(${(cx * 11 * px).toFixed(2)}px,${(cy * 8 * px).toFixed(2)}px,0)`;
        if (dustLayer?.style) dustLayer.style.transform = `translate3d(${(cx * 18 * px).toFixed(2)}px,${(cy * 13 * px).toFixed(2)}px,0)`;
      }

      function stopLoop() {
        rafId = cAF(rafId);
        swellT = cT(swellT);
      }

      function clearRings() {
        for (const tid of ringTimers) cT(tid);
        ringTimers.clear();
        if (ringsEl) { while (ringsEl.firstChild) ringsEl.firstChild.remove(); }
      }

      function setSleep(on) {
        const v = !!on;
        if (v) rafId = cAF(rafId);
        if (slp === v && (v ? ga(host, SL) === '1' : !host.hasAttribute?.(SL))) return;
        slp = st.sleeping = v;
        if (v) safeSa(host, SL, '1');
        else ra(host, SL);
      }

      function stepParallax() {
        rafId = 0;
        if (dead() || !stage || isPaused()) { setSleep(true); return; }
        const ease = 0.085;
        cx += (tx - cx) * ease;
        cy += (ty - cy) * ease;
        applyParallax();
        const settled = abs(tx - cx) < 0.0018 && abs(ty - cy) < 0.0018;
        const stale = lastMoveAt > 0 && nowOf() - lastMoveAt > IDLE_MS && tx === 0 && ty === 0;
        if (settled || stale) {
          cx = tx; cy = ty;
          applyParallax();
          return;
        }
        rafId = rAF(stepParallax);
      }

      function kickParallax() {
        if (dead() || !stage || isPaused() || isPerf()) return;
        setSleep(false);
        if (!rafId && hasRaf()) rafId = rAF(stepParallax);
        else if (!hasRaf()) { cx = tx; cy = ty; applyParallax(); }
      }

      function spawnRing(x, y, variant) {
        if (!ringsEl || dead() || isPaused() || ambScale() <= 0.001) return;
        while (ringsEl.childNodes && ringsEl.childNodes.length >= MAX_RINGS) {
          ringsEl.firstChild?.remove?.();
        }
        const ring = mkEl(d, 'span', variant === 'liftoff' ? 'nf-sd-click-ring nf-sd-ring-liftoff' : 'nf-sd-click-ring');
        ring.style.left = `${x.toFixed(1)}px`;
        ring.style.top = `${y.toFixed(1)}px`;
        ringsEl.appendChild(ring);
        const tid = ST(() => {
          ringTimers.delete(tid);
          ring.remove();
        }, RING_MS);
        if (tid) ringTimers.add(tid);
      }

      function buildStage() {
        const sg = mkEl(d, 'div', 'nf-stardust-stage');
        const rL = mkEl(d, 'div', 'nf-sd-layer nf-sd-ribbon-layer');
        const satin = mkEl(d, 'div', 'nf-sd-satin-glow');
        const sheen = mkEl(d, 'div', 'nf-sd-satin-sheen');
        rL.appendChild(satin);
        rL.appendChild(sheen);

        const dL = mkEl(d, 'div', 'nf-sd-layer nf-sd-dust-layer');
        dL.appendChild(buildDustSvg(d));

        const calm = mkEl(d, 'div', 'nf-sd-calm-mask');
        const rings = mkEl(d, 'div', 'nf-sd-rings');

        sg.appendChild(rL);
        sg.appendChild(dL);
        sg.appendChild(calm);
        sg.appendChild(rings);
        ribbonLayer = rL; dustLayer = dL; ringsEl = rings;
        return sg;
      }

      syncMFn = (nm, wf0, wg0) => {
        const needF = nm === 'conv' || !!wf0;
        const needG = nm === 'home' && !!wg0;
        if (!needF) {
          stopLoop(); clearRings();
          stage?.remove?.();
          stage = st.stage = ribbonLayer = dustLayer = ringsEl = null;
          cRect = null;
        } else if (!stage) {
          stage = st.stage = buildStage();
          host.appendChild(stage);
        }
        if (!needG) {
          glowEl?.remove?.();
          glowEl = st.glowEl = null;
        } else if (!glowEl) {
          const g0 = mkEl(d, 'div', GCLS);
          safeSa(g0, 'data-testid', GTID);
          if (stage && host.insertBefore) host.insertBefore(g0, stage);
          else host.appendChild(g0);
          glowEl = st.glowEl = g0;
        }
        applyVisualTokens();
      };
      syncMFn(mode, wf, wg);

      const syncPlayState = () => {
        if (dead()) return;
        if (isC() && isCB()) { parkRipple(); return; }
        applyVisualTokens();
        setSleep(isPaused());
      };

      strChk = syncPlayState;
      refLv = syncPlayState;
      st.stopLoop = stopLoop;
      st.clearRings = clearRings;
      st.spawnRing = spawnRing;
      st.triggerSwell = () => {
        if (dead() || !stage || isPaused()) return;
        swellT = cT(swellT);
        ra(stage, 'data-nf-sd-swell');
        safeSa(stage, 'data-nf-sd-swell', '1');
        swellT = ST(() => { swellT = 0; ra(stage, 'data-nf-sd-swell'); }, SWELL_MS);
      };
      st.reattach = () => {
        cRect = null; tx = ty = cx = cy = 0;
        applyParallax();
        syncPlayState();
      };
      st.refreshTheme = () => { syncPlayState(); };

      const rectAt = (t) => {
        if (!cRect || t - cRectAt > 1200) { cRectAt = t; cRect = gbr(host) || gbr(st.root); }
        return cRect;
      };

      st.onMove = (ev) => {
        if (!stage || dead() || isPaused() || isPerf() || ambScale() <= 0.001) return;
        const now = nowOf();
        if (isC() && isIgnC(ev.target, false)) return;
        const r = rectAt(now);
        if (!r || !(r.width > 0) || !(r.height > 0)) return;
        const nx = cl(((ev.clientX - r.left) / r.width) * 2 - 1, -1, 1);
        const ny = cl(((ev.clientY - r.top) / r.height) * 2 - 1, -1, 1);
        tx = nx; ty = ny; lastMoveAt = now;
        kickParallax();
      };
      st.onLeave = () => {
        tx = 0; ty = 0; lastMoveAt = nowOf();
        kickParallax();
      };
      st.onPress = (ev) => {
        if (ev.button !== 0 || dead() || isPaused() || ambScale() <= 0.001) return;
        const c = isC();
        if (c && isIgnC(ev.target, true)) return;
        if (!stage) { if (!c) onPointerPressMascot?.(ev.clientX); return; }
        const r = rectAt(nowOf());
        if (r && r.width > 0 && r.height > 0) {
          spawnRing(cl(ev.clientX - r.left, 0, r.width), cl(ev.clientY - r.top, 0, r.height));
        }
        if (!c) onPointerPressMascot?.(ev.clientX);
      };

      const onVis = () => {
        if (d.hidden) { setSleep(true); return; }
        if (isWpOn()) { if (!st.parked) parkRipple(); return; }
        if (isC() || convLv() !== 'off') {
          if (isCB(true)) { if (!st.parked) parkRipple(); return; }
          if (st.parked) return syncRipple();
        }
        if (st.parked) return syncRipple();
        syncPlayState();
      };
      const onBlur = () => { wb = true; setSleep(true); };
      const onFocus = () => { wb = false; onVis(); };
      const wRef = winOf();
      const wEv = (add) => {
        const m = add ? 'addEventListener' : 'removeEventListener';
        d[m]?.('visibilitychange', onVis);
        wRef?.[m]?.('blur', onBlur);
        wRef?.[m]?.('focus', onFocus);
      };
      wEv(1);

      const mos = [], unsubs = [];
      const hA = [WB, PP_OPEN, PMA, 'data-ag-prism-wallpaper', 'data-ag-wp-live', 'data-ag-prism-wallpaper-hole', HA, DHA, 'data-ag-cs-motion', 'data-ag-cs-ambient', 'data-ag-cs-accent'];
      const onAttr = () => { if (!isAB()) wb = false; onVis(); };
      const dBus = wRef && (wRef.__agDomBus || wRef.__agPrismDomBus);
      if (dBus?.subscribe) T(() => unsubs.push(dBus.subscribe('home-ripple-root', onAttr, { priority: 'high', observeBody: true, observeOptions: { childList: false, subtree: false, attributes: true, attributeFilter: hA } })));
      if (!unsubs.length && typeof MutationObserver === 'function') {
        for (const [el, af] of [[html(), hA], [d.body, [HA, DHA]]]) {
          if (el) T(() => { const mo = new MutationObserver(onAttr); mo.observe(el, { attributes: true, attributeFilter: af }); mos.push(mo); });
        }
      }
      unWin = () => { wEv(0); unsubs.forEach((u) => u?.()); mos.forEach((mo) => mo.disconnect()); };

      mountR(st, mode, tr);
      rm = st;
      syncPlayState();
    }

    function refreshTheme() { if (!isWpOn()) rm?.refreshTheme?.(); }
    function triggerLiftoffBurst(cr) {
      if (isWpOn() || !rm || rm.parked || rm.mode !== 'home' || !rm.stage) return;
      const r = gbr(rm.host);
      if (!r || !(r.width > 0) || !(r.height > 0)) return;
      const x = cr ? cl(cr.left + cr.width * 0.5 - r.left, 24, r.width - 24) : r.width * 0.5;
      const y = cr ? cl(cr.top + cr.height * 0.5 - r.top, 24, r.height - 24) : r.height * 0.62;
      T(() => rm.spawnRing?.(x, y, 'liftoff'));
    }
    function triggerTideSwell() {
      if (isWpOn()) return;
      if (!rm) syncRipple();
      if (!rm || rm.parked || rm.mode !== 'home') return;
      T(() => rm.triggerSwell?.());
    }

    return { sync: syncRipple, park: parkRipple, unmount: unmountRipple, refreshTheme, triggerLiftoffBurst, triggerTideSwell, getMount: () => rm };
  }

  const api = { createHomeRippleController };
  if (typeof module === 'object' && module.exports) module.exports = api;
  G.__agPrismHomeRippleHost = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
