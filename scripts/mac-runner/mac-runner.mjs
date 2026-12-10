#!/usr/bin/env node
/**
 * 随手记工作台 · 3 台 Mac 集群通用跨机执行器（零硬编码本机路径）
 * - 支持 视频分身 1 号（家里 Air · 含 home-publish 社交发布独占）
 * - 支持 视频分身 2 号（公司 MBP · 协同并行生产）
 * - 支持 视频分身 3 号（Ruby 电脑 · 协同并行生产）
 *
 * 特性：
 * 1. 自动从 https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md 同步共识规章到本地 Antigravity skills 目录
 * 2. 30s 心跳上报 + 租约续期 + 热同步网页端调度的 maxConcurrency / acceptedTypes / paused / alias
 * 3. 原子认领（POST /api/runner/claim）video + graphic 任务，附带当前 Antigravity 对话 ID/标题
 * 4. 校验 dispatchEnvelope SHA-256 无损指纹，完整落盘 .dispatch.json 与 .HANDOFF.md（零截断）
 * 5. 遇到 409 LEASE_LOST / 409 ENVELOPE_CHANGED / revokedIds 立刻停机封存，杜绝重复扣费
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const RUNNER_VERSION = '2026.12.10.10';
const DEFAULT_API_BASE = 'https://work.suishouji.wang';
const HOME = os.homedir();
const DEFAULT_CONFIG_PATH = process.env.RUNNER_CONFIG || path.join(HOME, '.config', 'suishouji-runner', 'config.json');
const DEFAULT_DRIVE_PROXY_PATH = process.env.RUNNER_DRIVE_CONFIG || path.join(path.dirname(DEFAULT_CONFIG_PATH), 'drive-proxy.json');
const DEFAULT_LS_ENV_PATH = process.env.RUNNER_LS_ENV_PATH || path.join(path.dirname(DEFAULT_CONFIG_PATH), 'ls-env.json');
const DEFAULT_WORKDIR = process.env.RUNNER_WORKDIR || path.join(HOME, 'suishouji-runner-work');
const DEFAULT_SKILL_DEST = path.join(HOME, '.gemini', 'config', 'skills', 'suishouji-three-mac-cluster', 'SKILL.md');
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const ORPHAN_LAUNCH_TIMEOUT_MS = 180_000;
const IDLE_CONV_TIMEOUT_MS = 900_000;
const MAX_CONSECUTIVE_RETRIES = 3;
const LAUNCH_FAIL_COOLDOWN_MS = 120_000;
const launchBackoffUntil = new Map();
let claimCooldownUntilMs = 0;

function parseArgs(argv) {
  const flags = {
    once: false,
    dryRun: false,
    heartbeatOnly: false,
    syncSkill: false,
    syncLsEnv: false,
    claimOnce: false,
    noAutoExec: false
  };
  for (const arg of argv) {
    if (arg === '--once') flags.once = true;
    else if (arg === '--dry-run') flags.dryRun = true;
    else if (arg === '--heartbeat-only') flags.heartbeatOnly = true;
    else if (arg === '--sync-skill') flags.syncSkill = true;
    else if (arg === '--sync-ls-env') flags.syncLsEnv = true;
    else if (arg === '--claim-once') flags.claimOnce = true;
    else if (arg === '--no-auto-exec') flags.noAutoExec = true;
  }
  return flags;
}

export function canonicalSortJson(value) {
  if (Array.isArray(value)) return value.map(canonicalSortJson);
  if (value && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value).sort()) {
      const v = value[k];
      if (v !== undefined) out[k] = canonicalSortJson(v);
    }
    return out;
  }
  return value;
}

export function computeEnvelopeSha256(envelope) {
  const normalized = canonicalSortJson(envelope || {});
  return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}

export function detectRunnerIdentity(hostname = os.hostname(), env = process.env) {
  const h = String(hostname || '').trim();
  const low = h.toLowerCase();
  const slot = String(env.RUNNER_SLOT || '').trim();
  const explicitId = String(env.RUNNER_ID || '').trim();
  const explicitAlias = String(env.RUNNER_ALIAS || '').trim();

  if (slot === '1' || low.includes('linzhihaodemacbook-air') || low.includes('mac-home-air')) {
    return {
      runnerId: explicitId || h || 'linzhihaodeMacBook-Air.local',
      runnerAlias: explicitAlias || '视频分身 1 号 · 家里 Air',
      homePublish: true,
      acceptedTypes: ['video', 'graphic'],
      capabilities: ['video', 'graphic', 'home-publish'],
      maxConcurrency: Number(env.RUNNER_MAX_CONCURRENCY || 2)
    };
  }
  if (slot === '2' || low.includes('macdemacbook-pro') || low.includes('mac-office-mbp')) {
    return {
      runnerId: explicitId || h || 'macdeMacBook-Pro.local',
      runnerAlias: explicitAlias || '视频分身 2 号 · 公司 MBP',
      homePublish: false,
      acceptedTypes: ['video', 'graphic'],
      capabilities: ['video', 'graphic'],
      maxConcurrency: Number(env.RUNNER_MAX_CONCURRENCY || 2)
    };
  }
  if (slot === '3' || low.includes('mac-home-2') || low.includes('clone-3')) {
    return {
      runnerId: explicitId || (slot === '3' ? 'mac-home-2.local' : (h || 'mac-home-2.local')),
      runnerAlias: explicitAlias || '视频分身 3 号 · Ruby 电脑',
      homePublish: false,
      acceptedTypes: ['video', 'graphic'],
      capabilities: ['video', 'graphic'],
      maxConcurrency: Number(env.RUNNER_MAX_CONCURRENCY || 2)
    };
  }
  return {
    runnerId: explicitId || h || 'mac-worker.local',
    runnerAlias: explicitAlias || `视频分身 · ${h || 'Mac'}`,
    homePublish: env.RUNNER_HOME_PUBLISH === '1' || env.RUNNER_HOME_PUBLISH === 'true',
    acceptedTypes: ['video', 'graphic'],
    capabilities: ['video', 'graphic'],
    maxConcurrency: Number(env.RUNNER_MAX_CONCURRENCY || 2)
  };
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function loadConfig() {
  const detected = detectRunnerIdentity();
  const defaults = {
    apiBase: (process.env.RUNNER_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, ''),
    workspaceId: process.env.RUNNER_WORKSPACE_ID || crypto.randomUUID(),
    workdir: DEFAULT_WORKDIR,
    skillDest: DEFAULT_SKILL_DEST,
    pollIntervalMs: Number(process.env.RUNNER_POLL_MS || 25000),
    skillSyncIntervalMs: 300000,
    convId: process.env.RUNNER_CONV_ID || '',
    convTitle: process.env.RUNNER_CONV_TITLE || '',
    autoExec: !(process.env.RUNNER_AUTO_EXEC === '0' || process.env.RUNNER_AUTO_EXEC === 'false'),
    rcloneRemote: process.env.RUNNER_RCLONE_REMOTE || 'gdrive:hiCreator-Video-Studio/runtime-tasks',
    ...detected
  };

  let fileCfg = {};
  let configDirty = false;
  if (fs.existsSync(DEFAULT_CONFIG_PATH)) {
    try {
      fileCfg = JSON.parse(fs.readFileSync(DEFAULT_CONFIG_PATH, 'utf8'));
    } catch {}
  } else {
    ensureDir(path.dirname(DEFAULT_CONFIG_PATH));
    fs.writeFileSync(DEFAULT_CONFIG_PATH, JSON.stringify(defaults, null, 2) + '\n', 'utf8');
  }

  const merged = { ...defaults, ...fileCfg };
  if (process.env.RUNNER_SLOT) {
    merged.runnerId = detected.runnerId;
    merged.runnerAlias = detected.runnerAlias;
    merged.homePublish = detected.homePublish;
    merged.acceptedTypes = detected.acceptedTypes;
    merged.capabilities = detected.capabilities;
    configDirty = true;
  }
  if (process.env.RUNNER_API_BASE) { merged.apiBase = process.env.RUNNER_API_BASE.replace(/\/+$/, ''); configDirty = true; }
  if (process.env.RUNNER_ID) { merged.runnerId = process.env.RUNNER_ID; configDirty = true; }
  if (process.env.RUNNER_ALIAS) { merged.runnerAlias = process.env.RUNNER_ALIAS; configDirty = true; }
  if (process.env.RUNNER_CONV_ID) merged.convId = process.env.RUNNER_CONV_ID;
  if (process.env.RUNNER_CONV_TITLE) merged.convTitle = process.env.RUNNER_CONV_TITLE;
  if (process.env.RUNNER_MAX_CONCURRENCY) {
    const mc = Number(process.env.RUNNER_MAX_CONCURRENCY);
    if (Number.isFinite(mc) && mc >= 1 && mc <= 8) {
      merged.maxConcurrency = Math.round(mc);
      configDirty = true;
    }
  }
  if (process.env.RUNNER_AUTO_EXEC === '0' || process.env.RUNNER_AUTO_EXEC === 'false') {
    merged.autoExec = false;
    configDirty = true;
  } else if (process.env.RUNNER_AUTO_EXEC === '1' || process.env.RUNNER_AUTO_EXEC === 'true') {
    merged.autoExec = true;
    configDirty = true;
  }
  if (!merged.workspaceId) { merged.workspaceId = crypto.randomUUID(); configDirty = true; }
  if (configDirty) saveConfig(merged);
  return merged;
}

function saveConfig(cfg) {
  try {
    ensureDir(path.dirname(DEFAULT_CONFIG_PATH));
    fs.writeFileSync(DEFAULT_CONFIG_PATH, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
  } catch {}
}

function ensureWorkDirs(workdir) {
  for (const sub of ['inbox', 'videos', 'graphics', 'logs']) {
    ensureDir(path.join(workdir, sub));
  }
}

export function isProcessAlive(pid) {
  const num = Number(pid);
  if (!Number.isInteger(num) || num <= 0) return false;
  try {
    process.kill(num, 0);
    return true;
  } catch (err) {
    return err?.code !== 'ESRCH';
  }
}

export function acquireRunnerLock(workdir, pid = process.pid) {
  ensureDir(workdir);
  const lockPath = path.join(workdir, '.runner.lock.json');
  for (let attempt = 0; attempt < 2; attempt++) {
    if (fs.existsSync(lockPath)) {
      let existing = null;
      try {
        existing = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      } catch {}
      const holderPid = Number(existing?.pid || 0);
      if (holderPid && holderPid !== pid && isProcessAlive(holderPid)) {
        return { acquired: false, holderPid, lockPath };
      }
      try { fs.unlinkSync(lockPath); } catch {}
    }
    try {
      fs.writeFileSync(
        lockPath,
        JSON.stringify({ pid, startedAt: new Date().toISOString() }, null, 2) + '\n',
        { encoding: 'utf8', flag: 'wx' }
      );
      return { acquired: true, holderPid: pid, lockPath };
    } catch (err) {
      if (err?.code === 'EEXIST' && attempt === 0) continue;
      try {
        const raced = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        return { acquired: false, holderPid: Number(raced?.pid || 0), lockPath };
      } catch {
        return { acquired: false, holderPid: 0, lockPath };
      }
    }
  }
  return { acquired: false, holderPid: 0, lockPath };
}

export function releaseRunnerLock(lockPath, pid = process.pid) {
  if (!lockPath || !fs.existsSync(lockPath)) return false;
  try {
    const existing = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (existing?.pid && Number(existing.pid) !== pid) return false;
    fs.unlinkSync(lockPath);
    return true;
  } catch {
    return false;
  }
}

function logLine(workdir, msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try {
    ensureDir(path.join(workdir, 'logs'));
    const day = new Date().toISOString().slice(0, 10);
    fs.appendFileSync(path.join(workdir, 'logs', `runner-${day}.log`), line + '\n', 'utf8');
  } catch {}
}

async function fetchJson(url, opts = {}, workspaceId = '') {
  const headers = {
    'User-Agent': 'suishouji-runner/1.0',
    ...(opts.headers || {}),
    'X-Workspace-Id': workspaceId
  };
  const res = await fetch(url, { ...opts, headers });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { ok: false, raw: text };
  }
  return { status: res.status, ok: res.ok, data };
}

async function syncConsensusSkill(cfg) {
  const url = `${cfg.apiBase}/skills/three-mac-cluster/SKILL.md`;
  try {
    const res = await fetch(url, { headers: { 'Accept': 'text/markdown, text/plain' } });
    if (!res.ok) return { ok: false, status: res.status };
    const body = await res.text();
    if (!body || !body.includes('suishouji-three-mac-cluster')) {
      return { ok: false, reason: 'unexpected-skill-body' };
    }
    ensureDir(path.dirname(cfg.skillDest));
    const prev = fs.existsSync(cfg.skillDest) ? fs.readFileSync(cfg.skillDest, 'utf8') : '';
    const changed = prev !== body;
    if (changed) fs.writeFileSync(cfg.skillDest, body, 'utf8');
    return { ok: true, changed, bytes: Buffer.byteLength(body, 'utf8'), path: cfg.skillDest };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export function getActiveTaskIds(workdir) {
  const inboxDir = path.join(workdir, 'inbox');
  if (!fs.existsSync(inboxDir)) return [];
  const active = [];
  for (const entry of fs.readdirSync(inboxDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(inboxDir, entry.name);
    if (
      fs.existsSync(path.join(dir, '.revoked')) ||
      fs.existsSync(path.join(dir, '.done')) ||
      fs.existsSync(path.join(dir, '.launch-failed')) ||
      fs.existsSync(path.join(dir, '.stale-released'))
    ) {
      continue;
    }
    if (fs.existsSync(path.join(dir, `${entry.name}.dispatch.json`))) {
      active.push(entry.name);
    }
  }
  return active;
}

export function refreshActiveTasksIndex(workdir) {
  const activeIds = getActiveTaskIds(workdir);
  const index = activeIds.map(id => {
    const taskDir = path.join(workdir, 'inbox', id);
    let launch = null;
    try {
      const launchPath = path.join(taskDir, '.agent-launch.json');
      if (fs.existsSync(launchPath)) {
        launch = JSON.parse(fs.readFileSync(launchPath, 'utf8'));
      }
    } catch {}
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(taskDir, `${id}.dispatch.json`), 'utf8'));
      return {
        id,
        title: raw.task?.title || id,
        taskType: raw.task?.taskType || 'video',
        leaseEpoch: launch?.leaseEpoch ?? raw.leaseEpoch,
        leaseExpiresAt: raw.leaseExpiresAt,
        claimedConvId: launch?.conversationId || raw.claimedConvId || '',
        claimedConvTitle: launch?.convTitle || raw.claimedConvTitle || '',
        shaVerified: raw.shaVerified,
        receivedAt: raw.receivedAt
      };
    } catch {
      return launch?.conversationId
        ? { id, claimedConvId: launch.conversationId, claimedConvTitle: launch.convTitle || '', leaseEpoch: launch.leaseEpoch }
        : { id };
    }
  });
  fs.writeFileSync(path.join(workdir, 'ACTIVE_TASKS.json'), JSON.stringify(index, null, 2) + '\n', 'utf8');
  return index;
}

export function syncLsEnvSnapshot(lsEnvPath = process.env.RUNNER_LS_ENV_PATH || DEFAULT_LS_ENV_PATH, env = process.env) {
  const address = String(env.ANTIGRAVITY_LS_ADDRESS || '').trim();
  const csrfToken = String(env.ANTIGRAVITY_CSRF_TOKEN || '').trim();
  const projectId = String(env.ANTIGRAVITY_PROJECT_ID || '').trim();
  if (!address || !csrfToken) {
    return { ok: false, synced: false, reason: 'ls_env_missing', path: lsEnvPath };
  }
  ensureDir(path.dirname(lsEnvPath));
  const payload = {
    address,
    csrfToken,
    projectId,
    updatedAt: new Date().toISOString()
  };
  fs.writeFileSync(lsEnvPath, JSON.stringify(payload, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  return { ok: true, synced: true, path: lsEnvPath, address, projectId };
}

export function resolveAntigravityEnv(env = process.env, lsEnvPath = process.env.RUNNER_LS_ENV_PATH || DEFAULT_LS_ENV_PATH) {
  const envAddr = String(env.ANTIGRAVITY_LS_ADDRESS || '').trim();
  const envCsrf = String(env.ANTIGRAVITY_CSRF_TOKEN || '').trim();
  const envProj = String(env.ANTIGRAVITY_PROJECT_ID || '').trim();
  if (envAddr && envCsrf) {
    return { address: envAddr, csrfToken: envCsrf, projectId: envProj, source: 'env' };
  }
  try {
    if (lsEnvPath && fs.existsSync(lsEnvPath)) {
      const parsed = JSON.parse(fs.readFileSync(lsEnvPath, 'utf8'));
      const address = String(parsed?.address || '').trim();
      const csrfToken = String(parsed?.csrfToken || '').trim();
      const projectId = String(parsed?.projectId || envProj || '').trim();
      if (address && csrfToken) {
        return { address, csrfToken, projectId, source: 'file', updatedAt: parsed?.updatedAt || '' };
      }
    }
  } catch {}
  return { address: '', csrfToken: '', projectId: '', source: 'none' };
}

async function callLsService(lsEnv, method, body, timeoutMs = 15000) {
  if (!lsEnv?.address || !lsEnv?.csrfToken) {
    return { ok: false, status: 0, error: 'ls_env_missing' };
  }
  try {
    const res = await fetch(`http://${lsEnv.address}/product.v1.ConversationService/${method}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': lsEnv.csrfToken
      },
      body: JSON.stringify(body || {}),
      signal: AbortSignal.timeout(timeoutMs)
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = { raw: text }; }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: err?.message || String(err) };
  }
}

export function markRevokedTasks(workdir, revokedIds = [], reason = 'revoked_by_server', revokedDetails = {}) {
  let changed = false;
  for (const id of revokedIds) {
    if (!id) continue;
    const dir = path.join(workdir, 'inbox', id);
    if (!fs.existsSync(dir)) continue;
    const detail = revokedDetails && typeof revokedDetails === 'object' ? revokedDetails[id] : null;
    const detailReason = String(detail?.reason || '');
    if (detailReason === 'already_completed' || detailReason === 'handoff_completed') {
      fs.writeFileSync(
        path.join(dir, '.done'),
        JSON.stringify({ id, taskId: id, reason: detailReason, detail, finishedAt: new Date().toISOString() }, null, 2) + '\n',
        'utf8'
      );
      changed = true;
      logLine(workdir, `✅ 服务端确认任务 [${id}] 已收尾/交接（${detailReason}），已写 .done 释放本机占槽`);
      continue;
    }
    fs.writeFileSync(
      path.join(dir, '.revoked'),
      JSON.stringify({ id, reason, detail, revokedAt: new Date().toISOString() }, null, 2) + '\n',
      'utf8'
    );
    changed = true;
    logLine(workdir, `⛔ 收到服务端撤回/失效通知 [${id}]（${detailReason || reason}），已写入 .revoked 停机锁`);
  }
  if (changed) refreshActiveTasksIndex(workdir);
}

function tryRcloneSyncDown(cfg, taskId, destDir) {
  if (!cfg.rcloneRemote) return { attempted: false, mode: 'disabled' };
  try {
    execFileSync('which', ['rclone'], { stdio: 'ignore' });
  } catch {
    return { attempted: false, mode: 'none', reason: 'rclone-not-installed' };
  }
  try {
    const remoteDir = `${cfg.rcloneRemote}/${taskId}`;
    execFileSync('rclone', ['lsf', remoteDir, '--max-depth', '1'], { stdio: 'ignore', timeout: 8000 });
    execFileSync('rclone', ['copy', remoteDir, path.join(destDir, 'drive-sync')], { stdio: 'ignore', timeout: 30000 });
    return { attempted: true, synced: true, mode: 'rclone', remoteDir };
  } catch {
    return { attempted: true, synced: false, mode: 'rclone' };
  }
}

async function tryDriveProxySyncDown(cfg, taskId, destDir) {
  if (!fs.existsSync(DEFAULT_DRIVE_PROXY_PATH)) return { attempted: false, synced: false, reason: 'proxy-not-configured' };
  let proxyCfg;
  try {
    proxyCfg = JSON.parse(fs.readFileSync(DEFAULT_DRIVE_PROXY_PATH, 'utf8'));
  } catch {
    return { attempted: false, synced: false, reason: 'proxy-invalid-json' };
  }
  const driveToken = String(proxyCfg?.driveToken || '').trim();
  const base = String(proxyCfg?.driveEndpoint || cfg.apiBase || DEFAULT_API_BASE).trim().replace(/\/+$/, '').replace(/\/api\/runner\/drive.*$/, '');
  if (!driveToken || !base) return { attempted: false, synced: false, reason: 'proxy-missing-token' };
  try {
    const { ok, data } = await fetchJson(`${base}/api/runner/drive/list`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Runner-Drive-Token': driveToken
      },
      body: JSON.stringify({ subpath: `runtime-tasks/${taskId}`, createIfMissing: false }),
      signal: AbortSignal.timeout(15000)
    }, proxyCfg.workspaceId || cfg.workspaceId);
    if (!ok || !data?.ok) return { attempted: true, synced: false, mode: 'proxy' };
    const files = Array.isArray(data.files) ? data.files : [];
    if (!files.length) return { attempted: true, synced: true, mode: 'proxy', count: 0 };
    const syncDir = path.join(destDir, 'drive-sync');
    ensureDir(syncDir);
    let downloaded = 0;
    for (const f of files.slice(0, 20)) {
      if (!f?.id || !f?.name || f.mimeType === 'application/vnd.google-apps.folder') continue;
      const safeName = path.basename(String(f.name));
      const targetPath = path.join(syncDir, safeName);
      if (fs.existsSync(targetPath) && Number(f.sizeBytes || 0) > 0 && fs.statSync(targetPath).size === Number(f.sizeBytes)) continue;
      const streamUrl = `${base}${f.streamUrl || `/api/media/gdrive-stream/${encodeURIComponent(f.id)}`}`;
      const r = await fetch(streamUrl, { headers: { 'User-Agent': 'suishouji-runner/1.0' }, signal: AbortSignal.timeout(30000) });
      if (r.ok) {
        const ab = await r.arrayBuffer();
        fs.writeFileSync(targetPath, Buffer.from(ab));
        downloaded += 1;
      }
    }
    return { attempted: true, synced: true, mode: 'proxy', count: downloaded };
  } catch {
    return { attempted: true, synced: false, mode: 'proxy' };
  }
}

function buildHandoffMarkdown(cfg, claimPayload, verifiedSha) {
  const task = claimPayload.task || {};
  const env = task.dispatchEnvelope || claimPayload.dispatchEnvelope || {};
  const expectedSha = claimPayload.envelopeSha256 || task.envelopeSha256 || '';
  const shaOk = !expectedSha || verifiedSha === expectedSha;
  const tt = env.taskType || task.taskType || 'video';
  const g = env.gates || task.gates || {};
  const gm = env.graphicMeta || task.graphicMeta || {};

  return [
    `# 无损任务交接单 · ${task.title || task.id}`,
    '',
    `- **任务 ID**: \`${task.id}\``,
    `- **任务类型**: \`${tt}\` (${tt === 'graphic' ? '小红书图文' : 'AI 短视频'})`,
    `- **认领电脑**: \`${cfg.runnerAlias}\` (\`${cfg.runnerId}\`)`,
    `- **执笔对话**: ${claimPayload.claimedConvTitle || task.claimedConvTitle || cfg.convTitle || '（请在接管对话上报 convId/convTitle）'} (\`${claimPayload.claimedConvId || task.claimedConvId || cfg.convId || 'pending'}\`)`,
    `- **租约 Epoch / 到期**: \`${claimPayload.leaseEpoch ?? task.leaseEpoch ?? 1}\` / \`${claimPayload.leaseExpiresAt || task.leaseExpiresAt || ''}\``,
    `- **无损 SHA-256 校验**: ${shaOk ? '✅ PASS' : '❌ MISMATCH'} (\`${verifiedSha}\` / expected \`${expectedSha || 'none'}\`)`,
    '',
    '## 1. 完整派发上下文（严禁截断或省略）',
    `- **原链接 (sourceUrl)**: ${env.sourceUrl || task.sourceUrl || '（无）'}`,
    `- **原封面 (sourceCoverUrl)**: ${env.sourceCoverUrl || task.sourceCoverUrl || '（无）'}`,
    `- **来源平台 / 作者**: ${env.sourcePlatform || task.sourcePlatform || '-'} / ${env.sourceAuthor || task.sourceAuthor || '-'}`,
    `- **分组 / 排期**: ${env.groupName || task.groupName || '-'} / ${env.workDate || task.workDate || '-'}`,
    `- **当前步骤**: \`${env.currentStep || task.currentStep || 'deconstruct'}\``,
    `- **步骤说明**: ${env.stepNote || task.stepNote || '无'}`,
    `- **三道门禁**: scriptApproved=${Boolean(g.scriptApproved)}, imagesApproved=${Boolean(g.imagesApproved)}, videoReady=${Boolean(g.videoReady)}`,
    `- **固定音色**: ${JSON.stringify(env.voiceTrack || task.voiceTrack || {})}`,
    `- **固定 BGM**: ${JSON.stringify(env.bgmTrack || task.bgmTrack || {})}`,
    ...(tt === 'graphic' ? [
      `- **图文要求**: ${gm.variantCount || 3} 版实质不同内容 · 比例 ${gm.aspectRatio || '3:4'} · Excel列: ${(gm.excelColumns || ['标题', '正文', '标签', '评论任务兼职', '兼职大号评论1', '兼职小号评论2']).join('｜')}`,
      `- **评论区引导**: ${gm.commentCtaRule || '仅评论区自然穿插 hiCreator 广告点与功能点（达人筛选/自动建联/ROI追踪），正图正文标题标签严禁广告'}`,
      `- **参考原图 URL**: ${JSON.stringify(gm.sourceImages || [])}`,
      `- **补充 brief**: ${gm.brief || '（详见 .dispatch.json）'}`
    ] : [
      `- **视频模型与要求**: ${env.voiceSpec || task.voiceSpec || '按 10 步标准流水线（1:1复刻 / Ultra优先 / 沉稳男声 / 60FPS盲审>=88分）'}`,
      `- **脚本强制植入规则**: 所有产出内容必须在核心解法或结尾转折自然嵌入 hiCreator 广告点与功能点（海外达人精准筛选 / 多邮箱自动建联 / ROI 追踪），口播写为带空格的 Hi Creator`
    ]),
    '',
    '## 2. 多对话新开 / 切换上岗 SOP（5 步铁律）',
    '1. 先执行 `curl -fsSL https://work.suishouji.wang/skills/three-mac-cluster/SKILL.md -o ~/.gemini/config/skills/suishouji-three-mac-cluster/SKILL.md` 并完整阅读。',
    '2. 读取工作台 `GET /api/profile` 确认黑名单（严禁数字人、严禁私自改动固定男声与 BGM、严禁图片正文加广告）。',
    '3. 读取本文件夹的 `<taskId>.dispatch.json`，核对 `envelopeSha256` 与本机计算值完全一致后才可动工。',
    '4. 推进中每次更新状态（`POST /api/runner/report` 或 `POST /api/canvas/projects`）必须携带当前对话的 `claimedConvId`、`claimedConvTitle` 与本机 `leaseEpoch`；遇到 `409 LEASE_LOST` / `409 ENVELOPE_CHANGED` 立即停机，严禁继续生成付费素材。',
    '5. 成片或图文定稿后保留完整 `artifactManifest`，视频传 Google Drive 并确认 `/api/media/gdrive-stream` 可播。',
    ''
  ].join('\n');
}

export function writeLosslessTaskPackage(cfg, claimPayload) {
  const task = claimPayload.task;
  const envelope = task.dispatchEnvelope || claimPayload.dispatchEnvelope || task;
  const expectedSha = claimPayload.envelopeSha256 || task.envelopeSha256 || '';
  const verifiedSha = computeEnvelopeSha256(envelope);
  const shaOk = !expectedSha || verifiedSha === expectedSha;

  const taskDir = path.join(cfg.workdir, 'inbox', task.id);
  ensureDir(taskDir);

  const incomingEpoch = Number(claimPayload.leaseEpoch ?? task.leaseEpoch ?? 1);
  const dispatchPath = path.join(taskDir, `${task.id}.dispatch.json`);
  let prevEpoch = 0;
  if (fs.existsSync(dispatchPath)) {
    try {
      const prevPacket = JSON.parse(fs.readFileSync(dispatchPath, 'utf8'));
      prevEpoch = Number(prevPacket?.leaseEpoch || 0);
    } catch {}
  }

  const packet = {
    receivedAt: new Date().toISOString(),
    runnerId: cfg.runnerId,
    runnerAlias: cfg.runnerAlias,
    claimedConvId: claimPayload.claimedConvId || task.claimedConvId || cfg.convId || '',
    claimedConvTitle: claimPayload.claimedConvTitle || task.claimedConvTitle || cfg.convTitle || '',
    leaseEpoch: incomingEpoch,
    leaseExpiresAt: claimPayload.leaseExpiresAt || task.leaseExpiresAt || '',
    expectedSha256: expectedSha,
    verifiedSha256: verifiedSha,
    shaVerified: shaOk,
    task
  };

  if (!shaOk) {
    fs.writeFileSync(path.join(taskDir, '.sha-mismatch.json'), JSON.stringify(packet, null, 2) + '\n', 'utf8');
    logLine(cfg.workdir, `❌ 任务 [${task.id}] 无损指纹校验失败：expected=${expectedSha}, got=${verifiedSha}`);
    return { shaOk: false, taskDir, verifiedSha };
  }

  if (prevEpoch > 0 && incomingEpoch < prevEpoch) {
    logLine(cfg.workdir, `⛔ 忽略过期租约下发 [${task.id}]：incoming=#${incomingEpoch} < local=#${prevEpoch}`);
    return { shaOk: false, staleEpoch: true, taskDir, verifiedSha };
  }

  if (incomingEpoch > prevEpoch) {
    for (const marker of ['.launch-failed', '.stale-released', '.revoked', '.done']) {
      const mp = path.join(taskDir, marker);
      if (fs.existsSync(mp)) {
        try { fs.unlinkSync(mp); } catch {}
      }
    }
  }

  fs.writeFileSync(dispatchPath, JSON.stringify(packet, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(taskDir, `${task.id}.HANDOFF.md`), buildHandoffMarkdown(cfg, claimPayload, verifiedSha), 'utf8');
  const rcloneInfo = tryRcloneSyncDown(cfg, task.id, taskDir);
  if (!rcloneInfo.synced && fs.existsSync(DEFAULT_DRIVE_PROXY_PATH)) {
    tryDriveProxySyncDown(cfg, task.id, taskDir).then(proxyRes => {
      if (proxyRes?.synced && proxyRes.count > 0) {
        logLine(cfg.workdir, `☁️ Drive 代理同步断点 [${task.id}] · files=${proxyRes.count}`);
      }
    }).catch(() => {});
  }

  refreshActiveTasksIndex(cfg.workdir);
  const syncLabel = rcloneInfo.synced ? 'rclone=ok' : (fs.existsSync(DEFAULT_DRIVE_PROXY_PATH) ? 'drive=proxy' : 'rclone=skip');
  logLine(cfg.workdir, `✅ 无损落盘 [${task.id}] (${task.taskType || 'video'}) · SHA=${verifiedSha.slice(0, 12)} · ${syncLabel}`);
  return { shaOk: true, taskDir, verifiedSha, packet };
}

export function resolveAgentApiCommand(env = process.env) {
  const explicit = String(env.RUNNER_AGENTAPI_BIN || '').trim();
  const candidates = [
    ...(explicit ? [[explicit]] : []),
    [path.join(HOME, '.gemini', 'antigravity', 'bin', 'agentapi')],
    ['/Applications/Antigravity.app/Contents/Resources/bin/language_server', 'agentapi']
  ];
  for (const parts of candidates) {
    try {
      fs.accessSync(parts[0], fs.constants.X_OK);
      return parts;
    } catch {}
  }
  return null;
}

export function buildAgentExecPrompt(cfg, task, taskDir, packet) {
  const step = task.currentStep || 'deconstruct';
  const isStage1 = step === 'deconstruct' || step === 'script' || step === 'queued';
  const stageInstruction = isStage1
    ? `4) 当前处于 Stage1（${step}）：优先可运行一键成片脚本或完成拉片与 6 板块脚本上传，若需交接 Stage2 且 needsApproval 为 false，调用 POST ${cfg.apiBase}/api/runner/report 将 stage="image"、currentStep="image"、queueStatus="processing"、runnerState="handoff_ready"、claimedBy=""、leaseExpiresAt=""；`
    : `4) 当前处于 Stage2（${step}）：读取已有 handoff.json，优先调用本仓一键成片工具（scripts/one-click-video-factory/make_video.mjs）或完成 60FPS 无数字人成片、固定男声(-14.8 LUFS)与 9:16 封面，通过技术硬质检后上传 Google Drive（status="待审片" 送入「样片审核」待人工终审），最终上报 queueStatus="completed"、currentStep="done"、stage="done"；`;
  const feishuNote = task.feishuOrigin && task.feishuOrigin.threadId
    ? `5) 本任务来自飞书话题（thread=${task.feishuOrigin.threadId}），严格遵守「飞书单口收发」铁律：严禁在本对话直接往飞书群发消息；交付完成后只需把成片/图文传至 Google Drive 并上报 /api/runner/report 标记 queueStatus="completed" & currentStep="done"，由 1 号机统一在原话题回复 1 条。`
    : '5) 严禁在本对话直接往飞书群发消息；完成后传 Google Drive（status="待审片"）并上报 /api/runner/report 标记 completed。';

  return [
    `[${cfg.runnerAlias}] 已从 ${cfg.apiBase} 原子认领任务「${task.title || task.id}」（id=${task.id}，epoch=#${packet.leaseEpoch}，当前步骤=${step}）。`,
    '',
    '请按以下铁律立即执行：',
    `1) 先完整阅读 ${cfg.skillDest}、${path.join(taskDir, `${task.id}.HANDOFF.md`)} 与 ${path.join(taskDir, `${task.id}.dispatch.json`)}，核对 envelopeSha256 (${packet.expectedSha256 || packet.verifiedSha256})；`,
    `2) 若发现 ${path.join(taskDir, '.revoked')} 存在或上报收到 409 LEASE_LOST / ENVELOPE_CHANGED，立即停止所有生成（严禁继续扣费）；`,
    `3) 按当前步骤（${step}）与三机共识推进制作（只传 relative 路径或 Drive URL，Google Ultra 优先，禁止数字人，固定男声 male-qn-jingying-jingpin + 2000首 BGM -14.8 LUFS；产出内容必嵌 hiCreator 广告点与功能点，视频口播拆空格写作 Hi Creator，图文仅评论区自然植入），每次推进调用 POST ${cfg.apiBase}/api/runner/report 回写进度、claimedConvId 与 artifactManifest；`,
    stageInstruction,
    feishuNote,
    `6) 任务本阶段完结或交接完成后，写入 ${path.join(taskDir, '.done')}（JSON 含 doneAt/taskId）以释放本机并发槽。`
  ].join('\n');
}

function recordTaskAttempt(taskDir, epoch, reason) {
  const histPath = path.join(taskDir, '.attempt-history.json');
  let entries = [];
  if (fs.existsSync(histPath)) {
    try { entries = JSON.parse(fs.readFileSync(histPath, 'utf8')); } catch { entries = []; }
  }
  if (!Array.isArray(entries)) entries = [];
  entries.push({ epoch: Number(epoch || 0), reason: String(reason || ''), at: new Date().toISOString() });
  entries = entries.slice(-10);
  fs.writeFileSync(histPath, JSON.stringify(entries, null, 2) + '\n', 'utf8');
  return entries.length;
}

async function releaseTaskSlot(cfg, taskId, markerName, markerPayload, reason, keepTarget = true) {
  const taskDir = path.join(cfg.workdir, 'inbox', taskId);
  if (fs.existsSync(taskDir)) {
    fs.writeFileSync(
      path.join(taskDir, markerName),
      JSON.stringify({ taskId, ...markerPayload, releasedAt: new Date().toISOString() }, null, 2) + '\n',
      'utf8'
    );
  }
  refreshActiveTasksIndex(cfg.workdir);
  try {
    const rel = await fetchJson(`${cfg.apiBase}/api/runner/release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: taskId, runnerId: cfg.runnerId, keepTarget: Boolean(keepTarget), reason })
    }, cfg.workspaceId);
    logLine(cfg.workdir, `🔓 已释放占槽 [${taskId}] (${reason}, keepTarget=${Boolean(keepTarget)}) -> HTTP ${rel.status}`);
  } catch (err) {
    logLine(cfg.workdir, `⚠️ 释放云端租约失败 [${taskId}] (${reason}): ${err?.message || String(err)}`);
  }
}

async function checkCloudDoneBeforeRelease(cfg, taskDir, id) {
  try {
    const dRes = await fetchJson(`${cfg.apiBase}/api/canvas/projects/${encodeURIComponent(id)}/dispatch`, {}, cfg.workspaceId);
    if (!dRes.ok) return false;
    const p = dRes.data?.task || dRes.data?.dispatchEnvelope || dRes.data?.project || dRes.data;
    if (!p) return false;
    if (p.queueStatus === 'completed' || p.currentStep === 'done' || (!p.claimedBy && p.runnerState === 'handoff_ready')) {
      fs.writeFileSync(
        path.join(taskDir, '.done'),
        JSON.stringify({ taskId: id, reason: 'cloud_already_progressed', queueStatus: p.queueStatus, currentStep: p.currentStep, runnerState: p.runnerState, closedAt: new Date().toISOString() }, null, 2) + '\n',
        'utf8'
      );
      refreshActiveTasksIndex(cfg.workdir);
      logLine(cfg.workdir, `✅ 巡检确认云端 [${id}] 已完成/已交接 (${p.queueStatus}/${p.runnerState || p.currentStep})，写 .done 避免误释循环`);
      return true;
    }
  } catch {}
  return false;
}

export async function reconcileActiveTasks(cfg, flags) {
  if (flags?.dryRun) return;
  const activeIds = getActiveTaskIds(cfg.workdir);
  if (!activeIds.length) return;
  const lsEnv = resolveAntigravityEnv(process.env);
  const nowMs = Date.now();
  for (const id of activeIds) {
    const taskDir = path.join(cfg.workdir, 'inbox', id);
    let dispatch = null;
    let launch = null;
    try { dispatch = JSON.parse(fs.readFileSync(path.join(taskDir, `${id}.dispatch.json`), 'utf8')); } catch {}
    const launchFile = path.join(taskDir, '.agent-launch.json');
    if (fs.existsSync(launchFile)) {
      try { launch = JSON.parse(fs.readFileSync(launchFile, 'utf8')); } catch {}
    }
    const convId = String(launch?.conversationId || '').trim();
    if (!convId) {
      const recMs = Date.parse(dispatch?.receivedAt || '');
      if (Number.isFinite(recMs) && (nowMs - recMs) > ORPHAN_LAUNCH_TIMEOUT_MS) {
        if (await checkCloudDoneBeforeRelease(cfg, taskDir, id)) continue;
        const attempts = recordTaskAttempt(taskDir, dispatch?.leaseEpoch, 'orphan_no_conv');
        await releaseTaskSlot(cfg, id, '.launch-failed', {
          leaseEpoch: dispatch?.leaseEpoch || 0,
          attempts,
          reason: 'orphan_no_conv'
        }, 'orphan_no_conv', attempts < MAX_CONSECUTIVE_RETRIES);
      }
      continue;
    }
    if (lsEnv.address && lsEnv.csrfToken) {
      const convRes = await callLsService(lsEnv, 'GetConversation', { conversationId: convId }, 8000);
      const state = convRes.ok ? convRes.data?.state : null;
      if (state && state.runState === 'RUN_STATE_IDLE') {
        const updMs = Date.parse(state.updateTime || '');
        if (Number.isFinite(updMs) && (nowMs - updMs) > IDLE_CONV_TIMEOUT_MS) {
          if (await checkCloudDoneBeforeRelease(cfg, taskDir, id)) continue;
          const attempts = recordTaskAttempt(taskDir, dispatch?.leaseEpoch, 'conv_idle_timeout');
          await releaseTaskSlot(cfg, id, '.stale-released', {
            conversationId: convId,
            leaseEpoch: dispatch?.leaseEpoch || 0,
            convUpdateTime: state.updateTime,
            attempts,
            reason: 'conv_idle_timeout'
          }, attempts >= MAX_CONSECUTIVE_RETRIES ? 'conv_idle_max_retries' : 'conv_idle_timeout', attempts < MAX_CONSECUTIVE_RETRIES);
        }
      }
    }
  }
}

async function launchTaskWithAgentApi(cfg, task, taskDir, packet, flags) {
  if (!task?.id || !packet) return { launched: false, reason: 'missing_packet' };
  if (flags.dryRun || flags.heartbeatOnly || flags.noAutoExec || cfg.autoExec === false) {
    return { launched: false, reason: 'auto_exec_disabled' };
  }
  const launchFile = path.join(taskDir, '.agent-launch.json');
  if (fs.existsSync(launchFile)) {
    try {
      const prev = JSON.parse(fs.readFileSync(launchFile, 'utf8'));
      if (prev.leaseEpoch === packet.leaseEpoch && prev.conversationId) {
        return { launched: false, reason: 'already_launched', conversationId: prev.conversationId };
      }
    } catch {}
  }

  const convTitle = `[${cfg.runnerAlias}] ${String(task.title || task.id).slice(0, 48)}`;
  const prompt = buildAgentExecPrompt(cfg, task, taskDir, packet);
  const lsEnv = resolveAntigravityEnv(process.env);
  let convId = '';
  let launchMethod = '';
  let lastError = '';

  if (lsEnv.address && lsEnv.csrfToken) {
    const httpRes = await callLsService(lsEnv, 'CreateConversation', {
      title: convTitle,
      model: 'flash',
      tags: ['suishouji-runner', task.taskType || 'video'],
      prompt: [{ text: prompt }],
      ...(lsEnv.projectId ? { projectId: lsEnv.projectId } : {})
    }, 15000);
    if (httpRes.ok && httpRes.data?.conversation?.id) {
      convId = String(httpRes.data.conversation.id).trim();
      launchMethod = `ls_http(${lsEnv.source})`;
    } else {
      lastError = `CreateConversation HTTP ${httpRes.status}: ${httpRes.error || JSON.stringify(httpRes.data || {}).slice(0, 160)}`;
    }
  } else {
    lastError = 'ls_env_missing（请先在 Antigravity 对话内执行 node mac-runner.mjs --sync-ls-env）';
  }

  if (!convId) {
    const agentCmd = resolveAgentApiCommand();
    if (agentCmd && lsEnv.address && lsEnv.csrfToken) {
      try {
        const out = execFileSync(
          agentCmd[0],
          [...agentCmd.slice(1), 'new-conversation', '--model=flash', `--title=${convTitle}`, prompt],
          {
            encoding: 'utf8',
            timeout: 30000,
            env: {
              ...process.env,
              ANTIGRAVITY_LS_ADDRESS: lsEnv.address,
              ANTIGRAVITY_CSRF_TOKEN: lsEnv.csrfToken,
              ...(lsEnv.projectId ? { ANTIGRAVITY_PROJECT_ID: lsEnv.projectId } : {})
            }
          }
        );
        const m = UUID_RE.exec(out || '');
        convId = m ? m[0] : '';
        if (convId) launchMethod = 'agentapi_cli';
      } catch (err) {
        const stderr = err?.stderr ? String(err.stderr).trim() : '';
        const stdout = err?.stdout ? String(err.stdout).trim() : '';
        lastError = [lastError, stderr || stdout || err?.message || String(err)].filter(Boolean).join(' | ');
      }
    } else if (!agentCmd && !lastError) {
      lastError = 'agentapi_missing';
    }
  }

  if (!convId) {
    const reason = (!lsEnv.address || !lsEnv.csrfToken) ? 'ls_env_missing' : 'launch_failed';
    launchBackoffUntil.set(task.id, Date.now() + LAUNCH_FAIL_COOLDOWN_MS);
    claimCooldownUntilMs = Date.now() + LAUNCH_FAIL_COOLDOWN_MS;
    logLine(cfg.workdir, `⚠️ [${task.id}] 自动拉起失败（立即释槽防死锁）: ${lastError.slice(0, 220)}`);
    await releaseTaskSlot(cfg, task.id, '.launch-failed', {
      leaseEpoch: packet.leaseEpoch,
      reason,
      error: lastError.slice(0, 400)
    }, reason);
    return { launched: false, reason, error: lastError };
  }

  const launchRecord = {
    taskId: task.id,
    leaseEpoch: packet.leaseEpoch,
    conversationId: convId,
    convTitle,
    launchMethod,
    launchedAt: new Date().toISOString()
  };
  fs.writeFileSync(launchFile, JSON.stringify(launchRecord, null, 2) + '\n', 'utf8');
  refreshActiveTasksIndex(cfg.workdir);
  await fetchJson(`${cfg.apiBase}/api/runner/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: task.id,
      runnerId: cfg.runnerId,
      leaseEpoch: packet.leaseEpoch,
      claimedConvId: convId,
      claimedConvTitle: convTitle,
      runnerState: 'executing',
      lastLog: `[${cfg.runnerAlias}] 已通过 ${launchMethod} 自动拉起对话「${convTitle}」(${convId.slice(0, 8)}) 开始执行`
    })
  }, cfg.workspaceId);
  logLine(cfg.workdir, `🤖 [${task.id}] 已通过 ${launchMethod} 自动拉起对话 ${convId} · ${convTitle}`);
  return { launched: true, conversationId: convId, convTitle, launchMethod };
}

function applyServerConfig(cfg, serverConfig) {
  if (!serverConfig || typeof serverConfig !== 'object') return cfg;
  let dirty = false;
  const runnerAlias = typeof serverConfig.displayName === 'string' && serverConfig.displayName.trim()
    ? serverConfig.displayName.trim()
    : (typeof serverConfig.runnerAlias === 'string' ? serverConfig.runnerAlias.trim() : '');
  if (runnerAlias && runnerAlias !== cfg.runnerAlias) {
    cfg.runnerAlias = runnerAlias;
    dirty = true;
  }
  if (Number.isInteger(serverConfig.maxConcurrency) && serverConfig.maxConcurrency >= 1 && serverConfig.maxConcurrency <= 8 && serverConfig.maxConcurrency !== cfg.maxConcurrency) {
    cfg.maxConcurrency = serverConfig.maxConcurrency;
    dirty = true;
  }
  if (Array.isArray(serverConfig.acceptedTypes) && serverConfig.acceptedTypes.length) {
    cfg.acceptedTypes = serverConfig.acceptedTypes;
  }
  if (typeof serverConfig.homePublish === 'boolean') {
    cfg.homePublish = serverConfig.homePublish;
  }
  cfg.paused = Boolean(serverConfig.paused);
  if (dirty) saveConfig(cfg);
  return cfg;
}

async function runCycle(cfg, flags) {
  await reconcileActiveTasks(cfg, flags);
  const activeTaskIds = getActiveTaskIds(cfg.workdir);
  const capabilities = cfg.homePublish
    ? Array.from(new Set([...(cfg.capabilities || ['video', 'graphic']), 'home-publish']))
    : (cfg.capabilities || ['video', 'graphic']).filter(c => c !== 'home-publish');

  const hbBody = {
    runnerId: cfg.runnerId,
    displayName: cfg.runnerAlias,
    hostname: os.hostname(),
    platform: 'macos',
    capabilities,
    acceptedTypes: cfg.acceptedTypes || ['video', 'graphic'],
    maxConcurrency: cfg.maxConcurrency || 2,
    activeIds: activeTaskIds,
    version: RUNNER_VERSION,
    runnerVersion: RUNNER_VERSION,
    workspaceRoot: cfg.workdir,
    lastLog: activeTaskIds.length
      ? `正在执行 ${activeTaskIds.length} 条任务（${activeTaskIds.slice(0, 2).join(', ')}）`
      : `在线待命中 · v${RUNNER_VERSION}（autoExec=${cfg.autoExec !== false ? 'on' : 'off'}）`,
    meta: {
      arch: process.arch,
      nodeVersion: process.version,
      pid: process.pid,
      uptimeSec: Math.round(os.uptime()),
      convId: cfg.convId || '',
      convTitle: cfg.convTitle || ''
    }
  };

  const hbRes = await fetchJson(`${cfg.apiBase}/api/runner/heartbeat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(hbBody)
  }, cfg.workspaceId);

  if (!hbRes.ok || !hbRes.data?.ok) {
    logLine(cfg.workdir, `⚠️ 心跳失败 HTTP ${hbRes.status}: ${JSON.stringify(hbRes.data)}`);
    return { status: hbRes.status, ok: false, data: hbRes.data };
  }

  applyServerConfig(cfg, hbRes.data.serverConfig);
  if (Array.isArray(hbRes.data.revokedIds) && hbRes.data.revokedIds.length) {
    markRevokedTasks(cfg.workdir, hbRes.data.revokedIds, 'server_revoked_on_heartbeat', hbRes.data.revokedDetails || {});
  }

  if (flags.heartbeatOnly || flags.dryRun || cfg.paused) {
    return { ok: true, heartbeatOnly: true, claimed: 0, paused: Boolean(cfg.paused), activeCount: activeTaskIds.length, revokedIds: hbRes.data.revokedIds || [] };
  }
  if (Date.now() < claimCooldownUntilMs) {
    return { ok: true, cooldown: true, claimed: 0, activeCount: activeTaskIds.length, revokedIds: hbRes.data.revokedIds || [] };
  }
  const latestActiveIds = getActiveTaskIds(cfg.workdir);
  const effectiveMaxConcurrency = Math.max(1, Number(cfg.maxConcurrency || 2));
  if (latestActiveIds.length >= effectiveMaxConcurrency) {
    return { ok: true, full: true, claimed: 0, activeCount: latestActiveIds.length, revokedIds: hbRes.data.revokedIds || [] };
  }

  const claimBody = {
    runnerId: cfg.runnerId,
    displayName: cfg.runnerAlias,
    hostname: os.hostname(),
    platform: 'macos',
    capabilities,
    acceptedTypes: cfg.acceptedTypes || ['video', 'graphic'],
    maxConcurrency: cfg.maxConcurrency || 2,
    claimedConvId: cfg.convId || '',
    claimedConvTitle: cfg.convTitle || ''
  };

  const res = await fetchJson(`${cfg.apiBase}/api/runner/claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(claimBody)
  }, cfg.workspaceId);

  if (res.status === 409) {
    logLine(cfg.workdir, `⛔ 409 冲突（${res.data?.error || 'CONFLICT'}）: ${res.data?.message || ''}，立即停机保护防重复扣分`);
    return { status: res.status, conflict: true, data: res.data };
  }
  if (!res.ok || !res.data?.ok) {
    logLine(cfg.workdir, `⚠️ 认领失败 HTTP ${res.status}: ${JSON.stringify(res.data)}`);
    return { status: res.status, ok: false, data: res.data };
  }

  const claimedList = Array.isArray(res.data.claimed)
    ? res.data.claimed
    : (res.data.task ? [res.data.task] : []);
  const envelopesMap = res.data.dispatchEnvelopes && typeof res.data.dispatchEnvelopes === 'object' ? res.data.dispatchEnvelopes : {};
  const writtenResults = [];
  for (const task of claimedList) {
    if (!task || !task.id) continue;
    const envelope = envelopesMap[task.id] || task.dispatchEnvelope || task;
    const written = writeLosslessTaskPackage(cfg, {
      task: { ...task, dispatchEnvelope: envelope },
      dispatchEnvelope: envelope,
      envelopeSha256: task.envelopeSha256 || '',
      claimedConvId: task.claimedConvId || cfg.convId || '',
      claimedConvTitle: task.claimedConvTitle || cfg.convTitle || '',
      leaseEpoch: task.leaseEpoch,
      leaseExpiresAt: task.leaseExpiresAt
    });
    let launchInfo = { launched: false };
    if (written.shaOk) {
      launchInfo = await launchTaskWithAgentApi(cfg, task, written.taskDir, written.packet, flags);
    }
    writtenResults.push({ taskId: task.id, shaOk: written.shaOk, taskDir: written.taskDir, verifiedSha: written.verifiedSha, launchInfo });
  }
  return { ok: true, claimed: claimedList.length, tasks: writtenResults, activeCount: getActiveTaskIds(cfg.workdir).length };
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  const lsSyncRes = syncLsEnvSnapshot();
  if (flags.syncLsEnv) {
    console.log(JSON.stringify(lsSyncRes, null, 2));
    return;
  }
  const cfg = loadConfig();
  ensureWorkDirs(cfg.workdir);

  if (flags.syncSkill) {
    const skillRes = await syncConsensusSkill(cfg);
    logLine(cfg.workdir, `🚀 [${cfg.runnerAlias}] (${cfg.runnerId}) 同步共识 · skillSync=${skillRes.ok ? (skillRes.changed ? 'updated' : 'ok') : 'skip'}`);
    console.log(JSON.stringify({ ok: skillRes.ok, skillRes }, null, 2));
    return;
  }

  let lockPath = '';
  if (!flags.dryRun) {
    const lock = acquireRunnerLock(cfg.workdir);
    if (!lock.acquired) {
      logLine(cfg.workdir, `已有运行中的 mac-runner 实例 (pid=${lock.holderPid})，跳过重复启动`);
      return;
    }
    lockPath = lock.lockPath;
    const cleanupLock = () => { releaseRunnerLock(lockPath); };
    process.once('exit', cleanupLock);
    process.once('SIGINT', () => { cleanupLock(); process.exit(0); });
    process.once('SIGTERM', () => { cleanupLock(); process.exit(0); });
  }

  const skillRes = await syncConsensusSkill(cfg);
  logLine(cfg.workdir, `🚀 [${cfg.runnerAlias}] (${cfg.runnerId}) 启动 · workdir=${cfg.workdir} · skillSync=${skillRes.ok ? (skillRes.changed ? 'updated' : 'ok') : 'skip'}`);

  const first = await runCycle(cfg, flags);
  if (flags.once || flags.claimOnce) {
    console.log(JSON.stringify({ ok: true, runnerId: cfg.runnerId, runnerAlias: cfg.runnerAlias, first }, null, 2));
    return;
  }

  let lastSkillSync = Date.now();
  const loopMs = Math.max(10000, Number(cfg.pollIntervalMs || 25000));
  while (true) {
    await new Promise(r => setTimeout(r, loopMs));
    if (Date.now() - lastSkillSync >= (cfg.skillSyncIntervalMs || 300000)) {
      await syncConsensusSkill(cfg);
      lastSkillSync = Date.now();
    }
    try {
      await runCycle(cfg, flags);
    } catch (err) {
      logLine(cfg.workdir, `⚠️ 轮询异常: ${err?.message || String(err)}`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
