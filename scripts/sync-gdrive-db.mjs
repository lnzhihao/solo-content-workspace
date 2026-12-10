#!/usr/bin/env node
/**
 * Build and sync the 4 authoritative Google Drive JSON database files for solo-content-workspace:
 *   - db_media_videos.json
 *   - db_canvas_projects.json
 *   - db_ai_benchmarks.json
 *   - db_conversations.json
 *
 * Uses `gdrive mutate update` in-place when a file already exists, preserving permanent Drive File IDs.
 * Saves permanent Drive IDs to config/gdrive-db.json.
 */
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import os from 'node:os';
import { promisify } from 'node:util';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const HOME_DIR = os.homedir();
const VIDEO_DATA_DIR = process.env.VIDEO_DATA_DIR || resolve(HOME_DIR, 'Desktop', '视频');
const SHARD_TMP_DIR = resolve(os.tmpdir(), 'suishouji-bm-shards');
const PARENT_FOLDER_ID = '1ltcdd4og1PctipggHrzv5RxlTThfjbzi'; // suishouji-内容预览
const DB_FOLDER_NAME = 'suishouji-云端数据库';
const OUT_DIR = resolve(REPO_ROOT, 'data/gdrive-db');
const CONFIG_PATH = resolve(REPO_ROOT, 'config/gdrive-db.json');
const LIVE_BASE = process.env.SOLO_PREVIEW_BASE || 'https://work.suishouji.wang';
const WORKSPACE_ID = 'a0000000-0000-4000-8000-000000000001';

