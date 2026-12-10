#!/usr/bin/env node
/**
 * 对话/本地脚本 -> 线上加工中心（/api/canvas/projects）统一幂等入库与进度回写工具。
 *
 * 用法示例：
 *   node scripts/upsert-processing-item.mjs \
 *     --title "AI一人公司拆解" \
 *     --url "https://www.douyin.com/video/123456" \
 *     --platform "抖音" --author "某AI博主" --likes 52000 \
 *     --status queued --group "对话爆款直入" \
 *     --conversation "8f876226-ce35-4afc-a4a0-110a815eb3f0"
 *
 *   # 批量导入 JSON 文件（数组）
 *   node scripts/upsert-processing-item.mjs --batch /tmp/items.json
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { mirrorToSecondaryTargets } from './dual-sync-targets.mjs';

const BASE = (process.env.SOLO_PREVIEW_BASE || 'https://work.suishouji.wang').replace(/\/$/, '');
const WORKSPACE_ID = process.env.SOLO_WORKSPACE_ID || 'a0000000-0000-4000-8000-000000000001';

const DEFAULT_PINNED_VOICE = {
  id: 'male-qn-jingying-jingpin',
  name: '精英青年音色-beta',
  lang: '中文',
  gender: '男声',
  scene: '商业干货/个人IP',
  pinned: true,
  speed: 1.14
};

const HICREATOR_SCRIPT_RULE = '脚本规则：所有产出的内容必嵌 hiCreator 广告点与功能点（海外达人精准筛选 / 多邮箱自动建联 / 回复率与 ROI 追踪），口播写作 Hi Creator。';

const DEFAULT_BGM_FALLBACK = [
  { id: 'bgm-0505', title: 'Plukx - Anyone can play guitar', artist: 'Plukx', style: '科技极简干货', durationText: '01:00', audioUrl: 'https://archive.org/download/IEAAP12/12Plukx-AnyoneCanPlayGuitar.mp3' },
  { id: 'bgm-0001', title: 'April Showers', artist: 'ProleteR', style: 'Lo-Fi 轻松律动', durationText: '04:29', audioUrl: 'https://archive.org/download/DWK123/ProleteR_-_01_-_April_Showers.mp3' }
];

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      out[key] = next;
      i++;
    } else {
      out[key] = true;
    }
  }
  return out;
}

function todayBeijingYMD() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function normalizeUrl(url) {
  return String(url || '').trim().split('?')[0].replace(/\/+$/, '');
}

export function deriveProjectId(item) {
  if (item.id && /^[A-Za-z0-9][A-Za-z0-9._-]{1,79}$/.test(String(item.id).trim())) {
    return String(item.id).trim();
  }
  const seed = normalizeUrl(item.sourceUrl || item.url) || String(item.title || '').trim();
  const hash = createHash('sha1').update(seed).digest('hex').slice(0, 12);
  const datePart = String(item.workDate || todayBeijingYMD()).replace(/-/g, '');
  return `cp-${datePart}-${hash}`;
}

async function fetchExistingProjects(base = BASE) {
  const res = await fetch(`${base}/api/canvas/projects`, {
    headers: { 'cache-control': 'no-store' },
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error(`GET /api/canvas/projects ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.projects) ? data.projects : [];
}

function buildDefaultNodes(item, id) {
  const nodes = [
    {
      id: `${id}-n1`,
      type: 'script',
      title: '1. 对标拆解与脚本文案',
      x: 40,
      y: 60,
      data: {
        prompt: item.notes || item.benchmark || `原视频：${item.title || ''}\n作者：${item.sourceAuthor || ''}\n链接：${item.sourceUrl || ''}`
      }
    },
    {
      id: `${id}-n2`,
      type: 'image',
      title: '2. 分镜首帧生图（Gemini 0积分）',
      x: 380,
      y: 60,
      data: {
        imageUrl: item.sourceCoverUrl || ''
      }
    },
    {
      id: `${id}-n3`,
      type: 'video',
      title: '3. Google Flow 1:1 复刻成片',
      x: 720,
      y: 60,
      data: {
        videoUrl: item.driveId ? `https://work.suishouji.wang/api/media/gdrive-stream/${item.driveId}` : '',
        localPath: item.localVideo || ''
      }
    }
  ];
  const edges = [
    { id: `${id}-e1`, from: `${id}-n1`, to: `${id}-n2` },
    { id: `${id}-e2`, from: `${id}-n2`, to: `${id}-n3` }
  ];
  return { nodes, edges };
}

export async function upsertProcessingItems(items, { base = BASE, workspaceId = WORKSPACE_ID, quiet = false } = {}) {
  const existingList = await fetchExistingProjects(base);
  const byId = new Map(existingList.map(p => [p.id, p]));
  const byUrl = new Map();
  for (const p of existingList) {
    const norm = normalizeUrl(p.sourceUrl);
    if (norm) byUrl.set(norm, p);
  }

  let maxOrder = existingList.reduce((acc, p) => Math.max(acc, Number.isSafeInteger(p.queueOrder) ? p.queueOrder : 0), 0);
  const results = [];

  for (const raw of items) {
    const sourceUrl = String(raw.sourceUrl || raw.url || '').trim();
    const matched = (raw.id && byId.get(raw.id)) || (sourceUrl ? byUrl.get(normalizeUrl(sourceUrl)) : null);
    let handoffData = null;
    if (raw.handoffJsonPath && !raw.handoffJsonPath.startsWith('http')) {
      try {
        const parsedHandoff = JSON.parse(await readFile(raw.handoffJsonPath, 'utf8'));
        if (parsedHandoff && typeof parsedHandoff === 'object') handoffData = parsedHandoff;
      } catch {
        /* ignore unreadable handoffJsonPath */
      }
    }
    const title = String(raw.title || matched?.title || handoffData?.title || '').trim();
    if (!title) continue;

    const id = matched ? matched.id : deriveProjectId({ ...raw, title });
    const workDate = String(raw.workDate || matched?.workDate || todayBeijingYMD()).slice(0, 10);
    const phase = String(raw.phase || '').trim().toLowerCase();
    const nowIso = new Date().toISOString();

    let queueStatus = raw.queueStatus || raw.status || matched?.queueStatus || 'queued';
    let currentStep = raw.currentStep || raw.step || matched?.currentStep || (queueStatus === 'queued' ? 'queued' : queueStatus === 'completed' ? 'done' : 'script');
    let stage = raw.stage || matched?.stage || (currentStep === 'done' ? 'done' : currentStep === 'video' ? 'video' : currentStep === 'images' ? 'images' : currentStep);
    let statusLabel = queueStatus === 'completed' ? '已完成' : queueStatus === 'processing' ? '进行中' : queueStatus === 'paused' ? '已暂停' : queueStatus === 'waiting_review' ? '待定稿' : '待加工';
    let gates = matched?.gates && typeof matched.gates === 'object'
      ? { ...matched.gates }
      : { scriptApproved: false, imagesApproved: false, videoReady: false };
    let directorApprovedAt = String(raw.directorApprovedAt || matched?.directorApprovedAt || '').slice(0, 40);

    if (phase === 'stage1') {
      queueStatus = raw.queueStatus || raw.status || 'processing';
      currentStep = raw.currentStep || raw.step || 'deconstruct';
      stage = raw.stage || currentStep;
      statusLabel = queueStatus === 'queued' ? '待加工' : '进行中';
    } else if (phase === 'handoff') {
      queueStatus = 'waiting_review';
      currentStep = 'script';
      stage = 'script';
      statusLabel = '编导定稿';
      gates = { ...gates, scriptApproved: true };
      if (!directorApprovedAt) directorApprovedAt = nowIso;
    } else if (phase === 'stage2') {
      queueStatus = raw.queueStatus || raw.status || 'processing';
      currentStep = raw.currentStep || raw.step || 'image';
      stage = raw.stage || currentStep;
      statusLabel = queueStatus === 'completed' ? '已完成' : '进行中';
      gates = { ...gates, scriptApproved: true };
      if (!directorApprovedAt) directorApprovedAt = nowIso;
    }

    if (!matched) maxOrder += 10;
    const defaults = buildDefaultNodes({ ...raw, title, sourceUrl }, id);
    const payload = {
      ...(matched || {}),
      id,
      title: title.slice(0, 160),
      workDate,
      groupName: String(raw.groupName || raw.group || matched?.groupName || '对话爆款直入').slice(0, 60),
      stage,
      status: statusLabel,
      queueStatus,
      queueOrder: Number.isSafeInteger(raw.queueOrder) ? raw.queueOrder : (matched?.queueOrder ?? maxOrder),
      currentStep,
      stepNote: String(raw.stepNote || raw.note || matched?.stepNote || (raw.conversation ? `来源对话 ${raw.conversation}` : '')).slice(0, 240),
      activeModel: String(raw.activeModel || matched?.activeModel || '').slice(0, 100),
      activeApi: String(raw.activeApi || matched?.activeApi || '').slice(0, 160),
      sourceUrl: sourceUrl || matched?.sourceUrl || '',
      sourceCoverUrl: String(raw.sourceCoverUrl || raw.cover || matched?.sourceCoverUrl || '').trim(),
      sourceLikes: Number.isSafeInteger(Number(raw.sourceLikes ?? raw.likes)) && Number(raw.sourceLikes ?? raw.likes) >= 0
        ? Number(raw.sourceLikes ?? raw.likes)
        : (matched?.sourceLikes ?? null),
      sourcePlatform: String(raw.sourcePlatform || raw.platform || matched?.sourcePlatform || '').slice(0, 40),
      sourceAuthor: String(raw.sourceAuthor || raw.author || matched?.sourceAuthor || '').slice(0, 100),
      benchmark: String(raw.benchmark || matched?.benchmark || '').slice(0, 500),
      notes: String(raw.notes || matched?.notes || (raw.localVideo ? `本机视频路径：${raw.localVideo} | ${HICREATOR_SCRIPT_RULE}` : HICREATOR_SCRIPT_RULE)).slice(0, 4000),
      conversationId: String(raw.conversationId || raw.conversation || matched?.conversationId || '').slice(0, 80),
      directorBriefPath: String(raw.directorBriefPath || matched?.directorBriefPath || '').slice(0, 400),
      handoffJsonPath: String(raw.handoffJsonPath || matched?.handoffJsonPath || '').slice(0, 400),
      stage1ConvId: String(raw.stage1ConvId || matched?.stage1ConvId || '').slice(0, 80),
      stage2ConvId: String(raw.stage2ConvId || matched?.stage2ConvId || '').slice(0, 80),
      directorApprovedAt,
      gates,
      localVideoPath: String(raw.localVideoPath || raw.localVideo || matched?.localVideoPath || '').slice(0, 400),
      voiceTrack: raw.voiceTrack || matched?.voiceTrack || DEFAULT_PINNED_VOICE,
      voiceSpec: String(raw.voiceSpec || matched?.voiceSpec || `MiniMax 固定男声 ${DEFAULT_PINNED_VOICE.id}（${DEFAULT_PINNED_VOICE.name}）· 1.14x · -14.8 LUFS`).slice(0, 200),
      bgmTrack: raw.bgmTrack || matched?.bgmTrack || DEFAULT_BGM_FALLBACK[0],
      characterSpec: raw.characterSpec || handoffData?.characterSpec || matched?.characterSpec || { mode: 'single', castCount: 1, lipSyncRule: '单人旁白限定嘴型' },
      sliceSpec: raw.sliceSpec || handoffData?.sliceSpec || matched?.sliceSpec || { totalDurationSec: 30, sliceSec: 5, sampleSec: 3, maxSliceSec: 15 },
      audioTrackMode: raw.audioTrackMode || handoffData?.audioTrackMode || matched?.audioTrackMode || 'continuous_full_track',
      layerPrioritySpec: raw.layerPrioritySpec || handoffData?.layerPrioritySpec || matched?.layerPrioritySpec || {
        separateBackgroundAndMotion: true,
        motionPriority: 'P0',
        motionPriorityRank: 1,
        bgCarouselPriority: 'P0',
        bgCarouselPriorityRank: 1,
        carouselIntervalSec: 3.5,
        maxStaticBgHoldSec: 4.5
      },
      motionDeconstruction: raw.motionDeconstruction || handoffData?.motionDeconstruction || matched?.motionDeconstruction || undefined,
      backgroundCore: raw.backgroundCore || handoffData?.backgroundCore || matched?.backgroundCore || undefined,
      scriptTable: Array.isArray(raw.scriptTable) && raw.scriptTable.length
        ? raw.scriptTable
        : (Array.isArray(handoffData?.scriptTable) && handoffData.scriptTable.length
            ? handoffData.scriptTable
            : (Array.isArray(matched?.scriptTable) ? matched.scriptTable : [])),
      nodes: Array.isArray(raw.nodes) && raw.nodes.length ? raw.nodes : (Array.isArray(matched?.nodes) && matched.nodes.length ? matched.nodes : defaults.nodes),
      edges: Array.isArray(raw.edges) && raw.edges.length ? raw.edges : (Array.isArray(matched?.edges) && matched.edges.length ? matched.edges : defaults.edges)
    };

    const res = await fetch(`${base}/api/canvas/projects`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-workspace-id': workspaceId,
        origin: base
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000)
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`POST /api/canvas/projects (${id}) ${res.status}: ${text}`);
    const saved = JSON.parse(text).project;
    await mirrorToSecondaryTargets({
      primaryBase: base,
      path: '/api/canvas/projects',
      method: 'POST',
      body: saved,
      workspaceId
    });
    byId.set(saved.id, saved);
    if (saved.sourceUrl) byUrl.set(normalizeUrl(saved.sourceUrl), saved);
    results.push({ id: saved.id, title: saved.title, queueStatus: saved.queueStatus, updated: Boolean(matched) });
    if (!quiet) {
      console.log(`[${matched ? 'updated' : 'created'}] ${saved.id} | ${saved.queueStatus} | ${saved.title}`);
    }
  }
  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  let items = [];
  if (args.batch) {
    const raw = await readFile(args.batch, 'utf8');
    items = JSON.parse(raw);
    if (!Array.isArray(items)) throw new Error('--batch file must contain a JSON array');
  } else if (args.title || args.id) {
    items = [{
      id: args.id,
      title: args.title || '',
      phase: args.phase || '',
      sourceUrl: args.url || '',
      sourceCoverUrl: args.cover || '',
      sourcePlatform: args.platform || '',
      sourceAuthor: args.author || '',
      sourceLikes: args.likes !== undefined ? Number(args.likes) : undefined,
      groupName: args.group || '对话爆款直入',
      queueStatus: args.status || undefined,
      currentStep: args.step || undefined,
      stepNote: args.note || '',
      benchmark: args.benchmark || '',
      notes: args.notes || '',
      conversationId: args.conversation || '',
      directorBriefPath: args['brief-path'] || '',
      handoffJsonPath: args['handoff-path'] || '',
      stage1ConvId: args['stage1-conv'] || '',
      stage2ConvId: args['stage2-conv'] || '',
      localVideoPath: args['local-video'] || '',
      driveId: args['drive-id'] || '',
      workDate: args['work-date'] || undefined,
      voiceTrack: args['voice-id'] ? { id: args['voice-id'], name: args['voice-name'] || args['voice-id'], pinned: args['voice-id'] === 'male-qn-jingying-jingpin' } : undefined,
      bgmTrack: args['bgm-title'] ? { id: args['bgm-id'] || '', title: args['bgm-title'], style: args['bgm-style'] || '科技极简干货', audioUrl: args['bgm-url'] || '' } : undefined,
      characterSpec: args['character-spec'] ? JSON.parse(args['character-spec']) : undefined,
      sliceSpec: args['slice-spec'] ? JSON.parse(args['slice-spec']) : undefined,
      audioTrackMode: args['audio-track-mode'] || undefined,
      layerPrioritySpec: args['layer-priority-file']
        ? JSON.parse(await readFile(args['layer-priority-file'], 'utf8'))
        : (args['layer-priority'] ? JSON.parse(args['layer-priority']) : undefined),
      motionDeconstruction: args['motion-deconstruction-file']
        ? JSON.parse(await readFile(args['motion-deconstruction-file'], 'utf8'))
        : (args['motion-deconstruction'] ? JSON.parse(args['motion-deconstruction']) : undefined),
      backgroundCore: args['background-core-file']
        ? JSON.parse(await readFile(args['background-core-file'], 'utf8'))
        : (args['background-core'] ? JSON.parse(args['background-core']) : undefined),
      scriptTable: args['script-table-file'] ? JSON.parse(await readFile(args['script-table-file'], 'utf8')) : undefined
    }];
  } else {
    console.error('Usage: node scripts/upsert-processing-item.mjs --title "..." [--url ...] [--status queued|processing|completed] OR --batch file.json');
    process.exit(1);
  }
  const out = await upsertProcessingItems(items);
  console.log(JSON.stringify({ ok: true, count: out.length, items: out }, null, 2));
}
