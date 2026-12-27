#!/usr/bin/env node
// Nocturne Flux (墨曜流光) — CDP 注入与常驻热同步守护入口
// Derived from RMvdesi/obsidian-prism (GPL-3.0-only), created 2026-12-08.
'use strict';

const fs = require('fs');
const path = require('path');
const { PORT_FILE } = require('./src/utils/fs-safe.cjs');
const { listPages, CdpSession } = require('./src/cdp/transport.cjs');
const {
  SETTING_BINDING,
  validateConfigEntry,
  createConfigStore,
} = require('./src/config/config.cjs');
const { createFluxBuilder } = require('./src/builder.cjs');

const ROOT_DIR = __dirname;
const DATA_DIR = String(process.env.NOCTURNE_FLUX_PLUGIN_DATA || '').trim()
  ? path.resolve(String(process.env.NOCTURNE_FLUX_PLUGIN_DATA).trim())
  : ROOT_DIR;
const PID_FILE = path.join(DATA_DIR, '.nocturne-flux.pid');
const WATCH = process.argv.includes('--watch');
const MANAGED = process.argv.includes('--managed');
const LOG_FILE = path.join(DATA_DIR, 'nocturne-flux-watch.log');
const CODE_EXT_RE = /\.(?:js|cjs|mjs|css)$/i;
const IGNORED_DIRS = new Set(['node_modules', '.git', 'test', 'tests']);
const IGNORED_FILES = new Set(['config.json', '.nocturne-flux.pid', 'nocturne-flux-watch.log']);

function computeFluxCodeSig(rootDir = ROOT_DIR) {
  let count = 0;
  let maxMtime = 0;
  let totalSize = 0;
  const walk = (dir, depth = 0) => {
    if (depth > 4) return;
    let items;
    try {
      items = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of items) {
      const name = ent.name;
      if (ent.isDirectory()) {
        if (!IGNORED_DIRS.has(name) && !name.startsWith('.')) {
          walk(path.join(dir, name), depth + 1);
        }
        continue;
      }
      if (!ent.isFile() || IGNORED_FILES.has(name) || !CODE_EXT_RE.test(name)) continue;
      try {
        const st = fs.statSync(path.join(dir, name));
        count += 1;
        totalSize += st.size || 0;
        const mt = Math.floor(st.mtimeMs || 0);
        if (mt > maxMtime) maxMtime = mt;
      } catch {}
    }
  };
  walk(rootDir, 0);
  return `${count}:${maxMtime}:${totalSize}`;
}

const store = createConfigStore(ROOT_DIR);
const builder = createFluxBuilder(ROOT_DIR);

function ensureDataDir() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch {}
}