async function runGdrive(args, retries = 6) {
  let lastErr;
  for (let i = 1; i <= retries; i++) {
    try {
      const { stdout, stderr } = await execFileAsync('gdrive', args, { maxBuffer: 20 * 1024 * 1024, timeout: 180000 });
      return { stdout, stderr };
    } catch (err) {
      lastErr = err;
      const msg = String(err.stderr || err.message || '');
      if (i < retries && /rateLimitExceeded|403|429|500|503/.test(msg)) {
        await new Promise(r => setTimeout(r, i * 2500));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function shareAnyoneReader(fileId) {
  if (!fileId) return;
  try {
    await runGdrive(['mutate', 'share', fileId, '--type', 'anyone', '--role', 'reader', '--notify=false'], 4);
  } catch (err) {
    console.warn(`  [share warn] ${fileId}: ${err.message || err}`);
  }
}

async function ensureDbFolder(existingId) {
  if (existingId) {
    await shareAnyoneReader(existingId);
    return existingId;
  }
  const { stdout } = await runGdrive(['readonly', 'search', '--name-exact', DB_FOLDER_NAME, '--json']);
  const found = JSON.parse(stdout || '[]').find(x => x.mimeType === 'application/vnd.google-apps.folder');
  if (found?.id) {
    await shareAnyoneReader(found.id);
    return found.id;
  }
  const created = await runGdrive(['mutate', 'mkdir', DB_FOLDER_NAME, '--parent', PARENT_FOLDER_ID]);
  const m = created.stdout.match(/ID:\s*([A-Za-z0-9_-]+)/);
  if (!m) throw new Error(`Failed to create folder ${DB_FOLDER_NAME}: ${created.stdout}`);
  await shareAnyoneReader(m[1]);
  return m[1];
}

async function upsertDriveFile(folderId, filename, localPath, knownId) {
  let fileId = knownId || '';
  if (!fileId) {
    const { stdout } = await runGdrive(['readonly', 'ls', folderId, '--json']);
    const items = JSON.parse(stdout || '[]');
    const hit = items.find(x => x.name === filename);
    if (hit?.id) fileId = hit.id;
  }
  if (fileId) {
    await runGdrive(['mutate', 'update', fileId, localPath]);
    await shareAnyoneReader(fileId);
    console.log(`  [gdrive updated] ${filename} -> ${fileId}`);
    return fileId;
  }
  const { stdout } = await runGdrive(['mutate', 'upload', localPath, '--parent', folderId]);
  const m = stdout.match(/ID:\s*([A-Za-z0-9_-]+)/);
  if (!m) throw new Error(`Failed to upload ${filename}: ${stdout}`);
  fileId = m[1];
  await shareAnyoneReader(fileId);
  console.log(`  [gdrive created] ${filename} -> ${fileId}`);
  return fileId;
}

function normalizeVideo(raw) {
  const videoDriveId = raw.videoDriveId || '';
  const coverDriveId = raw.coverDriveId || '';
  const videoUrl = raw.videoUrl || raw.externalVideoUrl || (videoDriveId ? `https://drive.google.com/file/d/${videoDriveId}/preview` : '');
  const coverUrl = raw.coverUrl || raw.externalCoverUrl || (coverDriveId ? `https://drive.google.com/thumbnail?id=${coverDriveId}&sz=w800` : '');
  const downloadUrl = raw.downloadUrl || raw.externalDownloadUrl || (videoDriveId ? `https://drive.google.com/uc?export=download&id=${videoDriveId}` : videoUrl);
  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const idMatch = /(?:^|-)(\d{4})(\d{2})(\d{2})(?:-|$)/.exec(raw.id || '');
  const workDate = raw.workDate || (idMatch ? `${idMatch[1]}-${idMatch[2]}-${idMatch[3]}` : '2026-12-09');
  return {
    id: raw.id,
    title: raw.title || raw.id,
    groupName: raw.groupName || '成片',
    status: raw.status || '待审片',
    storageProvider: 'gdrive',
    workDate,
    videoSizeBytes: Number(raw.videoSizeBytes || raw.fileSizeBytes || 0),
    videoFileId: '',
    coverFileId: '',
    videoUrl,
    coverUrl,
    downloadUrl,
    durationText: raw.durationText || '',
    specText: raw.specText || '',
    douyinTitle: raw.douyinTitle || '',
    douyinBody: raw.douyinBody || '',
    douyinTags: raw.douyinTags || '',
    xhsTitle: raw.xhsTitle || '',
    xhsBody: raw.xhsBody || '',
    xhsTags: raw.xhsTags || '',
    notes: raw.notes || '',
    sourcePath: raw.sourcePath || raw.videoPath || '',
    ...(raw.requester ? { requester: raw.requester } : {}),
    ...(raw.actualCredits !== undefined ? { actualCredits: raw.actualCredits } : {}),
    ...(raw.creditsSource ? { creditsSource: raw.creditsSource } : {}),
    ...(raw.estimatedCredits !== undefined ? { estimatedCredits: raw.estimatedCredits } : {}),
    ...(raw.estimatedCreditsNote ? { estimatedCreditsNote: raw.estimatedCreditsNote } : {}),
    ...(raw.productionTime ? { productionTime: raw.productionTime } : {}),
    ...(raw.featured !== undefined ? { featured: Boolean(raw.featured) } : {}),
    ...(raw.priorityLabel ? { priorityLabel: raw.priorityLabel } : {}),
    ...(raw.bgmTrack ? { bgmTrack: raw.bgmTrack } : {}),
    ...(raw.voiceTrack ? { voiceTrack: raw.voiceTrack } : {}),
    ...(raw.reviewFeedback ? { reviewFeedback: raw.reviewFeedback } : {}),
    ...(raw.approvedBy ? { approvedBy: raw.approvedBy } : {}),
    ...(raw.approvedAt ? { approvedAt: raw.approvedAt } : {}),
    ...(raw.publishPlatform ? { publishPlatform: raw.publishPlatform } : {}),
    ...(raw.publishScheduleAt ? { publishScheduleAt: raw.publishScheduleAt } : {}),
    ...(raw.publishAccount ? { publishAccount: raw.publishAccount } : {}),
    ...(raw.publishedUrl ? { publishedUrl: raw.publishedUrl } : {}),
    ...(raw.publishedAt ? { publishedAt: raw.publishedAt } : {}),
    ...(raw.qaSummary ? { qaSummary: raw.qaSummary } : {}),
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || nowIso
  };
}

async function collectLocalVideos() {
  const videoMap = new Map();
  const manifestPaths = [
    resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/09-google-flow-bd02-08/manifest_b1_out.json'),
    resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/09-google-flow-bd02-08/manifest_b2_out.json'),
    resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/10-taiji-remake/taiji_manifest_out.json'),
    resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/11-schedule-tp002-014/batch_0_manifest_out.json'),
    resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/11-schedule-tp002-014/batch_1_manifest_out.json'),
    resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/11-schedule-tp002-014/batch_2_manifest_out.json'),
    resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/11-schedule-tp002-014/batch_3_manifest_out.json'),
    resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/12-v13-benchmarks/drive_uploaded.json'),
    resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/13-nana-bigao-1to1/upload_manifest_out.json'),
    resolve(VIDEO_DATA_DIR, 'nana-motion-studio/out/upload_manifest_out.json'),
    resolve(VIDEO_DATA_DIR, 'nana-motion-studio/out/upload_full_manifest_out.json'),
    resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/12-v13-benchmarks/build_cats_lipsync/drive_uploaded.json'),
    resolve(VIDEO_DATA_DIR, '20261209-10类AI万条与复刻/drive_uploaded_10.json')
  ];

  for (const p of manifestPaths) {
    if (!existsSync(p)) continue;
    try {
      const arr = JSON.parse(await fs.readFile(p, 'utf8'));
      if (!Array.isArray(arr)) continue;
      for (const item of arr) {
        if (!item?.id || !(item.videoDriveId || item.externalVideoUrl || item.videoUrl)) continue;
        videoMap.set(item.id, normalizeVideo(item));
      }
    } catch (err) {
      console.warn(`  [manifest skip] ${p}: ${err.message}`);
    }
  }

  // Mark legacy non-lipsync cat video as 已淘汰
  if (videoMap.has('vid-20261208-30')) {
    const oldCat = videoMap.get('vid-20261208-30');
    oldCat.status = '已淘汰';
    oldCat.notes = (oldCat.notes ? oldCat.notes + ' | ' : '') + '已由真对嘴型新标杆 vid-20261209-03 替代淘汰';
  }

  return [...videoMap.values()].sort((a, b) =>
    b.workDate.localeCompare(a.workDate) || b.id.localeCompare(a.id)
  );
}

async function collectLocalCanvasProjects() {
  const projects = new Map();
  const nowIso = new Date().toISOString();

  // New true lip-sync Cantonese dual-cat project
  const lipsyncPath = resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/12-v13-benchmarks/build_cats_lipsync/canvas_project_payload.json');
  if (existsSync(lipsyncPath)) {
    const p = JSON.parse(await fs.readFile(lipsyncPath, 'utf8'));
    p.createdAt = p.createdAt || nowIso;
    p.updatedAt = nowIso;
    projects.set(p.id, p);
  }

  // Ten AI categories 1:1 remake projects
  const tenCanvasPath = resolve(VIDEO_DATA_DIR, '20261209-10类AI万条与复刻/canvas_projects_10.json');
  if (existsSync(tenCanvasPath)) {
    const arr = JSON.parse(await fs.readFile(tenCanvasPath, 'utf8'));
    if (Array.isArray(arr)) {
      for (const p of arr) {
        if (!p?.id) continue;
        p.createdAt = p.createdAt || nowIso;
        p.updatedAt = nowIso;
        projects.set(p.id, p);
      }
    }
  }

  // Add dark-gold IP v13 benchmark & legacy cats project (marked 已淘汰)
  const v13UploadedPath = resolve(VIDEO_DATA_DIR, '20261208-昨晚个人助理任务/12-v13-benchmarks/drive_uploaded.json');
  if (existsSync(v13UploadedPath)) {
    const arr = JSON.parse(await fs.readFile(v13UploadedPath, 'utf8'));
    const ipRec = arr.find(x => x.id === 'vid-20261208-29');
    const catsRec = arr.find(x => x.id === 'vid-20261208-30');
    if (ipRec) {
      projects.set('cp-20261208-v13-ip', {
        id: 'cp-20261208-v13-ip',
        title: ipRec.title,
        workDate: '2026-12-08',
        groupName: '标杆样片 · v13动态',
        stage: 'done',
        status: '已出片',
        linkedVideoId: 'vid-20261208-29',
        queueStatus: 'completed',
        queueOrder: 2,
        currentStep: 'done',
        stepNote: `已合成 Veo 3.1 动态成片并上架内容预览 vid-20261208-29`,
        activeModel: 'Veo 3.1 (720p) + Gemini Keyframes + MiniMax male-qn-jingying',
        activeApi: 'Google Flow / Gemini / MiniMax TTS / Google Drive',
        sourceUrl: 'https://flow.google.com/project/eae2e3b5-6be3-4cae-b854-80a63d6f191d',
        sourceCoverUrl: ipRec.externalCoverUrl || '',
        sourcePlatform: '标杆样片 · 暗黑金Fintech风',
        sourceAuthor: 'xisha数字人内容工厂',
        gates: { scriptApproved: true, imagesApproved: true, videoReady: true },
        nodes: [
          { id: 'n1', type: 'script', title: '3镜脚本与金句规划', x: 60, y: 90, subtitle: '暗黑金Fintech动态风' },
          { id: 'n2', type: 'image', title: 'Gemini 3张关键帧', x: 340, y: 90, subtitle: 'ip_s01~s03 · 9:16', coverUrl: ipRec.externalCoverUrl || '' },
          { id: 'n3', type: 'video', title: 'Veo 3.1 动态合成', x: 620, y: 90, subtitle: '已出片 · 0:23', linkedVideoId: 'vid-20261208-29' }
        ],
        edges: [{ id: 'e1', from: 'n1', to: 'n2' }, { id: 'e2', from: 'n2', to: 'n3' }],
        createdAt: '2026-12-08T15:57:00.000Z',
        updatedAt: nowIso
      });
    }
    if (catsRec) {
      projects.set('cp-20261208-v13-cats', {
        id: 'cp-20261208-v13-cats',
        title: catsRec.title + '（旧版已淘汰）',
        workDate: '2026-12-08',
        groupName: '标杆样片 · v13动态',
        stage: 'done',
        status: '已淘汰',
        linkedVideoId: 'vid-20261208-30',
        queueStatus: 'completed',
        queueOrder: 99,
        currentStep: 'done',
        stepNote: '旧版默片贴配音与多胶囊封面已淘汰，请改看 cp-20261209-cats-lipsync / vid-20261209-03',
        activeModel: 'Veo 3.1 (720p)',
        activeApi: 'Google Flow / Google Drive',
        sourceCoverUrl: catsRec.externalCoverUrl || '',
        sourcePlatform: '标杆样片 · 已淘汰旧版',
        sourceAuthor: 'xisha数字人内容工厂',
        gates: { scriptApproved: true, imagesApproved: true, videoReady: true },
        nodes: [],
        edges: [],
        createdAt: '2026-12-08T15:57:00.000Z',
        updatedAt: nowIso
      });
    }
  }

  return [...projects.values()].sort((a, b) =>
    String(b.workDate || '').localeCompare(String(a.workDate || '')) ||
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  );
}

function normBenchmarkUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  return s.split('?')[0].replace(/\/+$/, '');
}

function defaultDerivedSourceUrl(id) {
  const s = String(id || '');
  if (s.startsWith('dy-')) return `https://www.douyin.com/video/${s.slice(3)}`;
  if (s.startsWith('xhs-')) return `https://www.xiaohongshu.com/explore/${s.slice(4)}`;
  return '';
}

function encodeBenchmarkDiffCode(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'easy' || s === '简单复刻' || s === '简单') return 0;
  if (s === 'standard' || s === 'normal' || s === '常规复刻' || s === '常规') return 1;
  if (s === 'hard' || s === '难以复刻' || s === '较难') return 2;
  if (s === 'extreme' || s === '极难复刻' || s === '极难') return 3;
  return -1;
}

function buildCompactBenchmarksArtifacts(benchmarks, shardSize = 6000) {
  const cats = [];
  const catIndex = new Map();
  const metaShards = [];
  const rows = [];

  for (let i = 0; i < benchmarks.length; i++) {
    const r = benchmarks[i];
    const cat = String(r.category || 'AI博主');
    let cIdx = catIndex.get(cat);
    if (cIdx === undefined) {
      cIdx = cats.length;
      cats.push(cat);
      catIndex.set(cat, cIdx);
    }
    const shardIdx = Math.floor(i / shardSize);
    if (!metaShards[shardIdx]) metaShards[shardIdx] = {};
    const derivedUrl = defaultDerivedSourceUrl(r.id);
    const nonStandardUrl = r.sourceUrl && r.sourceUrl !== derivedUrl ? r.sourceUrl : '';
    if (r.coverUrl || r.authorId || nonStandardUrl) {
      metaShards[shardIdx][r.id] = [r.coverUrl || '', r.authorId || '', nonStandardUrl];
    }
    rows.push([
      r.id,
      r.platform === '小红书' ? 1 : 0,
      r.author || '',
      r.title || '',
      r.likes || 0,
      r.collects || 0,
      r.comments || 0,
      r.shares || 0,
      r.publishDate || '',
      cIdx,
      r.keyword || '',
      String(r.updatedAt || '').slice(0, 10),
      r.isVideo === true ? 1 : (r.isVideo === false ? 0 : -1),
      shardIdx,
      encodeBenchmarkDiffCode(r.replicationDifficulty)
    ]);
  }

  return { cats, shardSize, metaShards, rows };
}

async function collectBenchmarks() {
  const jsonlPaths = [
    resolve(VIDEO_DATA_DIR, 'ai-benchmarks-5000.jsonl'),
    resolve(VIDEO_DATA_DIR, '20261209-10类AI万条与复刻/ai-benchmarks-10000.jsonl'),
    resolve(VIDEO_DATA_DIR, 'benchmarks-30k/merged_new_all_full.jsonl'),
    resolve(VIDEO_DATA_DIR, 'benchmarks-30k/merged_new_4tracks.jsonl')
  ];
  const map = new Map();
  const urlToId = new Map();
  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
  for (const jsonlPath of jsonlPaths) {
    if (!existsSync(jsonlPath)) continue;
    const raw = await fs.readFile(jsonlPath, 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const r = JSON.parse(trimmed);
        if (!r?.id || !r?.title) continue;
        const rec = {
          id: String(r.id).slice(0, 80),
          platform: String(r.platform || '抖音').slice(0, 24),
          author: String(r.author || '').slice(0, 100),
          authorId: String(r.authorId || '').slice(0, 120),
          title: String(r.title || '').slice(0, 220),
          sourceUrl: String(r.sourceUrl || '').slice(0, 500),
          coverUrl: String(r.coverUrl || '').slice(0, 1000),
          likes: Math.max(0, Number(r.likes || 0) || 0),
          comments: Math.max(0, Number(r.comments || 0) || 0),
          shares: Math.max(0, Number(r.shares || 0) || 0),
          collects: Math.max(0, Number(r.collects || 0) || 0),
          publishDate: String(r.publishDate || '').slice(0, 20),
          category: String(r.category || 'AI博主').slice(0, 40),
          keyword: String(r.keyword || '').slice(0, 40),
          ...(r.views > 0 ? { views: Number(r.views) } : {}),
          ...(typeof r.isVideo === 'boolean' ? { isVideo: r.isVideo } : {}),
          ...(r.replicationDifficulty ? { replicationDifficulty: String(r.replicationDifficulty).slice(0, 24) } : {}),
          updatedAt: r.updatedAt || nowIso
        };
        const normUrl = normBenchmarkUrl(rec.sourceUrl);
        const targetId = map.has(rec.id) ? rec.id : (normUrl && urlToId.has(normUrl) ? urlToId.get(normUrl) : rec.id);
        const prev = map.get(targetId);
        if (prev) {
          map.set(targetId, {
            ...prev,
            ...rec,
            id: targetId,
            coverUrl: rec.coverUrl || prev.coverUrl,
            authorId: rec.authorId || prev.authorId,
            likes: Math.max(prev.likes, rec.likes),
            comments: Math.max(prev.comments, rec.comments),
            shares: Math.max(prev.shares, rec.shares),
            collects: Math.max(prev.collects, rec.collects),
            replicationDifficulty: rec.replicationDifficulty || prev.replicationDifficulty
          });
        } else {
          map.set(rec.id, rec);
          if (normUrl) urlToId.set(normUrl, rec.id);
        }
      } catch {}
    }
  }
  return [...map.values()].sort((a, b) =>
    (b.likes - a.likes) ||
    String(b.publishDate || '').localeCompare(String(a.publishDate || '')) ||
    String(a.id).localeCompare(String(b.id))
  );
}

async function syncBenchmarksCompactV2(folderId, benchmarks, cfg) {
  const { cats, shardSize, metaShards, rows } = buildCompactBenchmarksArtifacts(benchmarks, 6000);
  await fs.mkdir(SHARD_TMP_DIR, { recursive: true });
  const prevShardIds = Array.isArray(cfg.files?.benchmarkShards) ? cfg.files.benchmarkShards : [];
  const shardIds = [];
  for (let i = 0; i < metaShards.length; i++) {
    const shardName = `db_ai_benchmarks_meta_${i}.json`;
    const shardPath = resolve(SHARD_TMP_DIR, shardName);
    await fs.writeFile(shardPath, JSON.stringify({ items: metaShards[i] }));
    const st = await fs.stat(shardPath);
    console.log(`Prepared ${shardName}: ${(st.size / 1024).toFixed(1)} KB (${Object.keys(metaShards[i]).length} items)`);
    const sid = await upsertDriveFile(folderId, shardName, shardPath, prevShardIds[i]);
    shardIds.push(sid);
    await new Promise(r => setTimeout(r, 800));
  }
  const indexPayload = {
    format: 'compact-v2',
    updatedAt: new Date().toISOString(),
    total: rows.length,
    cats,
    shardSize,
    shardIds,
    rows
  };
  const indexJson = JSON.stringify(indexPayload);
  const v2Path = resolve(SHARD_TMP_DIR, 'db_ai_benchmarks_v2.json');
  await fs.writeFile(v2Path, indexJson);
  await fs.writeFile(resolve(OUT_DIR, 'db_ai_benchmarks.json'), indexJson);
  const v2St = await fs.stat(v2Path);
  console.log(`Prepared db_ai_benchmarks_v2.json: ${(v2St.size / 1024).toFixed(1)} KB (${rows.length} items, ${shardIds.length} shards)`);
  const benchmarksV2Id = await upsertDriveFile(folderId, 'db_ai_benchmarks_v2.json', v2Path, cfg.files?.benchmarksV2);
  return { benchmarksV2Id, shardIds };
}

async function collectConversations() {
  const convPath = process.env.CONV_PROGRESS_PATH || resolve(HOME_DIR, '.gemini/config/skills/herness/state/conversation-progress.json');
  if (!existsSync(convPath)) {
    return { updatedAt: new Date().toISOString(), summary: { total: 0, running: 0, blocked: 0, review: 0, done: 0 }, items: [], activeLocks: {}, projects: {} };
  }
  return JSON.parse(await fs.readFile(convPath, 'utf8'));
}

async function main() {
  const pullLive = process.argv.includes('--pull-live');
  const benchmarksOnly = process.argv.includes('--benchmarks-only');
  const skipBenchmarks = process.argv.includes('--skip-benchmarks');
  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.mkdir(dirname(CONFIG_PATH), { recursive: true });

  let cfg = {};
  if (existsSync(CONFIG_PATH)) {
    try { cfg = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8')); } catch {}
  }

  const benchmarks = skipBenchmarks ? [] : await collectBenchmarks();
  if (benchmarksOnly) {
    const folderId = await ensureDbFolder(cfg.folderId);
    const { benchmarksV2Id, shardIds } = await syncBenchmarksCompactV2(folderId, benchmarks, cfg);
    const nextCfg = {
      ...cfg,
      folderId,
      folderName: DB_FOLDER_NAME,
      updatedAt: new Date().toISOString(),
      files: {
        ...(cfg.files || {}),
        benchmarks: cfg.files?.benchmarks || '137BZi_GB7SwFisRz5S3GIsknUhz7_dEv',
        benchmarksV2: benchmarksV2Id,
        benchmarkShards: shardIds
      },
      counts: { ...(cfg.counts || {}), benchmarks: benchmarks.length }
    };
    await fs.writeFile(CONFIG_PATH, JSON.stringify(nextCfg, null, 2));
    console.log('Saved Google Drive DB config (benchmarks-only compact-v2) ->', CONFIG_PATH);
    console.log(JSON.stringify(nextCfg, null, 2));
    return;
  }

  let videos = await collectLocalVideos();
  let projects = await collectLocalCanvasProjects();
  let conversations = await collectConversations();

  if (pullLive) {
    try {
      const vRes = await fetch(`${LIVE_BASE}/api/media/videos`, { headers: { 'x-workspace-id': WORKSPACE_ID }, signal: AbortSignal.timeout(15000) });
      if (vRes.ok) {
        const vd = await vRes.json();
        if (Array.isArray(vd.videos) && vd.videos.length) {
          const merged = new Map(videos.map(v => [v.id, v]));
          for (const v of vd.videos) merged.set(v.id, v);
          videos = [...merged.values()];
        }
      }
      const cRes = await fetch(`${LIVE_BASE}/api/canvas/projects`, { headers: { 'x-workspace-id': WORKSPACE_ID }, signal: AbortSignal.timeout(15000) });
      if (cRes.ok) {
        const cd = await cRes.json();
        if (Array.isArray(cd.projects) && cd.projects.length) {
          const merged = new Map(projects.map(p => [p.id, p]));
          for (const p of cd.projects) merged.set(p.id, p);
          projects = [...merged.values()];
        }
      }
    } catch (err) {
      console.warn('pullLive skipped:', err.message);
    }
  }

  const folderId = await ensureDbFolder(cfg.folderId);
  const { benchmarksV2Id, shardIds } = skipBenchmarks
    ? { benchmarksV2Id: cfg.files?.benchmarksV2 || '', shardIds: cfg.files?.benchmarkShards || [] }
    : await syncBenchmarksCompactV2(folderId, benchmarks, cfg);

  const filesToSync = [
    { key: 'videos', filename: 'db_media_videos.json', data: { updatedAt: new Date().toISOString(), videos } },
    { key: 'canvas', filename: 'db_canvas_projects.json', data: { updatedAt: new Date().toISOString(), projects } },
    { key: 'conversations', filename: 'db_conversations.json', data: conversations }
  ];

  const nextCfg = {
    folderId,
    folderName: DB_FOLDER_NAME,
    updatedAt: new Date().toISOString(),
    files: {
      ...(cfg.files || {}),
      benchmarks: cfg.files?.benchmarks || '137BZi_GB7SwFisRz5S3GIsknUhz7_dEv',
      benchmarksV2: benchmarksV2Id,
      benchmarkShards: shardIds
    },
    counts: {
      videos: videos.length,
      canvas: projects.length,
      benchmarks: skipBenchmarks ? Number(cfg.counts?.benchmarks || 47002) : benchmarks.length,
      conversations: Array.isArray(conversations.items) ? conversations.items.length : 0
    }
  };

  for (const item of filesToSync) {
    const localPath = resolve(OUT_DIR, item.filename);
    await fs.writeFile(localPath, JSON.stringify(item.data));
    const st = await fs.stat(localPath);
    console.log(`Prepared ${item.filename}: ${(st.size / 1024).toFixed(1)} KB`);
    nextCfg.files[item.key] = await upsertDriveFile(folderId, item.filename, localPath, cfg.files?.[item.key]);
    await new Promise(r => setTimeout(r, 800));
  }

  await fs.writeFile(CONFIG_PATH, JSON.stringify(nextCfg, null, 2));
  console.log('Saved Google Drive DB config ->', CONFIG_PATH);
  console.log(JSON.stringify(nextCfg, null, 2));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
