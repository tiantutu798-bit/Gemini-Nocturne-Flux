/**
 * @fileoverview Nocturne Flux (墨曜流光) 零工具开销 MCP Stdio 宿主保活入口。
 *
 * 与同插件内的 `sidecars/panel/mcp-entry.mjs` 并行运行：
 * 1. Antigravity 2.0 桌面端与 Antigravity IDE 启用插件时自动拉起本进程，托管 `inject.js --watch --managed`；
 * 2. `tools/list` 返回空数组 `[]`，不注入任何 MCP 工具定义，消耗 0 个上下文 Token；
 * 3. 关闭插件或退出客户端时，`stdin` 关闭，立即向守护子进程下发 `SHUTDOWN_DISPOSE` 无痕还原窗口并退出。
 *
 * Licensed under GNU GPL v3.0 only.
 */

import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FLUX_DIR = dirname(fileURLToPath(import.meta.url));
const PKG_PATH = join(FLUX_DIR, 'package.json');
const DAEMON_SCRIPT_PATH = join(FLUX_DIR, 'inject.js');

const SUPPORTED_MCP_VERSIONS = new Set([
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
]);
const DEFAULT_MCP_VERSION = '2025-03-26';

export function isIdeMcpHost(env = process.env) {
  if (!env || typeof env !== 'object') return false;
  if (String(env.NOCTURNE_FLUX_ALLOW_IDE_HOST || '').trim() === '1') return false;
  if (String(env.ANTIGRAVITY_VSCODE_HOST || '').trim()) return true;
  if (
    String(env.VSCODE_ESM_ENTRYPOINT || '').trim() ||
    String(env.VSCODE_PID || '').trim() ||
    String(env.VSCODE_IPC_HOOK || '').trim() ||
    String(env.VSCODE_NLS_CONFIG || '').trim()
  ) {
    return true;
  }
  return false;
}

export function readFluxServerVersion() {
  try {
    if (existsSync(PKG_PATH)) {
      const parsed = JSON.parse(readFileSync(PKG_PATH, 'utf8'));
      if (typeof parsed?.version === 'string' && parsed.version.trim()) {
        return parsed.version.trim();
      }
    }
  } catch {
    // ignore
  }
  return '1.0.0';
}

export function handleMcpJsonRpcMessage(msg, serverVersion = '1.0.0') {
  if (!msg || typeof msg !== 'object') return null;
  const hasId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined;
  if (!hasId) return null;

  const id = msg.id;
  const method = String(msg.method || '');

  if (method === 'initialize') {
    const requested = String(msg.params?.protocolVersion || '').trim();
    const protocolVersion = SUPPORTED_MCP_VERSIONS.has(requested)
      ? requested
      : DEFAULT_MCP_VERSION;
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: {
          name: 'nocturne-flux-host',
          version: serverVersion,
        },
      },
    };
  }

  if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
  if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: [] } };
  if (method === 'resources/list') return { jsonrpc: '2.0', id, result: { resources: [] } };
  if (method === 'resources/templates/list') return { jsonrpc: '2.0', id, result: { resourceTemplates: [] } };
  if (method === 'prompts/list') return { jsonrpc: '2.0', id, result: { prompts: [] } };

  return {
    jsonrpc: '2.0',
    id,
    error: {
      code: -32601,
      message: `Method not found: ${method}`,
    },
  };
}