function log(...args) {
  const line = `[NocturneFlux] ${args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}`;
  console.error(line);
  if (WATCH) {
    try {
      ensureDataDir();
      fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${line}\n`, { encoding: 'utf8', mode: 0o600 });
    } catch {}
  }
}

function readPort(portFile = PORT_FILE) {
  if (process.env.AG_CDP_PORT) {
    const p = parseInt(process.env.AG_CDP_PORT, 10);
    return Number.isInteger(p) && p > 0 ? p : null;
  }
  try {
    const first = fs.readFileSync(portFile, 'utf8').split(/\r?\n/)[0].trim();
    const p = parseInt(first, 10);
    return Number.isInteger(p) && p > 0 ? p : null;
  } catch {
    return null;
  }
}

function stopExistingWatcher() {
  try {
    if (!fs.existsSync(PID_FILE)) return;
    const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
    const pid = raw.startsWith('{') ? Number(JSON.parse(raw).pid) : parseInt(raw, 10);
    if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {}
    }
  } catch {}
}

function writePidLock() {
  try {
    ensureDataDir();
    fs.writeFileSync(
      PID_FILE,
      JSON.stringify({ pid: process.pid, startedAt: Date.now(), script: path.resolve(__filename) }) + '\n',
      { encoding: 'utf8', mode: 0o600 }
    );
  } catch {}
}

function clearPidLock() {
  try {
    if (!fs.existsSync(PID_FILE)) return;
    const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
    const pid = raw.startsWith('{') ? Number(JSON.parse(raw).pid) : parseInt(raw, 10);
    if (pid === process.pid) fs.unlinkSync(PID_FILE);
  } catch {}
}

function buildAllChannelPayloads(cfg) {
  return {
    core: builder.buildCoreExpression(cfg),
    effortSlider: builder.buildEffortSliderExpression(cfg),
    workbench: builder.buildWorkbenchExpression(cfg),
    visualAccents: builder.buildVisualAccentsExpression(cfg),
  };
}

async function applyPayloadsToSession(session, payloads, persistOnNewDoc = false, scriptIds = null) {
  const order = ['core', 'workbench', 'effortSlider', 'visualAccents'];
  const results = {};
  // 顺手清理可能残留在旧会话里的周期表节点与迷你元素键帽
  if (builder.TEARDOWNS.periodic3d) {
    await session.evaluate(builder.TEARDOWNS.periodic3d).catch(() => {});
  }

  for (const key of order) {
    const expr = payloads[key];
    if (persistOnNewDoc && scriptIds) {
      if (scriptIds[key]) {
        await session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptIds[key] }).catch(() => {});
        scriptIds[key] = null;
      }
      if (expr) {
        const added = await session.send('Page.addScriptToEvaluateOnNewDocument', { source: expr }).catch(() => null);
        if (added && added.identifier) scriptIds[key] = added.identifier;
      }
    }

    if (expr) {
      results[key] = await session.evaluate(expr).catch((err) => ({ ok: false, error: String(err?.message || err) }));
    } else if (builder.TEARDOWNS[key]) {
      results[key] = await session.evaluate(builder.TEARDOWNS[key]).catch(() => ({ ok: false }));
    }
  }
  return results;
}

function applySettingPayload(rawPayload) {
  let msg;
  try {
    msg = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
  } catch {
    return null;
  }
  if (!msg || typeof msg !== 'object') return null;

  const patch = {};
  if (msg.patch && typeof msg.patch === 'object') {
    for (const [k, v] of Object.entries(msg.patch)) {
      if (validateConfigEntry(k, v)) patch[k] = v;
    }
  } else if (typeof msg.key === 'string' && validateConfigEntry(msg.key, msg.value)) {
    patch[msg.key] = msg.value;
  } else {
    for (const [k, v] of Object.entries(msg)) {
      if (validateConfigEntry(k, v)) patch[k] = v;
    }
  }

  if (Object.keys(patch).length === 0) return null;
  return store.writeConfig(patch, true);
}

async function injectOnce() {
  store.ensureConfigExists();
  const cfg = store.readConfig();
  const port = readPort();
  if (!port) {
    console.error(
      `[NocturneFlux] 未检测到 Antigravity 调试端口 (${PORT_FILE})。\n` +
      '请使用 --remote-debugging-port=0 启动 Antigravity，例如 macOS：\n' +
      '  open -a "/Applications/Antigravity.app" --args --remote-debugging-port=0'
    );
    process.exitCode = 1;
    return;
  }

  const pages = await listPages(port);
  if (!pages.length) {
    log(`端口 ${port} 未找到可注入的 Antigravity 窗口。`);
    return;
  }

  const payloads = buildAllChannelPayloads(cfg);
  for (const page of pages) {
    let session = null;
    try {
      session = await CdpSession.connect(page.webSocketDebuggerUrl, 4000);
      await session.send('Runtime.enable').catch(() => {});
      const res = await applyPayloadsToSession(session, payloads, false);
      log(`已注入窗口 "${(page.title || page.url).slice(0, 48)}":`, {
        core: res.core?.status || res.core?.ok,
        effortSlider: res.effortSlider?.status || res.effortSlider?.reused || 'off',
        workbench: res.workbench?.status || res.workbench?.reused || 'off',
        visualAccents: res.visualAccents?.status || res.visualAccents?.reused || 'off',
      });
    } catch (err) {
      log(`窗口注入失败: ${err?.message || err}`);
    } finally {
      try { session?.close(); } catch {}
    }
  }
}

async function runWatcher() {
  stopExistingWatcher();
  writePidLock();
  store.ensureConfigExists();

  const entries = new Map(); // page.id -> { session, scriptIds, title }
  let currentCfg = store.readConfig();
  let currentPayloads = buildAllChannelPayloads(currentCfg);
  let shuttingDown = false;

  const syncAllEntries = async (fullRebuild = false) => {
    currentCfg = store.readConfig();
    if (fullRebuild) {
      currentPayloads = buildAllChannelPayloads(currentCfg);
    }
    const refreshExpr = builder.buildConfigRefreshExpression(currentCfg);
    for (const entry of entries.values()) {
      if (entry.session.closed) continue;
      if (fullRebuild) {
        await applyPayloadsToSession(entry.session, currentPayloads, true, entry.scriptIds).catch(() => {});
      } else {
        await entry.session.evaluate(refreshExpr).catch(() => {});
        // 同步 3 条独立扩展通道的启停状态
        for (const ch of ['workbench', 'effortSlider', 'visualAccents']) {
          const expr = currentPayloads[ch];
          if (expr) await entry.session.evaluate(expr).catch(() => {});
          else await entry.session.evaluate(builder.TEARDOWNS[ch]).catch(() => {});
        }
      }
    }
  };

  const attachPage = async (page) => {
    if (entries.has(page.id)) return;
    let session = null;
    try {
      session = await CdpSession.connect(page.webSocketDebuggerUrl, 4000);
      await session.send('Page.enable').catch(() => {});
      await session.send('Runtime.enable').catch(() => {});
      await session.send('Runtime.addBinding', { name: SETTING_BINDING }).catch(() => {});

      const scriptIds = { core: null, workbench: null, effortSlider: null, visualAccents: null };
      const entry = { session, scriptIds, title: page.title || page.url };
      entries.set(page.id, entry);

      session.onClose = () => {
        entries.delete(page.id);
      };

      session.on('Runtime.bindingCalled', (params) => {
        if (!params || params.name !== SETTING_BINDING) return;
        const next = applySettingPayload(params.payload);
        if (next) {
          currentCfg = next;
          // 同步更新本地签名，防止紧随其后的磁盘轮询再次误判为外部编辑导致二次全量重载
          updateCfgSigFromDisk();
          currentPayloads = buildAllChannelPayloads(currentCfg);
          syncAllEntries(true).catch(() => {});
        }
      });

      const res = await applyPayloadsToSession(session, currentPayloads, true, scriptIds);
      log(`守护已挂载窗口 "${entry.title.slice(0, 48)}" -> core:${res.core?.status || res.core?.ok}`);
    } catch (err) {
      try { session?.close(); } catch {}
    }
  };

  // 监听磁盘 config.json 外部编辑 + 源码热重载签名（带防抖与重入锁，实现保存即生效）
  let lastCfgSig = '';
  let bootCodeSig = computeFluxCodeSig(ROOT_DIR);
  let pendingCodeSig = '';
  let pendingCodeAt = 0;
  let pollInFlight = false;
  const updateCfgSigFromDisk = () => {
    try {
      if (fs.existsSync(store.configFile)) {
        const st = fs.statSync(store.configFile);
        lastCfgSig = `${st.mtimeMs}:${st.size}`;
      }
    } catch {}
  };
  const poll = async () => {
    if (shuttingDown || pollInFlight) return;
    pollInFlight = true;
    try {
      try {
        const curCodeSig = computeFluxCodeSig(ROOT_DIR);
        if (bootCodeSig && curCodeSig && curCodeSig !== bootCodeSig) {
          if (pendingCodeSig !== curCodeSig) {
            pendingCodeSig = curCodeSig;
            pendingCodeAt = Date.now();
          } else if (Date.now() - pendingCodeAt >= 450) {
            if (MANAGED) {
              log('检测到源码更新，零闪白热重启守护以加载最新版本...');
              await cleanup(false);
              return;
            }
            bootCodeSig = curCodeSig;
            pendingCodeSig = '';
            log('检测到源码更新，重新编译并热同步至所有窗口...');
            await syncAllEntries(true);
          }
        } else {
          pendingCodeSig = '';
        }
      } catch {}

      try {
        if (fs.existsSync(store.configFile)) {
          const st = fs.statSync(store.configFile);
          const sig = `${st.mtimeMs}:${st.size}`;
          if (lastCfgSig && sig !== lastCfgSig) {
            lastCfgSig = sig;
            log('检测到 config.json 变更，热同步至所有窗口...');
            await syncAllEntries(true);
          } else {
            lastCfgSig = sig;
          }
        }
      } catch {}

      const port = readPort();
      if (!port) return;
      try {
        const pages = await listPages(port);
        const aliveIds = new Set(pages.map((p) => p.id));
        for (const [id, entry] of entries.entries()) {
          if (!aliveIds.has(id) || entry.session.closed) {
            try { entry.session.close(); } catch {}
            entries.delete(id);
          }
        }
        for (const page of pages) {
          if (!entries.has(page.id)) {
            await attachPage(page);
          }
        }
      } catch {}
    } finally {
      pollInFlight = false;
    }
  };

  const cleanup = async (disposeWindows = false) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(timer);
    if (disposeWindows) {
      for (const entry of entries.values()) {
        if (entry.session.closed) continue;
        try {
          for (const id of Object.values(entry.scriptIds || {})) {
            if (id) {
              await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: id }).catch(() => {});
            }
          }
          await entry.session.evaluate(builder.REMOVE_ALL_EXPRESSION).catch(() => {});
        } catch {}
      }
    }
    for (const entry of entries.values()) {
      try { entry.session.close(); } catch {}
    }
    entries.clear();
    clearPidLock();
    log('Nocturne Flux 守护进程已停止。');
    process.exit(0);
  };

  if (MANAGED) {
    let sawDispose = false;
    let stdinBuf = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      stdinBuf += String(chunk || '');
      if (stdinBuf.includes('SHUTDOWN_DISPOSE')) {
        sawDispose = true;
        void cleanup(true);
      } else if (stdinBuf.length > 4096) {
        stdinBuf = stdinBuf.slice(-1024);
      }
    });
    process.stdin.on('end', () => void cleanup(sawDispose));
    process.stdin.on('close', () => void cleanup(sawDispose));
  }

  process.on('SIGINT', () => void cleanup(true));
  process.on('SIGTERM', () => void cleanup(true));

  log(`Nocturne Flux v${builder.version} 守护启动 (PID ${process.pid})，等待 Antigravity 窗口...`);
  await poll();
  const timer = setInterval(poll, 1500);
}

if (require.main === module) {
  (WATCH ? runWatcher() : injectOnce()).catch((err) => {
    console.error('[NocturneFlux] 运行异常:', err);
    process.exitCode = 1;
  });
}

module.exports = { readPort, buildAllChannelPayloads, applySettingPayload, computeFluxCodeSig };
