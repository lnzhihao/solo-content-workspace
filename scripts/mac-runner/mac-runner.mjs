#!/usr/bin/env node
/**
 * 随手记工作台 · 3 台 Mac 集群通用跨机执行器（零硬编码本机路径）
 * - 支持 视频分身 1 号（家里 Air · 含 home-publish 社交发布独占）
 * - 支持 视频分身 2 号（本机 MBP · 协同并行生产）
 * - 支持 视频分身 3 号（家里 Mac #2 · 协同并行生产）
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

const RUNNER_VERSION = '2026.12.09.24';
const DEFAULT_API_BASE = 'https://work.suishouji.wang';
const HOME = os.homedir();
const DEFAULT_CONFIG_PATH = process.env.RUNNER_CONFIG || path.join(HOME, '.config', 'suishouji-runner', 'config.json');
const DEFAULT_WORKDIR = process.env.RUNNER_WORKDIR || path.join(HOME, 'suishouji-runner-work');
const DEFAULT_SKILL_DEST = path.join(HOME, '.gemini', 'config', 'skills', 'suishouji-three-mac-cluster', 'SKILL.md');
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function parseArgs(argv) {
  const flags = {
    once: false,
    dryRun: false,
    heartbeatOnly: false,
    syncSkill: false,
    claimOnce: false,
    noAutoExec: false
  };
  for (const arg of argv) {
    if (arg === '--once') flags.once = true;
    else if (arg === '--dry-run') flags.dryRun = true;
    else if (arg === '--heartbeat-only') flags.heartbeatOnly = true;
    else if (arg === '--sync-skill') flags.syncSkill = true;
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
      runnerAlias: explicitAlias || '视频分身 2 号 · 本机 MBP',
      homePublish: false,
      acceptedTypes: ['video', 'graphic'],
      capabilities: ['video', 'graphic'],
      maxConcurrency: Number(env.RUNNER_MAX_CONCURRENCY || 2)
    };
  }
  if (slot === '3' || low.includes('mac-home-2') || low.includes('clone-3')) {
    return {
      runnerId: explicitId || (slot === '3' ? 'mac-home-2.local' : (h || 'mac-home-2.local')),
      runnerAlias: explicitAlias || '视频分身 3 号 · 家里 Mac #2',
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

function getActiveTaskIds(workdir) {
  const inboxDir = path.join(workdir, 'inbox');
  if (!fs.existsSync(inboxDir)) return [];
  const active = [];
  for (const entry of fs.readdirSync(inboxDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(inboxDir, entry.name);
    if (fs.existsSync(path.join(dir, '.revoked')) || fs.existsSync(path.join(dir, '.done'))) continue;
    if (fs.existsSync(path.join(dir, `${entry.name}.dispatch.json`))) {
      active.push(entry.name);
    }
  }
  return active;
}

function markRevokedTasks(workdir, revokedIds = [], reason = 'revoked_by_server') {
  for (const id of revokedIds) {
    if (!id) continue;
    const dir = path.join(workdir, 'inbox', id);
    if (!fs.existsSync(dir)) continue;
    fs.writeFileSync(
      path.join(dir, '.revoked'),
      JSON.stringify({ id, reason, revokedAt: new Date().toISOString() }, null, 2) + '\n',
      'utf8'
    );
    logLine(workdir, `⛔ 收到服务端撤回/失效通知 [${id}]（${reason}），已写入 .revoked 停机锁`);
  }
}

function tryRcloneSyncDown(cfg, taskId, destDir) {
  if (!cfg.rcloneRemote) return { attempted: false };
  try {
    execFileSync('which', ['rclone'], { stdio: 'ignore' });
  } catch {
    return { attempted: false, reason: 'rclone-not-installed' };
  }
  try {
    const remoteDir = `${cfg.rcloneRemote}/${taskId}`;
    execFileSync('rclone', ['lsf', remoteDir, '--max-depth', '1'], { stdio: 'ignore', timeout: 8000 });
    execFileSync('rclone', ['copy', remoteDir, path.join(destDir, 'drive-sync')], { stdio: 'ignore', timeout: 30000 });
    return { attempted: true, synced: true, remoteDir };
  } catch {
    return { attempted: true, synced: false };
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

function writeLosslessTaskPackage(cfg, claimPayload) {
  const task = claimPayload.task;
  const envelope = task.dispatchEnvelope || claimPayload.dispatchEnvelope || task;
  const expectedSha = claimPayload.envelopeSha256 || task.envelopeSha256 || '';
  const verifiedSha = computeEnvelopeSha256(envelope);
  const shaOk = !expectedSha || verifiedSha === expectedSha;

  const taskDir = path.join(cfg.workdir, 'inbox', task.id);
  ensureDir(taskDir);

  const packet = {
    receivedAt: new Date().toISOString(),
    runnerId: cfg.runnerId,
    runnerAlias: cfg.runnerAlias,
    claimedConvId: claimPayload.claimedConvId || task.claimedConvId || cfg.convId || '',
    claimedConvTitle: claimPayload.claimedConvTitle || task.claimedConvTitle || cfg.convTitle || '',
    leaseEpoch: claimPayload.leaseEpoch ?? task.leaseEpoch ?? 1,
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

  fs.writeFileSync(path.join(taskDir, `${task.id}.dispatch.json`), JSON.stringify(packet, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(taskDir, `${task.id}.HANDOFF.md`), buildHandoffMarkdown(cfg, claimPayload, verifiedSha), 'utf8');
  const rcloneInfo = tryRcloneSyncDown(cfg, task.id, taskDir);

  // Refresh ACTIVE_TASKS.json index
  const activeIds = getActiveTaskIds(cfg.workdir);
  const index = activeIds.map(id => {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(cfg.workdir, 'inbox', id, `${id}.dispatch.json`), 'utf8'));
      return {
        id,
        title: raw.task?.title || id,
        taskType: raw.task?.taskType || 'video',
        leaseEpoch: raw.leaseEpoch,
        leaseExpiresAt: raw.leaseExpiresAt,
        claimedConvId: raw.claimedConvId,
        claimedConvTitle: raw.claimedConvTitle,
        shaVerified: raw.shaVerified,
        receivedAt: raw.receivedAt
      };
    } catch {
      return { id };
    }
  });
  fs.writeFileSync(path.join(cfg.workdir, 'ACTIVE_TASKS.json'), JSON.stringify(index, null, 2) + '\n', 'utf8');
  logLine(cfg.workdir, `✅ 无损落盘 [${task.id}] (${task.taskType || 'video'}) · SHA=${verifiedSha.slice(0, 12)} · rclone=${rcloneInfo.synced ? 'ok' : 'skip'}`);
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
  const feishuNote = task.feishuOrigin && task.feishuOrigin.threadId
    ? `4) 本任务来自飞书话题（thread=${task.feishuOrigin.threadId}），严格遵守「飞书单口收发」铁律：严禁在本对话直接往飞书群发消息；交付完成后只需把成片/图文传至 Google Drive 并上报 /api/runner/report 标记 queueStatus="completed" & currentStep="done"，由 1 号机统一在原话题回复 1 条。`
    : '4) 严禁在本对话直接往飞书群发消息；完成后传 Google Drive 并上报 /api/runner/report 标记 completed。';

  return [
    `[${cfg.runnerAlias}] 已从 ${cfg.apiBase} 原子认领任务「${task.title || task.id}」（id=${task.id}，epoch=#${packet.leaseEpoch}，当前步骤=${step}）。`,
    '',
    '请按以下铁律立即执行：',
    `1) 先完整阅读 ${cfg.skillDest}、${path.join(taskDir, `${task.id}.HANDOFF.md`)} 与 ${path.join(taskDir, `${task.id}.dispatch.json`)}，核对 envelopeSha256 (${packet.expectedSha256 || packet.verifiedSha256})；`,
    `2) 若发现 ${path.join(taskDir, '.revoked')} 存在或上报收到 409 LEASE_LOST / ENVELOPE_CHANGED，立即停止所有生成（严禁继续扣费）；`,
    `3) 按当前步骤（${step}）与三机共识推进制作（只传 relative 路径或 Drive URL，Google Ultra 优先，禁止数字人，固定男声 male-qn-jingying-jingpin + 2000首 BGM -14.8 LUFS；产出内容必嵌 hiCreator 广告点与功能点，视频口播拆空格写作 Hi Creator，图文仅评论区自然植入），每次推进调用 POST ${cfg.apiBase}/api/runner/report 回写进度、claimedConvId 与 artifactManifest；`,
    feishuNote,
    `5) 任务本阶段完结或交接完成后，写入 ${path.join(taskDir, '.done')}（JSON 含 doneAt/taskId）以释放本机并发槽。`
  ].join('\n');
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

  const agentCmd = resolveAgentApiCommand();
  if (!agentCmd) {
    logLine(cfg.workdir, `ℹ️ [${task.id}] 未找到 agentapi，仅落盘等待手动拉起对话`);
    return { launched: false, reason: 'agentapi_missing' };
  }

  const convTitle = `[${cfg.runnerAlias}] ${String(task.title || task.id).slice(0, 48)}`;
  const prompt = buildAgentExecPrompt(cfg, task, taskDir, packet);
  try {
    const out = execFileSync(
      agentCmd[0],
      [...agentCmd.slice(1), 'new-conversation', '--model=flash', `--title=${convTitle}`, prompt],
      { encoding: 'utf8', timeout: 30000 }
    );
    const m = UUID_RE.exec(out || '');
    const convId = m ? m[0] : '';
    const launchRecord = {
      taskId: task.id,
      leaseEpoch: packet.leaseEpoch,
      conversationId: convId,
      convTitle,
      launchedAt: new Date().toISOString()
    };
    fs.writeFileSync(launchFile, JSON.stringify(launchRecord, null, 2) + '\n', 'utf8');
    if (convId) {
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
          lastLog: `[${cfg.runnerAlias}] 已通过 agentapi 自动拉起对话「${convTitle}」(${convId.slice(0, 8)}) 开始执行`
        })
      }, cfg.workspaceId);
    }
    logLine(cfg.workdir, `🤖 [${task.id}] 已通过 agentapi 自动拉起对话 ${convId || '(created)'} · ${convTitle}`);
    return { launched: true, conversationId: convId, convTitle };
  } catch (err) {
    const msg = err?.message || String(err);
    logLine(cfg.workdir, `⚠️ [${task.id}] agentapi 拉起失败（保留落盘）: ${msg.slice(0, 160)}`);
    return { launched: false, reason: 'agentapi_error', error: msg };
  }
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
    markRevokedTasks(cfg.workdir, hbRes.data.revokedIds, 'server_revoked_on_heartbeat');
  }

  if (flags.heartbeatOnly || flags.dryRun || cfg.paused) {
    return { ok: true, heartbeatOnly: true, claimed: 0, paused: Boolean(cfg.paused), activeCount: activeTaskIds.length, revokedIds: hbRes.data.revokedIds || [] };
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
  const cfg = loadConfig();
  ensureWorkDirs(cfg.workdir);

  const skillRes = await syncConsensusSkill(cfg);
  logLine(cfg.workdir, `🚀 [${cfg.runnerAlias}] (${cfg.runnerId}) 启动 · workdir=${cfg.workdir} · skillSync=${skillRes.ok ? (skillRes.changed ? 'updated' : 'ok') : 'skip'}`);
  if (flags.syncSkill) {
    console.log(JSON.stringify({ ok: skillRes.ok, skillRes }, null, 2));
    return;
  }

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
