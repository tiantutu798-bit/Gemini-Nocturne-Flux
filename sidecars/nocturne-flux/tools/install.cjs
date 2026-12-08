#!/usr/bin/env node
// Nocturne Flux (墨曜流光) — 本地插件部署、后台守护与自检工具（零外部依赖）
// Created 2026-12-08, licensed under GPL-3.0-only.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { PORT_FILE } = require('../src/utils/fs-safe.cjs');
const { createConfigStore } = require('../src/config/config.cjs');

const REPO_ROOT = path.resolve(__dirname, '..');
const INSTALL_DIR = path.join(os.homedir(), '.nocturne-flux');
const PID_FILE = path.join(INSTALL_DIR, '.daemon.pid');

const SYNC_FILES = [
  'LICENSE',
  'NOTICE',
  'THIRD_PARTY_NOTICES.md',
  'package.json',
  'config.example.json',
  'style.css',
  'inject.js',
  'remove.js',
  'i18n-core.js',
  'animated-icons.js',
  'motion-engine.js',
  'ripple-core.js',
  'conv-aura.js',
  'smooth-caret.js',
  'home-ripple-host.js',
  'model-glyph-crystal.js',
  'stream-choreography.js',
  'prism-rim-canvas.js',
  'ui-runtime.js',
  'host-workbench-enhancer.js',
  'crystal-prism-core.js',
];

const SYNC_DIRS = ['src', 'vendor', 'tools'];

function copyRecursive(src, dst) {
  const st = fs.lstatSync(src);
  if (st.isSymbolicLink()) return;
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dst, entry));
    }
  } else if (st.isFile()) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

function readDaemonPid() {
  try {
    if (!fs.existsSync(PID_FILE)) return null;
    const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
    const pid = raw.startsWith('{') ? Number(JSON.parse(raw).pid) : parseInt(raw, 10);
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

function isPidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

function stopInstalledDaemon() {
  const pid = readDaemonPid();
  if (pid && isPidAlive(pid)) {
    try { process.kill(pid, 'SIGTERM'); } catch {}
  }
  try { if (fs.existsSync(PID_FILE)) fs.unlinkSync(PID_FILE); } catch {}
}

function startBackgroundDaemon() {
  stopInstalledDaemon();
  const child = spawn(process.execPath, [path.join(INSTALL_DIR, 'inject.js'), '--watch'], {
    cwd: INSTALL_DIR,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  return child.pid;
}

function printStatus() {
  const installed = fs.existsSync(path.join(INSTALL_DIR, 'inject.js'));
  const pid = readDaemonPid();
  const daemonAlive = isPidAlive(pid);
  const cdpPortPresent = fs.existsSync(PORT_FILE);
  const configExists = fs.existsSync(path.join(INSTALL_DIR, 'config.json'));
  const status = {
    plugin: 'nocturne-flux',
    installed,
    installDir: INSTALL_DIR,
    configExists,
    daemonPid: daemonAlive ? pid : null,
    daemonAlive,
    cdpPortFilePresent: cdpPortPresent,
  };
  console.log(JSON.stringify(status, null, 2));
}

function installPlugin() {
  fs.mkdirSync(INSTALL_DIR, { recursive: true });
  for (const rel of SYNC_FILES) {
    const src = path.join(REPO_ROOT, rel);
    if (fs.existsSync(src)) copyRecursive(src, path.join(INSTALL_DIR, rel));
  }
  for (const dir of SYNC_DIRS) {
    const src = path.join(REPO_ROOT, dir);
    if (fs.existsSync(src)) copyRecursive(src, path.join(INSTALL_DIR, dir));
  }
  const store = createConfigStore(INSTALL_DIR);
  store.ensureConfigExists();
  const pid = startBackgroundDaemon();
  console.log(`[NocturneFlux] 已部署至 ${INSTALL_DIR}`);
  console.log(`[NocturneFlux] 后台常驻守护已启动 (PID ${pid})。`);
  console.log('[NocturneFlux] 请确保 Antigravity 带 --remote-debugging-port=0 启动，并在「设置 → 外观」中微调参数。');
}

async function uninstallPlugin() {
  stopInstalledDaemon();
  if (fs.existsSync(path.join(INSTALL_DIR, 'remove.js'))) {
    try {
      await require(path.join(INSTALL_DIR, 'remove.js')).removeFromAllWindows();
    } catch {}
  }
  if (fs.existsSync(INSTALL_DIR)) {
    fs.rmSync(INSTALL_DIR, { recursive: true, force: true });
  }
  console.log(`[NocturneFlux] 已卸载并清理目录 ${INSTALL_DIR}`);
}

(async () => {
  const args = new Set(process.argv.slice(2));
  if (args.has('--status')) {
    printStatus();
  } else if (args.has('--uninstall')) {
    await uninstallPlugin();
  } else {
    installPlugin();
  }
})().catch((err) => {
  console.error('[NocturneFlux] 执行失败:', err);
  process.exitCode = 1;
});
