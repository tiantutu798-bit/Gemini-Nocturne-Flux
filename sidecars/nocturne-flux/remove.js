#!/usr/bin/env node
// Nocturne Flux (墨曜流光) — 停止守护进程并一键无痕还原 Antigravity 原生界面
// Derived from RMvdesi/obsidian-prism (GPL-3.0-only), created 2026-12-08.
'use strict';

const fs = require('fs');
const path = require('path');
const { PORT_FILE } = require('./src/utils/fs-safe.cjs');
const { listPages, CdpSession } = require('./src/cdp/transport.cjs');
const { createFluxBuilder } = require('./src/builder.cjs');

const ROOT_DIR = __dirname;
const DATA_DIR = String(process.env.NOCTURNE_FLUX_PLUGIN_DATA || '').trim()
  ? path.resolve(String(process.env.NOCTURNE_FLUX_PLUGIN_DATA).trim())
  : ROOT_DIR;
const PID_FILE = path.join(DATA_DIR, '.nocturne-flux.pid');
const builder = createFluxBuilder(ROOT_DIR);

function readPort() {
  if (process.env.AG_CDP_PORT) {
    const p = parseInt(process.env.AG_CDP_PORT, 10);
    return Number.isInteger(p) && p > 0 ? p : null;
  }
  try {
    const first = fs.readFileSync(PORT_FILE, 'utf8').split(/\r?\n/)[0].trim();
    const p = parseInt(first, 10);
    return Number.isInteger(p) && p > 0 ? p : null;
  } catch {
    return null;
  }
}

function stopDaemon() {
  try {
    if (!fs.existsSync(PID_FILE)) return false;
    const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
    const pid = raw.startsWith('{') ? Number(JSON.parse(raw).pid) : parseInt(raw, 10);
    if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
      try {
        process.kill(pid, 'SIGTERM');
        console.log(`[NocturneFlux] 已向守护进程 (PID ${pid}) 发送停止信号。`);
      } catch {}
    }
    try { fs.unlinkSync(PID_FILE); } catch {}
    return true;
  } catch {
    return false;
  }
}

async function removeFromAllWindows() {
  stopDaemon();
  const port = readPort();
  if (!port) {
    console.log('[NocturneFlux] 未检测到运行中的 Antigravity CDP 端口，已完成守护清理。');
    return;
  }

  const pages = await listPages(port).catch(() => []);
  if (!pages.length) {
    console.log('[NocturneFlux] 当前没有已打开的 Antigravity 页面窗口。');
    return;
  }

  for (const page of pages) {
    let session = null;
    try {
      session = await CdpSession.connect(page.webSocketDebuggerUrl, 4000);
      await session.send('Runtime.enable').catch(() => {});
      const res = await session.evaluate(builder.REMOVE_ALL_EXPRESSION);
      console.log(`[NocturneFlux] 已还原窗口 "${(page.title || page.url).slice(0, 48)}":`, res?.status || 'removed');
    } catch (err) {
      console.error(`[NocturneFlux] 还原窗口失败: ${err?.message || err}`);
    } finally {
      try { session?.close(); } catch {}
    }
  }
}

if (require.main === module) {
  removeFromAllWindows().catch((err) => {
    console.error('[NocturneFlux] 卸载还原异常:', err);
    process.exitCode = 1;
  });
}

module.exports = { stopDaemon, removeFromAllWindows };