function startFluxMcpSupervisor() {
  const serverVersion = readFluxServerVersion();
  // 宿主边界隔离：桌面端 Nocturne Flux 仅在 Antigravity Desktop APP 下拉起守护；
  // 当被 Antigravity IDE (VS Code 架构) 拉起时，仅保持 0-Tool MCP 占位，绝不拉起桌面端美化进程与独立 IDE 插件抢锁。
  const runInIdeStandby = isIdeMcpHost(process.env);
  let shuttingDown = false;
  let daemonChild = null;
  let respawnTimer = null;
  let rapidCrashCount = 0;
  let lastSpawnMs = 0;

  function spawnDaemon() {
    if (shuttingDown || runInIdeStandby) return;
    lastSpawnMs = Date.now();
    const child = spawn(process.execPath, [DAEMON_SCRIPT_PATH, '--watch', '--managed'], {
      cwd: FLUX_DIR,
      windowsHide: true,
      stdio: ['pipe', 'ignore', 'pipe'],
      env: { ...process.env },
    });
    daemonChild = child;

    child.stderr?.on('data', (chunk) => {
      try {
        process.stderr.write(chunk);
      } catch {
        // ignore
      }
    });

    child.on('exit', (code) => {
      if (daemonChild === child) daemonChild = null;
      if (shuttingDown) return;

      const ranDurationMs = Date.now() - lastSpawnMs;
      let delayMs = code === 0 ? 200 : 500;
      if (code !== 0 && ranDurationMs < 10_000) {
        rapidCrashCount += 1;
        delayMs = Math.min(30_000, 1000 * 2 ** Math.min(rapidCrashCount - 1, 5));
      } else {
        rapidCrashCount = 0;
      }

      if (respawnTimer) clearTimeout(respawnTimer);
      respawnTimer = setTimeout(() => {
        respawnTimer = null;
        spawnDaemon();
      }, delayMs);
    });

    child.on('error', () => {
      // handled via exit backoff
    });
  }

  function shutdownSupervisor() {
    if (shuttingDown) return;
    shuttingDown = true;
    if (respawnTimer) {
      clearTimeout(respawnTimer);
      respawnTimer = null;
    }
    const child = daemonChild;
    if (!child) {
      process.exit(0);
      return;
    }
    const forceExitTimer = setTimeout(() => {
      try { child.kill(); } catch {}
      process.exit(0);
    }, 1800);
    forceExitTimer.unref?.();

    child.once('exit', () => {
      clearTimeout(forceExitTimer);
      process.exit(0);
    });

    try {
      child.stdin?.write('SHUTDOWN_DISPOSE\n');
      child.stdin?.end();
    } catch {
      try { child.kill(); } catch {}
      process.exit(0);
    }
  }

  let framingMode = 'line';
  let rawBuffer = Buffer.alloc(0);

  function writeJsonRpcResponse(payload, mode) {
    const serialized = JSON.stringify(payload);
    if (mode === 'lsp') {
      const byteLen = Buffer.byteLength(serialized, 'utf8');
      process.stdout.write(`Content-Length: ${byteLen}\r\n\r\n${serialized}`);
    } else {
      process.stdout.write(`${serialized}\n`);
    }
  }

  function dispatchParsedPayload(parsed, mode) {
    if (Array.isArray(parsed)) {
      const batchOut = parsed
        .map((item) => handleMcpJsonRpcMessage(item, serverVersion))
        .filter(Boolean);
      if (batchOut.length > 0) writeJsonRpcResponse(batchOut, mode);
      return;
    }
    const response = handleMcpJsonRpcMessage(parsed, serverVersion);
    if (response) writeJsonRpcResponse(response, mode);
  }

  function drainInputBuffer() {
    while (rawBuffer.length > 0) {
      const preview = rawBuffer.subarray(0, Math.min(rawBuffer.length, 64)).toString('utf8');
      if (/^Content-Length:/i.test(preview.trimStart())) {
        framingMode = 'lsp';
        const sepIdx = rawBuffer.indexOf('\r\n\r\n');
        const lfSepIdx = sepIdx < 0 ? rawBuffer.indexOf('\n\n') : -1;
        const headerEnd = sepIdx >= 0 ? sepIdx : lfSepIdx;
        const sepLen = sepIdx >= 0 ? 4 : 2;
        if (headerEnd < 0) return;

        const headerStr = rawBuffer.subarray(0, headerEnd).toString('utf8');
        const lenMatch = headerStr.match(/Content-Length:\s*(\d+)/i);
        if (!lenMatch) {
          rawBuffer = rawBuffer.subarray(headerEnd + sepLen);
          continue;
        }
        const contentLen = Number(lenMatch[1]);
        const totalFrameLen = headerEnd + sepLen + contentLen;
        if (rawBuffer.length < totalFrameLen) return;

        const bodyStr = rawBuffer.subarray(headerEnd + sepLen, totalFrameLen).toString('utf8');
        rawBuffer = rawBuffer.subarray(totalFrameLen);
        try {
          dispatchParsedPayload(JSON.parse(bodyStr), 'lsp');
        } catch {}
        continue;
      }

      const nlIdx = rawBuffer.indexOf(0x0a);
      if (nlIdx < 0) return;
      const lineStr = rawBuffer.subarray(0, nlIdx).toString('utf8').trim();
      rawBuffer = rawBuffer.subarray(nlIdx + 1);
      if (!lineStr) continue;
      try {
        dispatchParsedPayload(JSON.parse(lineStr), framingMode);
      } catch {}
    }
  }

  process.stdin.on('data', (chunk) => {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
    rawBuffer = rawBuffer.length === 0 ? buf : Buffer.concat([rawBuffer, buf]);
    drainInputBuffer();
  });

  process.stdin.on('end', shutdownSupervisor);
  process.stdin.on('close', shutdownSupervisor);
  process.on('SIGTERM', shutdownSupervisor);
  process.on('SIGINT', shutdownSupervisor);
  process.stdin.resume();

  if (!runInIdeStandby) {
    spawnDaemon();
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath && invokedPath === fileURLToPath(import.meta.url)) {
  startFluxMcpSupervisor();
}
