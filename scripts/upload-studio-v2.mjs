#!/usr/bin/env node
/**
 * suishouji.wang Studio V2 统一成片与封面上传入库脚本
 *
 * 默认行为：
 * 1. 强检精确 1080×1920 竖屏封面（防无封面、防横图或非标准尺寸误标 9:16）；
 * 2. 统一归档至 Google Drive「suishouji-内容预览」（文件夹 ID: 1ltcdd4og1PctipggHrzv5RxlTThfjbzi），
 *    优先走受鉴权 Resumable 直传代理，不可用时自动回落本地 gdrive CLI；也支持复用已有 Drive ID 免重传；
 * 3. 入库前自动回读 GET /api/studio-v2/state 按 videoDriveId 防重，拒绝重复新建；
 * 4. 调用 POST https://suishouji.wang/api/studio-v2/upload-merge 写入 Studio V2；
 * 5. 入库后自动回读 GET /api/studio-v2/state + /api/media/gdrive-thumb/<id> + /api/media/gdrive-stream/<id> 验真，
 *    并打印可直接复制执行的精确人工复验命令。
 */
import { readFile, writeFile, stat, access } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadDriveProxyConfig,
  uploadFileViaProxy,
  finalizeDriveUpload,
  DEFAULT_RUNNER_UA
} from './upload-drive.mjs';
import {
  ensureFaststartMp4,
  generatePreviewStreamMp4
} from '../src/domain/video-faststart-preview.mjs';

const execFileAsync = promisify(execFile);

export const STUDIO_V2_DEFAULT_BASE = (process.env.STUDIO_V2_BASE || 'https://suishouji.wang').replace(/\/+$/, '');
export const DEFAULT_DRIVE_FOLDER_NAME = process.env.SOLO_GDRIVE_FOLDER || 'suishouji-内容预览';
export const DEFAULT_DRIVE_FOLDER_ID = process.env.SOLO_GDRIVE_FOLDER_ID || '1ltcdd4og1PctipggHrzv5RxlTThfjbzi';
export const EXACT_PORTRAIT_WIDTH = 1080;
export const EXACT_PORTRAIT_HEIGHT = 1920;

export const VALID_CATEGORIES = new Set([
  'healing_anime',
  'family_pet_drama',
  'digital_human',
  'tech_montage',
  'creative_visual'
]);

export const VALID_TOOLS = new Set(['gemini', 'claude', 'codex', 'libtv']);

export function parseCliArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const eqIdx = arg.indexOf('=');
    if (eqIdx > 2) {
      out[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      out[key] = 'true';
    } else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

export function resolveStudioV2Base(rawBase) {
  const candidate = String(rawBase || '').trim().replace(/\/+$/, '');
  if (!candidate) return STUDIO_V2_DEFAULT_BASE;
  // 旧工作台/预览 Worker 域名不提供 Studio V2 官网首页入口，默认切回官网域名
  if (/^https?:\/\/(?:solo-content-workspace\.duibiao-ads\.workers\.dev|work\.suishouji\.wang)$/i.test(candidate)) {
    return STUDIO_V2_DEFAULT_BASE;
  }
  return candidate;
}

export function resolveStudioV2Auth(explicitToken = '') {
  const direct = String(explicitToken || process.env.STUDIO_V2_TOKEN || process.env.RUNNER_DRIVE_TOKEN || '').trim();
  if (direct) return direct;
  const proxyCfg = loadDriveProxyConfig();
  return String(proxyCfg.driveToken || '').trim();
}

export function driveUrls(videoDriveId, coverDriveId) {
  return {
    externalVideoUrl: `https://drive.google.com/file/d/${videoDriveId}/preview`,
    externalDownloadUrl: `https://drive.google.com/uc?export=download&id=${videoDriveId}`,
    externalCoverUrl: coverDriveId ? `https://drive.google.com/thumbnail?id=${coverDriveId}&sz=w800` : ''
  };
}

export async function resolveSiblingCover(videoPath) {
  if (!videoPath || typeof videoPath !== 'string') return '';
  const stem = videoPath.replace(/\.[^.]+$/, '');
  const candidates = [
    `${stem}-封面.png`,
    `${stem}-封面.jpg`,
    `${stem}-封面.jpeg`,
    `${stem}-封面.webp`,
    `${stem}_cover.png`,
    `${stem}.cover.png`
  ];
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      /* continue */
    }
  }
  return '';
}

export function parseImageDimensionsBuffer(buf) {
  if (!buf || buf.length < 24) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), format: 'png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) { i += 2; continue; }
      const segLen = buf.readUInt16BE(i + 2);
      if (segLen < 2) break;
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5), format: 'jpeg' };
      }
      i += 2 + segLen;
    }
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP' && buf.length >= 30) {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X') {
      const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { width: w, height: h, format: 'webp' };
    }
    if (chunk === 'VP8 ' && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff, format: 'webp' };
    }
  }
  return null;
}

export async function probeImageDimensions(filePath) {
  const buf = await readFile(filePath);
  return parseImageDimensionsBuffer(buf);
}

export async function validateStudioV2Cover(coverPath, {
  allowNoCover = false,
  exactPortrait = true,
  expectedWidth = EXACT_PORTRAIT_WIDTH,
  expectedHeight = EXACT_PORTRAIT_HEIGHT
} = {}) {
  if (!coverPath) {
    if (allowNoCover) return { ok: true, coverPath: '', dims: null };
    throw new Error('MISSING_COVER: 每条成片必须提供 9:16 (1080×1920) 竖屏封面图（或放置同名 -封面.png），严禁无封面直传');
  }
  await access(coverPath);
  const dims = await probeImageDimensions(coverPath);
  if (!dims) {
    throw new Error(`COVER_DIMENSIONS_UNREADABLE: 无法解析封面 ${basename(coverPath)} 的图片分辨率（仅支持 PNG/JPEG/WebP）`);
  }
  if (dims.width >= dims.height) {
    throw new Error(`COVER_NOT_9X16_PORTRAIT: 封面 ${basename(coverPath)} 尺寸为 ${dims.width}×${dims.height}（非 9:16 竖屏），全站封面（含 16:9 横屏正片）必须统一为精确 ${expectedWidth}×${expectedHeight} 正常抖音竖屏封面`);
  }
  if (exactPortrait && (dims.width !== expectedWidth || dims.height !== expectedHeight)) {
    throw new Error(`COVER_NOT_1080X1920: 封面 ${basename(coverPath)} 尺寸为 ${dims.width}×${dims.height}，Studio V2 要求精确 ${expectedWidth}×${expectedHeight} 竖屏封面`);
  }
  return { ok: true, coverPath, dims };
}

export function parseDurationSec(raw) {
  if (raw === undefined || raw === null || raw === '') return 0;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Number(raw.toFixed(2));
  const str = String(raw).trim();
  const mmss = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(str);
  if (mmss) {
    return Number((Number(mmss[1]) * 60 + Number(mmss[2])).toFixed(2));
  }
  const sec = /(\d+(?:\.\d+)?)\s*(?:s|sec|秒)?/i.exec(str);
  if (sec) {
    const val = Number(sec[1]);
    return Number.isFinite(val) && val > 0 ? Number(val.toFixed(2)) : 0;
  }
  return 0;
}

export function parseSpecDimensions(spec) {
  const m = /(\d{3,4})\s*[x×X]\s*(\d{3,4})/.exec(String(spec || ''));
  if (!m) return { width: 0, height: 0 };
  return { width: Number(m[1]), height: Number(m[2]) };
}

export async function probeVideoMeta(videoPath) {
  if (!videoPath) return { width: 0, height: 0, durationSec: 0, fps: 0 };
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height,r_frame_rate',
      '-show_entries', 'format=duration',
      '-of', 'json',
      videoPath
    ], { timeout: 20000 });
    const parsed = JSON.parse(stdout || '{}');
    const stream = parsed.streams?.[0] || {};
    const durationSec = Number(parsed.format?.duration || 0);
    let fps = 0;
    if (typeof stream.r_frame_rate === 'string' && stream.r_frame_rate.includes('/')) {
      const [num, den] = stream.r_frame_rate.split('/').map(Number);
      if (den > 0) fps = Math.round(num / den);
    }
    return {
      width: Number(stream.width || 0),
      height: Number(stream.height || 0),
      durationSec: Number.isFinite(durationSec) && durationSec > 0 ? Number(durationSec.toFixed(2)) : 0,
      fps
    };
  } catch {
    return { width: 0, height: 0, durationSec: 0, fps: 0 };
  }
}

export function inferContentCategory(rawCategory = '', groupName = '', title = '') {
  const direct = String(rawCategory || '').trim();
  if (VALID_CATEGORIES.has(direct)) return direct;
  const hay = `${direct} ${groupName} ${title}`.toLowerCase();
  if (/数字人|口播人像|talking[-_\s]?head|avatar/.test(hay)) return 'digital_human';
  if (/家庭|萌宠|亲子|短剧|外婆|妈妈|猫狗/.test(hay)) return 'family_pet_drama';
  if (/动漫|动画|寓言|治愈|故事|绘本|3d奇幻|东方寓言|c轨|story/.test(hay)) return 'healing_anime';
  if (/创意|视觉|电影|大片/.test(hay)) return 'creative_visual';
  return 'tech_montage';
}

export function inferBatchTag(rawBatchTag = '', contentCategory = 'tech_montage') {
  const direct = String(rawBatchTag || '').trim();
  if (direct) return direct;
  if (contentCategory === 'healing_anime' || contentCategory === 'family_pet_drama') return 'STORY';
  if (contentCategory === 'tech_montage' || contentCategory === 'digital_human') return 'V3';
  return 'manual';
}

export function buildCommerceHook({
  commerceHook = '',
  hasHiCreatorAd,
  actualCredits,
  sourceMode = '',
  douyinTitle = '',
  xhsTitle = '',
  notes = ''
} = {}) {
  const parts = [];
  const base = String(commerceHook || '').trim();
  if (base) parts.push(base);
  const joinedSoFar = () => parts.join(' | ');
  if (hasHiCreatorAd !== false && !/hasHiCreatorAd=/i.test(joinedSoFar())) {
    if (hasHiCreatorAd === true || /hicreator/i.test(`${base} ${notes} ${douyinTitle} ${xhsTitle}`)) {
      parts.push('hasHiCreatorAd=true');
    }
  }
  if (actualCredits !== undefined && actualCredits !== '' && Number.isFinite(Number(actualCredits)) && !/creditsSpent=/i.test(joinedSoFar())) {
    parts.push(`creditsSpent=${Number(actualCredits)}`);
  }
  if (sourceMode && !/sourceMode=/i.test(joinedSoFar())) {
    parts.push(`sourceMode=${String(sourceMode).trim()}`);
  }
  if (douyinTitle && !joinedSoFar().includes(douyinTitle)) {
    parts.push(`抖音：${String(douyinTitle).trim()}`);
  }
  if (xhsTitle && !joinedSoFar().includes(xhsTitle)) {
    parts.push(`小红书：${String(xhsTitle).trim()}`);
  }
  if (notes && !joinedSoFar().includes(notes)) {
    parts.push(String(notes).trim());
  }
  return parts.filter(Boolean).join(' | ');
}

export function buildStudioV2Payload({
  mode = 'single',
  projectId = '',
  title,
  videoDriveId,
  previewDriveId = '',
  previewVideoUrl = '',
  coverDriveId = '',
  coverMeta = null,
  clipTitle = '',
  clips = null,
  contentCategory = '',
  groupName = '',
  productionTool = 'gemini',
  batchTag = '',
  accountId = '',
  accountName = '',
  aspectRatio = '9:16',
  durationSec = 0,
  width = 0,
  height = 0,
  commerceHook = '',
  hasHiCreatorAd,
  actualCredits,
  sourceMode = '',
  douyinTitle = '',
  xhsTitle = '',
  notes = '',
  allowLandscapeVideo = false
} = {}) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) throw new Error('MISSING_TITLE: 缺少成片标题 (--title)');

  const resolvedClips = Array.isArray(clips) && clips.length
    ? clips.map((c) => {
        const did = String(c.driveId || '').trim();
        if (!did) throw new Error('MISSING_CLIP_DRIVE_ID: clip 缺少 driveId');
        return {
          title: String(c.title || cleanTitle).trim(),
          driveId: did,
          streamUrl: c.streamUrl || `/api/media/gdrive-stream/${encodeURIComponent(did)}`,
          durationSec: Number(c.durationSec || 0),
          width: Number(c.width || 0),
          height: Number(c.height || 0)
        };
      })
    : (() => {
        const did = String(videoDriveId || '').trim();
        if (!did) throw new Error('MISSING_VIDEO_DRIVE_ID: 缺少 videoDriveId');
        return [{
          title: String(clipTitle || cleanTitle).trim(),
          driveId: did,
          streamUrl: `/api/media/gdrive-stream/${encodeURIComponent(did)}`,
          durationSec: Number(durationSec || 0),
          width: Number(width || 0),
          height: Number(height || 0)
        }];
      })();

  const firstClip = resolvedClips[0];
  const resolvedAspect = String(aspectRatio || '9:16').trim();
  if (
    resolvedAspect === '9:16' &&
    !allowLandscapeVideo &&
    firstClip.width > 0 &&
    firstClip.height > 0 &&
    firstClip.width >= firstClip.height
  ) {
    throw new Error(`VIDEO_NOT_9X16_PORTRAIT: 视频实测分辨率为 ${firstClip.width}×${firstClip.height}（横屏），禁止误标为 9:16（横屏成片请传 --aspect-ratio 16:9 --allow-landscape-cover）`);
  }

  const resolvedCategory = inferContentCategory(contentCategory, groupName, cleanTitle);
  const resolvedTool = VALID_TOOLS.has(String(productionTool || '').trim()) ? String(productionTool).trim() : 'gemini';
  const resolvedBatchTag = inferBatchTag(batchTag, resolvedCategory);
  const resolvedAccountId = String(accountId || (resolvedBatchTag === 'STORY' ? 'ai_story_club' : '')).trim();
  const resolvedAccountName = String(accountName || (resolvedBatchTag === 'STORY' ? 'AI故事会' : '')).trim();
  const resolvedMode = projectId ? 'merge' : (mode === 'merge' ? 'merge' : 'single');

  const hook = buildCommerceHook({
    commerceHook,
    hasHiCreatorAd,
    actualCredits,
    sourceMode,
    douyinTitle,
    xhsTitle,
    notes
  });

  const payload = {
    mode: resolvedMode,
    ...(projectId ? { projectId: String(projectId).trim() } : {}),
    batchTag: resolvedBatchTag,
    contentCategory: resolvedCategory,
    productionTool: resolvedTool,
    accountId: resolvedAccountId,
    accountName: resolvedAccountName,
    title: cleanTitle,
    commerceHook: hook,
    aspectRatio: resolvedAspect,
    ...(previewDriveId ? { previewDriveId: String(previewDriveId).trim() } : {}),
    ...(previewVideoUrl || previewDriveId
      ? {
          previewVideoUrl: String(previewVideoUrl || `/api/media/gdrive-stream/${encodeURIComponent(String(previewDriveId).trim())}`),
          previewStreamUrl: String(previewVideoUrl || `/api/media/gdrive-stream/${encodeURIComponent(String(previewDriveId).trim())}`)
        }
      : {}),
    coverDriveId: String(coverDriveId || '').trim(),
    ...(coverMeta && coverMeta.width && coverMeta.height
      ? {
          coverWidth: Number(coverMeta.width),
          coverHeight: Number(coverMeta.height),
          coverMeta: {
            width: Number(coverMeta.width),
            height: Number(coverMeta.height),
            ...(coverMeta.format ? { format: String(coverMeta.format) } : {})
          }
        }
      : {}),
    clips: resolvedClips
  };

  return payload;
}

export async function runGdrive(args, retries = 5) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const { stdout, stderr } = await execFileAsync('gdrive', args, { maxBuffer: 10 * 1024 * 1024, timeout: 180000 });
      return { stdout, stderr };
    } catch (err) {
      lastErr = err;
      const msg = err.stderr || err.message || '';
      const isRate = /rateLimitExceeded|RATE_LIMIT_EXCEEDED|defaultPerMinutePerProject|403|429|500|502|503/i.test(msg);
      if ((msg.includes('storageQuotaExceeded') || msg.includes('dailyLimitExceeded')) && !isRate) {
        throw err;
      }
      if (attempt < retries && isRate) {
        const waitMs = Math.min(25000, 2500 * Math.pow(2, attempt - 1));
        process.stderr.write(`  [gdrive retry ${attempt}/${retries}] waiting ${waitMs}ms...\n`);
        await new Promise((r) => setTimeout(r, waitMs));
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
    throw new Error(`GDRIVE_SHARE_FAILED(${fileId}): ${err?.message || err}`);
  }
}

async function resolveFolderId(folderId, folderName) {
  if (folderId) {
    if (folderId !== DEFAULT_DRIVE_FOLDER_ID) {
      await shareAnyoneReader(folderId);
    }
    return folderId;
  }
  const { stdout } = await runGdrive(['readonly', 'search', '--name-exact', folderName, '--json']);
  const found = JSON.parse(stdout || '[]').find((x) => x.mimeType === 'application/vnd.google-apps.folder');
  if (found?.id) {
    await shareAnyoneReader(found.id);
    return found.id;
  }
  const created = await runGdrive(['mutate', 'mkdir', folderName]);
  const m = created.stdout.match(/ID:\s*([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('Failed to parse created folder ID: ' + created.stdout);
  await shareAnyoneReader(m[1]);
  return m[1];
}

async function listFolderMap(folderId) {
  const { stdout } = await runGdrive(['readonly', 'ls', folderId, '--json']);
  const items = JSON.parse(stdout || '[]');
  const map = new Map();
  for (const item of items) {
    if (item.name && item.id) map.set(item.name, item);
  }
  return map;
}

async function uploadToDriveCli(filePath, folderId, existingMap) {
  const name = basename(filePath);
  const existing = existingMap.get(name);
  const st = await stat(filePath);
  if (existing && Number(existing.size || 0) === st.size) {
    process.stderr.write(`  [gdrive skip] ${name} -> ${existing.id}\n`);
    return { id: existing.id, sizeBytes: st.size, name };
  }
  const { stdout } = await runGdrive(['mutate', 'upload', filePath, '--parent', folderId]);
  const m = stdout.match(/ID:\s*([A-Za-z0-9_-]+)/);
  if (!m) throw new Error(`Failed to parse Drive ID from upload output: ${stdout}`);
  const id = m[1];
  await shareAnyoneReader(id);
  existingMap.set(name, { id, name, size: String(st.size) });
  process.stderr.write(`  [gdrive uploaded] ${name} (${(st.size / 1048576).toFixed(2)} MB) -> ${id}\n`);
  await new Promise((r) => setTimeout(r, 1200));
  return { id, sizeBytes: st.size, name };
}

export async function uploadMediaPairToDrive({
  videoPath = '',
  coverPath = '',
  videoDriveId = '',
  coverDriveId = '',
  folderId = DEFAULT_DRIVE_FOLDER_ID,
  folderName = DEFAULT_DRIVE_FOLDER_NAME,
  forceCli = false,
  skipList = false,
  proxyBaseOverride = '',
  existingMapRef = null
} = {}) {
  let vid = null;
  let cov = null;

  if (videoDriveId) {
    const vst = videoPath ? await stat(videoPath).catch(() => ({ size: 0 })) : { size: 0 };
    vid = { id: String(videoDriveId).trim(), sizeBytes: vst.size, name: videoPath ? basename(videoPath) : '' };
  }
  if (coverDriveId) {
    const cst = coverPath ? await stat(coverPath).catch(() => ({ size: 0 })) : { size: 0 };
    cov = { id: String(coverDriveId).trim(), sizeBytes: cst.size, name: coverPath ? basename(coverPath) : '' };
  }

  const needVideoUpload = !vid && Boolean(videoPath);
  const needCoverUpload = !cov && Boolean(coverPath);
  if (!needVideoUpload && !needCoverUpload) {
    return { vid, cov, method: 'reuse_drive_id' };
  }

  const proxyCfg = loadDriveProxyConfig();
  let useProxy = !forceCli && proxyCfg.configured;
  if (useProxy && proxyBaseOverride) {
    proxyCfg.apiBase = proxyBaseOverride.replace(/\/+$/, '');
  }

  if (useProxy) {
    try {
      process.stderr.write(`  [drive-proxy] 受鉴权 Resumable 直传至目录 ${folderId}（${folderName}）...\n`);
      if (needVideoUpload) {
        vid = await uploadFileViaProxy(proxyCfg, videoPath, { folderId, finalize: false });
      }
      if (needCoverUpload) {
        cov = await uploadFileViaProxy(proxyCfg, coverPath, { folderId, finalize: false });
      }
      await finalizeDriveUpload(proxyCfg, {
        ...(needVideoUpload ? { videoFileId: vid.id } : {}),
        ...(needCoverUpload ? { coverFileId: cov.id } : {}),
        ...(!needVideoUpload && needCoverUpload ? { fileId: cov.id } : {}),
        shareAnyoneReader: true
      });
      return { vid, cov, method: 'drive_proxy' };
    } catch (proxyErr) {
      const msg = proxyErr?.message || String(proxyErr);
      if (!/DRIVE_PROXY_(?:503|401|404|NOT_CONFIGURED)|尚未配置/i.test(msg)) {
        throw proxyErr;
      }
      process.stderr.write(`  [drive-proxy fallback] 云端代理不可用 (${msg})，切换本地 gdrive CLI...\n`);
    }
  }

  const targetFolderId = await resolveFolderId(folderId, folderName);
  let existingMap = existingMapRef?.map || null;
  if (!existingMap) {
    existingMap = skipList ? new Map() : await listFolderMap(targetFolderId);
    if (existingMapRef) existingMapRef.map = existingMap;
  }
  if (needVideoUpload) {
    vid = await uploadToDriveCli(videoPath, targetFolderId, existingMap);
  }
  if (needCoverUpload) {
    cov = await uploadToDriveCli(coverPath, targetFolderId, existingMap);
  }
  return { vid, cov, method: 'gdrive_cli' };
}

export async function fetchStudioV2State(base, fetchImpl = fetch, scope = {}) {
  const query = new URLSearchParams();
  if (scope.businessLine) query.set('businessLine', scope.businessLine);
  if (scope.productCode) query.set('product_code', scope.productCode);
  const url = `${base.replace(/\/+$/, '')}/api/studio-v2/state${query.size ? '?' + query : ''}`;
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: { 'user-agent': DEFAULT_RUNNER_UA, 'cache-control': 'no-cache',
      ...(scope.token ? { 'x-runner-token': scope.token } : {}) },
    signal: AbortSignal.timeout(30000)
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok || !data?.ok || !Array.isArray(data.projects)) {
    throw new Error(`STUDIO_V2_STATE_FAILED(${res.status}): ${data?.message || data?.error || text.slice(0, 200)}`);
  }
  return data;
}

export function findProjectInStudioV2State(stateData, { projectId = '', videoDriveId = '' } = {}) {
  const projects = Array.isArray(stateData?.projects) ? stateData.projects : [];
  if (projectId) {
    const byId = projects.find((p) => String(p.id || '') === String(projectId));
    if (byId) return byId;
  }
  if (videoDriveId) {
    const cleanDid = String(videoDriveId).trim();
    const byDid = projects.find((p) =>
      String(p.finalDriveId || '') === cleanDid ||
      String(p.cloudSync?.finalDriveId || '') === cleanDid ||
      (Array.isArray(p.mergedClips) && p.mergedClips.some((c) => String(c?.driveId || '') === cleanDid))
    );
    if (byDid) return byDid;
  }
  return null;
}

export function computeNewestRank(projects, projectId) {
  const ts = (p) => {
    for (const raw of [p?.updatedAt, p?.syncedAt, p?.createdAt]) {
      const t = Date.parse(raw || '');
      if (Number.isFinite(t) && t > 0) return t;
    }
    return 0;
  };
  const sorted = [...(projects || [])].sort((a, b) => ts(b) - ts(a));
  const idx = sorted.findIndex((p) => String(p.id || '') === String(projectId));
  return idx >= 0 ? idx + 1 : -1;
}

export async function submitStudioV2UploadMerge(base, payload, { token = '', fetchImpl = fetch } = {}) {
  const cleanBase = base.replace(/\/+$/, '');
  const resolvedToken = resolveStudioV2Auth(token);
  const headers = {
    'content-type': 'application/json',
    'user-agent': DEFAULT_RUNNER_UA,
    ...(resolvedToken ? { 'x-runner-token': resolvedToken } : {})
  };
  const res = await fetchImpl(`${cleanBase}/api/studio-v2/upload-merge`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000)
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok || !data?.ok) {
    const err = new Error(`STUDIO_V2_UPLOAD_MERGE_${res.status}: ${data?.message || data?.error || text.slice(0, 240)}`);
    err.missing = data?.missing;
    throw err;
  }
  return data;
}

export function buildVerificationCommands({ base, projectId = '', videoDriveId = '', coverDriveId = '' }) {
  const cleanBase = base.replace(/\/+$/, '');
  const filterExpr = projectId
    ? `p.id === ${JSON.stringify(projectId)}`
    : `p.finalDriveId === ${JSON.stringify(videoDriveId)}`;
  const stateCmd = `curl -sS '${cleanBase}/api/studio-v2/state' | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); const p=d.projects.find(p=>${filterExpr}); console.log({totalProjects:d.projects.length, found:!!p, id:p?.id, title:p?.title, finalDriveId:p?.finalDriveId, coverDriveId:p?.coverDriveId, aspectRatio:p?.aspectRatio, updatedAt:p?.updatedAt});'`;
  const coverCmd = coverDriveId
    ? `curl -sS -D - -o /dev/null '${cleanBase}/api/media/gdrive-thumb/${encodeURIComponent(coverDriveId)}' | grep -iE '^(HTTP/|content-type:|content-length:)'`
    : '';
  const videoCmd = videoDriveId
    ? `curl -sS -r 0-65535 -D - -o /dev/null '${cleanBase}/api/media/gdrive-stream/${encodeURIComponent(videoDriveId)}' | grep -iE '^(HTTP/|content-type:|content-range:|content-length:)'`
    : '';
  return { stateCmd, coverCmd, videoCmd };
}

export async function verifyStudioV2Ingest({
  base,
  projectId = '',
  videoDriveId = '',
  coverDriveId = '',
  verifyMedia = true,
  requirePortraitRemoteCover = false,
  scope,
  fetchImpl = fetch
}) {
  const cleanBase = base.replace(/\/+$/, '');
  const stateData = await fetchStudioV2State(cleanBase, fetchImpl, scope);
  const project = findProjectInStudioV2State(stateData, { projectId, videoDriveId });
  if (!project) {
    throw new Error(`STUDIO_V2_VERIFY_NOT_FOUND: 回读 /api/studio-v2/state 未找到目标项目 (projectId=${projectId || '-'}, videoDriveId=${videoDriveId || '-'})`);
  }

  const resolvedProjectId = String(project.id || projectId);
  const resolvedVideoId = String(videoDriveId || project.finalDriveId || project.cloudSync?.finalDriveId || '').trim();
  const resolvedCoverId = String(coverDriveId || project.coverDriveId || project.cloudSync?.coverDriveId || '').trim();
  const newestRank = computeNewestRank(stateData.projects, resolvedProjectId);

  if (videoDriveId && String(project.finalDriveId || project.cloudSync?.finalDriveId || '') !== String(videoDriveId)) {
    throw new Error(`STUDIO_V2_VERIFY_VIDEO_MISMATCH: 云端 finalDriveId=${project.finalDriveId} 与预期 ${videoDriveId} 不一致`);
  }
  if (videoDriveId) {
    const expectedVideoUrl = `/api/media/gdrive-stream/${encodeURIComponent(String(videoDriveId))}`;
    if (project.finalVideoUrl && String(project.finalVideoUrl).startsWith('/api/media/gdrive-stream/') && project.finalVideoUrl !== expectedVideoUrl) {
      throw new Error(`STUDIO_V2_VERIFY_VIDEO_URL_MISMATCH: 云端 finalVideoUrl=${project.finalVideoUrl} 与预期 ${expectedVideoUrl} 不一致`);
    }
    if (project.cloudSync?.finalStreamUrl && String(project.cloudSync.finalStreamUrl).startsWith('/api/media/gdrive-stream/') && project.cloudSync.finalStreamUrl !== expectedVideoUrl) {
      throw new Error(`STUDIO_V2_VERIFY_VIDEO_STREAM_MISMATCH: 云端 cloudSync.finalStreamUrl=${project.cloudSync.finalStreamUrl} 与预期 ${expectedVideoUrl} 不一致`);
    }
  }
  if (coverDriveId && String(project.coverDriveId || project.cloudSync?.coverDriveId || '') !== String(coverDriveId)) {
    throw new Error(`STUDIO_V2_VERIFY_COVER_MISMATCH: 云端 coverDriveId=${project.coverDriveId} 与预期 ${coverDriveId} 不一致`);
  }
  if (coverDriveId) {
    const expectedCoverUrl = `/api/media/gdrive-thumb/${encodeURIComponent(String(coverDriveId))}`;
    if (project.coverUrl && String(project.coverUrl).startsWith('/api/media/gdrive-thumb/') && project.coverUrl !== expectedCoverUrl) {
      throw new Error(`STUDIO_V2_VERIFY_COVER_URL_MISMATCH: 云端 coverUrl=${project.coverUrl} 与预期 ${expectedCoverUrl} 不一致`);
    }
    if (project.cloudSync?.coverStreamUrl && String(project.cloudSync.coverStreamUrl).startsWith('/api/media/gdrive-thumb/') && project.cloudSync.coverStreamUrl !== expectedCoverUrl) {
      throw new Error(`STUDIO_V2_VERIFY_COVER_STREAM_MISMATCH: 云端 cloudSync.coverStreamUrl=${project.cloudSync.coverStreamUrl} 与预期 ${expectedCoverUrl} 不一致`);
    }
  }

  let coverCheck = null;
  let videoCheck = null;

  if (verifyMedia && resolvedCoverId) {
    const covRes = await fetchImpl(`${cleanBase}/api/media/gdrive-thumb/${encodeURIComponent(resolvedCoverId)}`, {
      method: 'GET',
      headers: { 'user-agent': DEFAULT_RUNNER_UA },
      signal: AbortSignal.timeout(30000)
    });
    const contentType = covRes.headers.get('content-type') || '';
    const buf = Buffer.from(await covRes.arrayBuffer());
    const dims = parseImageDimensionsBuffer(buf);
    coverCheck = {
      ok: covRes.status === 200 && /^image\//i.test(contentType),
      status: covRes.status,
      contentType,
      bytes: buf.length,
      dims
    };
    if (!coverCheck.ok) {
      throw new Error(`STUDIO_V2_VERIFY_COVER_HTTP_FAIL: 封面校验失败 status=${covRes.status} content-type=${contentType}`);
    }
    if (requirePortraitRemoteCover && dims && dims.width >= dims.height) {
      throw new Error(`STUDIO_V2_VERIFY_REMOTE_COVER_NOT_PORTRAIT: 远端封面 ${resolvedCoverId} 尺寸为 ${dims.width}×${dims.height}（非竖屏）`);
    }
  }

  if (verifyMedia && resolvedVideoId) {
    const vidRes = await fetchImpl(`${cleanBase}/api/media/gdrive-stream/${encodeURIComponent(resolvedVideoId)}`, {
      method: 'GET',
      headers: { 'user-agent': DEFAULT_RUNNER_UA, range: 'bytes=0-65535' },
      signal: AbortSignal.timeout(30000)
    });
    const contentType = vidRes.headers.get('content-type') || '';
    const contentRange = vidRes.headers.get('content-range') || '';
    const contentLength = vidRes.headers.get('content-length') || '';
    // drain small body to avoid socket leak
    await vidRes.arrayBuffer().catch(() => {});
    videoCheck = {
      ok: (vidRes.status === 200 || vidRes.status === 206),
      status: vidRes.status,
      contentType,
      contentRange,
      contentLength
    };
    if (!videoCheck.ok) {
      throw new Error(`STUDIO_V2_VERIFY_VIDEO_HTTP_FAIL: 视频流校验失败 status=${vidRes.status} content-type=${contentType}`);
    }
  }

  const verifyCommands = buildVerificationCommands({
    base: cleanBase,
    projectId: resolvedProjectId,
    videoDriveId: resolvedVideoId,
    coverDriveId: resolvedCoverId
  });

  return {
    ok: true,
    totalProjects: stateData.projects.length,
    newestRank,
    projectId: resolvedProjectId,
    videoDriveId: resolvedVideoId,
    coverDriveId: resolvedCoverId,
    project,
    coverCheck,
    videoCheck,
    verifyCommands
  };
}

export function formatVerificationBanner(result) {
  const lines = [
    '',
    '=== Studio V2 入库回读验真通过 ===',
    `  projectId    : ${result.projectId}`,
    `  totalProjects: ${result.totalProjects} (首页按最新排序第 #${result.newestRank} 位)`,
    `  studioUrl    : ${result.studioUrl || ''}`,
    `  videoDriveId : ${result.videoDriveId || '-'}${result.videoCheck ? ` [HTTP ${result.videoCheck.status} ${result.videoCheck.contentType} ${result.videoCheck.contentRange || ''}]` : ''}`,
    `  coverDriveId : ${result.coverDriveId || '-'}${result.coverCheck ? ` [HTTP ${result.coverCheck.status} ${result.coverCheck.contentType}${result.coverCheck.dims ? ` ${result.coverCheck.dims.width}x${result.coverCheck.dims.height}` : ''}]` : ''}`,
    '--- 精确人工复验命令 ---',
    `  1) State 回读: ${result.verifyCommands.stateCmd}`
  ];
  if (result.verifyCommands.coverCmd) {
    lines.push(`  2) 封面验真 : ${result.verifyCommands.coverCmd}`);
  }
  if (result.verifyCommands.videoCmd) {
    lines.push(`  3) 视频流验真: ${result.verifyCommands.videoCmd}`);
  }
  lines.push('');
  return lines.join('\n');
}

export async function runStudioV2IngestOne(opts, { fetchImpl = fetch, existingMapRef = null } = {}) {
  const base = resolveStudioV2Base(opts.base);
  const folderId = opts.folderId || DEFAULT_DRIVE_FOLDER_ID;
  const whiteboxScope = opts.whiteboxPreflight ? {
    token: resolveStudioV2Auth(opts.token), businessLine: opts.businessLine, productCode: opts.productCode,
  } : undefined;
  const recordedFinal = /^\/__whitebox_media\/[\w.-]{1,140}$/.test(opts.whitebox?.finalVideoUrl || '') ? opts.whitebox.finalVideoUrl : '';
  const revisionVersion = opts.revisionVersion || opts.whitebox?.revision;
  if (whiteboxScope) {
    if (!opts.projectId || !opts.videoDriveId || !opts.businessLine || !opts.productCode || (!opts.whitebox && opts.draftOnly !== true)) {
      throw new Error('白盒 CLI 须先完成受限媒体登记，再提供 --project-id、--video-drive-id、--business-line、--product-code 与 --whitebox-json');
    }
    if (opts.previewVideoPath || (opts.coverPath && !opts.coverDriveId)) {
      throw new Error('白盒 CLI 需要已经登记的封面和预览 ID，避免探测结果与实际绑定媒体漂移');
    }
    const capabilities = await fetchImpl(base + '/api/studio-v2/whitebox-lines', {
      headers: whiteboxScope.token ? { 'x-runner-token': whiteboxScope.token } : {},
      signal: AbortSignal.timeout(10000),
    });
    const supported = await capabilities.json().catch(() => null);
    if (!capabilities.ok || supported?.preflightVersion !== 1) {
      throw new Error('目标 Worker 尚未启用只读白盒预检，本次未发送入墙请求');
    }
    const preflight = await submitStudioV2UploadMerge(base, {
      preflightOnly: true, projectId: opts.projectId, mode: opts.mode || 'single',
      videoDriveId: opts.videoDriveId, previewDriveId: opts.previewDriveId, previewVideoUrl: opts.previewVideoUrl,
      coverDriveId: opts.coverDriveId, title: opts.title, aspectRatio: opts.aspectRatio,
      durationSec: parseDurationSec(opts.duration) || undefined, businessLine: opts.businessLine,
      product_code: opts.productCode, whitebox: opts.whitebox, revisionVersion, draftOnly: opts.draftOnly === true,
      ...(recordedFinal ? { finalStreamUrl: recordedFinal, clips: [{ driveId: opts.videoDriveId, streamUrl: recordedFinal,
        durationSec: parseDurationSec(opts.duration) || undefined }] } : {}),
    }, { token: opts.token || '', fetchImpl });
    if (!preflight.dryRun) throw new Error('当前目标未提供白盒预检，请使用已核对的候选地址');
    if (opts.dryRun) return { ok: true, dryRun: true, ...preflight };
  }
  const folderName = opts.folderName || DEFAULT_DRIVE_FOLDER_NAME;
  const allowNoCover = Boolean(opts.allowNoCover);
  const exactPortrait = true;

  let resolvedCoverPath = opts.coverPath || '';
  if (!resolvedCoverPath && !opts.coverDriveId && opts.videoPath) {
    resolvedCoverPath = await resolveSiblingCover(opts.videoPath);
  }

  let coverValidation = { ok: true, coverPath: resolvedCoverPath, dims: null };
  if (resolvedCoverPath || (!opts.coverDriveId && !allowNoCover)) {
    coverValidation = await validateStudioV2Cover(resolvedCoverPath, {
      allowNoCover,
      exactPortrait
    });
  }

  // 探测本地视频元信息（分辨率 / 时长）
  const probed = opts.videoPath ? await probeVideoMeta(opts.videoPath) : { width: 0, height: 0, durationSec: 0, fps: 0 };
  const specDims = parseSpecDimensions(opts.spec);
  const durationSec = parseDurationSec(opts.duration) || probed.durationSec || 0;
  const width = probed.width || specDims.width || (opts.aspectRatio === '16:9' ? 1920 : 1080);
  const height = probed.height || specDims.height || (opts.aspectRatio === '16:9' ? 1080 : 1920);

  // 上传或复用 Google Drive ID（默认自动校验并补齐 -movflags +faststart，高码率原片自动生成轻量化流畅审片流）
  let uploadVideoPath = opts.videoPath || '';
  if (uploadVideoPath && !opts.videoDriveId && !opts.skipFaststart) {
    try {
      const fsRes = await ensureFaststartMp4(uploadVideoPath);
      if (fsRes.remuxed && fsRes.videoPath) {
        uploadVideoPath = fsRes.videoPath;
        process.stderr.write(`  [faststart] 已自动无损重封装 -movflags +faststart: ${basename(uploadVideoPath)}\n`);
      }
    } catch (err) {
      process.stderr.write(`  [faststart warn] 自动 remux 跳过: ${err?.message || err}\n`);
    }
  }

  let resolvedPreviewPath = opts.previewVideoPath || '';
  let resolvedPreviewDriveId = String(opts.previewDriveId || '').trim();
  let generatedPreviewTempPath = '';
  if (!resolvedPreviewDriveId && !resolvedPreviewPath && uploadVideoPath && !opts.videoDriveId && !opts.skipPreview && !opts.dryRun) {
    try {
      const prevRes = await generatePreviewStreamMp4(uploadVideoPath, {
        width,
        height,
        durationSec,
        force: Boolean(opts.generatePreview)
      });
      if (prevRes.generated && prevRes.previewPath) {
        resolvedPreviewPath = prevRes.previewPath;
        generatedPreviewTempPath = prevRes.previewPath;
        process.stderr.write(`  [preview-stream] 原片 ${prevRes.bitrateMbps} Mbps -> 720p 流畅审片流 ${prevRes.previewBitrateMbps} Mbps (${(prevRes.previewSizeBytes / 1048576).toFixed(1)} MB)\n`);
      }
    } catch (err) {
      process.stderr.write(`  [preview-stream warn] 轻量化审片流生成跳过: ${err?.message || err}\n`);
    }
  }

  const { vid, cov, method } = await uploadMediaPairToDrive({
    videoPath: uploadVideoPath,
    coverPath: resolvedCoverPath,
    videoDriveId: opts.videoDriveId,
    coverDriveId: opts.coverDriveId,
    folderId,
    folderName,
    forceCli: Boolean(opts.forceCli),
    skipList: Boolean(opts.skipList),
    proxyBaseOverride: opts.proxyBase || '',
    existingMapRef
  });

  if (!resolvedPreviewDriveId && resolvedPreviewPath) {
    try {
      const prevUp = await uploadMediaPairToDrive({
        videoPath: resolvedPreviewPath,
        coverPath: '',
        videoDriveId: '',
        coverDriveId: '',
        folderId,
        folderName,
        forceCli: Boolean(opts.forceCli),
        skipList: Boolean(opts.skipList),
        proxyBaseOverride: opts.proxyBase || '',
        existingMapRef
      });
      if (prevUp?.vid?.id) resolvedPreviewDriveId = prevUp.vid.id;
    } finally {
      if (generatedPreviewTempPath) {
        const { unlink } = await import('node:fs/promises');
        await unlink(generatedPreviewTempPath).catch(() => {});
      }
    }
  }

  if (!vid?.id) {
    throw new Error('MISSING_VIDEO_DRIVE_ID: 未能获取视频 Google Drive ID');
  }
  const finalCoverDriveId = cov?.id || '';

  // 防重：默认先回读 /api/studio-v2/state 检查是否已有同 videoDriveId 项目
  if (!opts.skipDedup && !opts.allowDuplicate && !opts.projectId) {
    const preState = await fetchStudioV2State(base, fetchImpl, whiteboxScope);
    const existing = findProjectInStudioV2State(preState, { videoDriveId: vid.id });
    if (existing) {
      const verifyCommands = buildVerificationCommands({
        base,
        projectId: existing.id,
        videoDriveId: vid.id,
        coverDriveId: existing.coverDriveId || finalCoverDriveId
      });
      const err = new Error(
        `STUDIO_V2_DUPLICATE_VIDEO_DRIVE_ID: videoDriveId=${vid.id} 已存在于 Studio V2（projectId=${existing.id}，title=${existing.title}），已拦截防重复入库。如需回读验真请运行: ${verifyCommands.stateCmd}`
      );
      err.code = 'STUDIO_V2_DUPLICATE_VIDEO_DRIVE_ID';
      err.existingProject = existing;
      err.verifyCommands = verifyCommands;
      throw err;
    }
  }

  const payload = buildStudioV2Payload({
    mode: opts.mode || (opts.projectId ? 'merge' : 'single'),
    projectId: opts.projectId || '',
    title: opts.title,
    videoDriveId: vid.id,
    previewDriveId: resolvedPreviewDriveId,
    previewVideoUrl: opts.previewVideoUrl || (resolvedPreviewDriveId ? `/api/media/gdrive-stream/${encodeURIComponent(resolvedPreviewDriveId)}` : ''),
    coverDriveId: finalCoverDriveId,
    coverMeta: coverValidation.dims || null,
    clipTitle: opts.clipTitle || opts.title,
    contentCategory: opts.category || '',
    groupName: opts.group || '',
    productionTool: opts.tool || 'gemini',
    batchTag: opts.batchTag || '',
    accountId: opts.accountId || '',
    accountName: opts.accountName || '',
    aspectRatio: opts.aspectRatio || '9:16',
    durationSec,
    width,
    height,
    commerceHook: opts.commerceHook || '',
    hasHiCreatorAd: opts.hasHiCreatorAd,
    actualCredits: opts.actualCredits,
    sourceMode: opts.sourceMode || '',
    douyinTitle: opts.douyinTitle || '',
    xhsTitle: opts.xhsTitle || '',
    notes: opts.notes || '',
    allowLandscapeVideo: Boolean(opts.allowLandscapeVideo || opts.aspectRatio === '16:9')
  });

  if (whiteboxScope) {
    payload.mode = opts.mode || 'single';
    payload.businessLine = opts.businessLine;
    payload.product_code = opts.productCode;
    payload.whitebox = opts.whitebox;
    payload.revisionVersion = revisionVersion;
    payload.draftOnly = opts.draftOnly === true;
    if (recordedFinal) {
      payload.finalStreamUrl = recordedFinal;
      if (payload.clips.length === 1) payload.clips[0].streamUrl = recordedFinal;
    }
  }
  if (opts.dryRun) {
    const verifyCommands = buildVerificationCommands({
      base,
      projectId: opts.projectId || '',
      videoDriveId: vid.id,
      coverDriveId: finalCoverDriveId
    });
    return {
      ok: true,
      dryRun: true,
      target: 'studio-v2',
      base,
      driveMethod: method,
      coverDims: coverValidation.dims,
      payload,
      verifyCommands
    };
  }

  const mergeRes = await submitStudioV2UploadMerge(base, payload, {
    token: opts.token || '',
    fetchImpl
  });
  const createdId = String(mergeRes.projectId || mergeRes.project?.id || opts.projectId || '');

  const verification = await verifyStudioV2Ingest({
    base,
    projectId: createdId,
    videoDriveId: vid.id,
    coverDriveId: finalCoverDriveId,
    verifyMedia: opts.skipMediaVerify !== true,
    requirePortraitRemoteCover: Boolean(finalCoverDriveId),
    scope: whiteboxScope,
    fetchImpl
  });

  const studioUrl = `${base}/studio?tab=review&project=${encodeURIComponent(verification.projectId)}`;
  return {
    ok: true,
    target: 'studio-v2',
    id: verification.projectId,
    projectId: verification.projectId,
    title: verification.project?.title || payload.title,
    batchTag: verification.project?.batchTag || payload.batchTag,
    contentCategory: verification.project?.contentCategory || payload.contentCategory,
    driveMethod: method,
    folderId,
    videoDriveId: vid.id,
    coverDriveId: finalCoverDriveId,
    coverDims: coverValidation.dims || verification.coverCheck?.dims || null,
    videoUrl: `${base}/api/media/gdrive-stream/${encodeURIComponent(vid.id)}`,
    coverUrl: finalCoverDriveId ? `${base}/api/media/gdrive-thumb/${encodeURIComponent(finalCoverDriveId)}` : '',
    studioUrl,
    totalProjects: verification.totalProjects,
    newestRank: verification.newestRank,
    verification: {
      ok: verification.ok,
      totalProjects: verification.totalProjects,
      newestRank: verification.newestRank,
      coverCheck: verification.coverCheck,
      videoCheck: verification.videoCheck
    },
    verifyCommands: verification.verifyCommands,
    project: verification.project
  };
}

function printUsage() {
  console.error([
    '白盒入墙（已登记媒体）与只读验真',
    '  写入须提供 --project-id --business-line --product-code --whitebox-json；--dry-run 仅调用服务端门禁。',
    '  1) 预检已登记的媒体，去掉 --dry-run 后送审',
    '     node scripts/upload-studio-v2.mjs --dry-run --project-id <片号> --video-drive-id <id> --cover-drive-id <id> --title "<标题>" \\',
    '       --business-line <线路> --product-code <产品> --whitebox-json <私有白盒 JSON>',
    '  2) 仅回读验真已有项目',
    '     node scripts/upload-studio-v2.mjs --verify-only --project-id <id>',
    '     node scripts/upload-studio-v2.mjs --verify-only --video-drive-id <id>'
  ].join('\n'));
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help === 'true' || args.h === 'true') {
    printUsage();
    process.exit(0);
  }

  const base = resolveStudioV2Base(args['studio-base'] || args.base);

  if (args['verify-only'] === 'true') {
    if (!args['project-id'] && !args.id && !args['video-drive-id']) {
      console.error('ERROR: --verify-only 必须提供 --project-id <id> 或 --video-drive-id <id>');
      process.exit(1);
    }
    const ver = await verifyStudioV2Ingest({
      base,
      projectId: args['project-id'] || args.id || '',
      videoDriveId: args['video-drive-id'] || '',
      coverDriveId: args['cover-drive-id'] || '',
      verifyMedia: args['skip-media-verify'] !== 'true',
      scope: { token: resolveStudioV2Auth(args.token), businessLine: args['business-line'], productCode: args['product-code'] }
    });
    const studioUrl = `${base}/studio?tab=review&project=${encodeURIComponent(ver.projectId)}`;
    const out = { ...ver, studioUrl };
    process.stderr.write(formatVerificationBanner(out));
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  if (args.manifest) {
    const manifest = JSON.parse(await readFile(args.manifest, 'utf8'));
    const existingMapRef = { map: null };
    const results = [];
    for (const item of manifest) {
      process.stderr.write(`Processing Studio V2 item: ${item.title || item.id}...\n`);
      const res = await runStudioV2IngestOne({
        base,
        proxyBase: args['proxy-base'] || '',
        token: args.token || '',
        folderId: item.folderId || args['folder-id'] || DEFAULT_DRIVE_FOLDER_ID,
        folderName: item.folderName || args.folder || DEFAULT_DRIVE_FOLDER_NAME,
        forceCli: process.env.SOLO_GDRIVE_FORCE_CLI === '1' || args['use-cli'] === 'true',
        skipList: args['skip-list'] === 'true',
        videoPath: item.videoPath || '',
        coverPath: item.coverPath || '',
        videoDriveId: item.videoDriveId || '',
        coverDriveId: item.coverDriveId || '',
        projectId: item.projectId || '',
        whiteboxPreflight: true,
        businessLine: item.businessLine,
        productCode: item.product_code,
        whitebox: item.whitebox,
        mode: item.mode || 'single',
        title: item.title,
        clipTitle: item.clipTitle || item.title,
        category: item.contentCategory || item.category || '',
        group: item.groupName || item.group || '',
        tool: item.productionTool || item.tool || 'gemini',
        batchTag: item.batchTag || '',
        accountId: item.accountId || '',
        accountName: item.accountName || '',
        aspectRatio: item.aspectRatio || '9:16',
        duration: item.durationSec || item.durationText || '',
        spec: item.specText || '',
        commerceHook: item.commerceHook || '',
        hasHiCreatorAd: item.hasHiCreatorAd,
        actualCredits: item.actualCredits,
        sourceMode: item.sourceMode || '',
        douyinTitle: item.douyinTitle || '',
        xhsTitle: item.xhsTitle || '',
        notes: item.notes || '',
        allowNoCover: args['allow-no-cover'] === 'true',
        allowLandscapeCover: args['allow-landscape-cover'] === 'true',
        allowAnyPortrait: args['allow-any-portrait'] === 'true',
        allowDuplicate: args['allow-duplicate'] === 'true',
        skipDedup: args['skip-dedup'] === 'true',
        skipMediaVerify: args['skip-media-verify'] === 'true',
        dryRun: args['dry-run'] === 'true'
      }, { existingMapRef });
      if (!res.dryRun) process.stderr.write(formatVerificationBanner(res));
      results.push(res);
    }
    if (args.out) {
      await writeFile(args.out, JSON.stringify(results, null, 2), 'utf8');
      process.stderr.write(`Saved Studio V2 results to ${args.out}\n`);
    }
    console.log(JSON.stringify(results, null, 2));
    return;
  }

  if ((!args.video && !args['video-drive-id']) || !args.title) {
    printUsage();
    process.exit(1);
  }

  const res = await runStudioV2IngestOne({
    base,
    proxyBase: args['proxy-base'] || '',
    token: args.token || '',
    folderId: args['folder-id'] || DEFAULT_DRIVE_FOLDER_ID,
    folderName: args.folder || DEFAULT_DRIVE_FOLDER_NAME,
    forceCli: process.env.SOLO_GDRIVE_FORCE_CLI === '1' || args['use-cli'] === 'true',
    skipList: args['skip-list'] === 'true',
    videoPath: args.video || '',
    coverPath: args.cover || '',
    videoDriveId: args['video-drive-id'] || '',
    previewDriveId: args['preview-drive-id'] || '',
    previewVideoPath: args['preview-video'] || '',
    previewVideoUrl: args['preview-video-url'] || '',
    skipFaststart: args['skip-faststart'] === 'true',
    skipPreview: args['skip-preview'] === 'true',
    generatePreview: args['generate-preview'] === 'true',
    coverDriveId: args['cover-drive-id'] || '',
    projectId: args['project-id'] || '',
    whiteboxPreflight: true,
    draftOnly: args['draft-only'] === 'true',
    revisionVersion: args['revision-version'] || '',
    businessLine: args['business-line'],
    productCode: args['product-code'],
    whitebox: args['whitebox-json'] ? JSON.parse(await readFile(args['whitebox-json'], 'utf8')) : undefined,
    mode: args.mode || '',
    title: args.title,
    clipTitle: args['clip-title'] || args.title,
    category: args.category || args['content-category'] || '',
    group: args.group || '',
    tool: args.tool || args['production-tool'] || 'gemini',
    batchTag: args['batch-tag'] || '',
    accountId: args['account-id'] || '',
    accountName: args['account-name'] || '',
    aspectRatio: args['aspect-ratio'] || '9:16',
    duration: args.duration || '',
    spec: args.spec || '',
    commerceHook: args['commerce-hook'] || '',
    hasHiCreatorAd: args['has-hicreator-ad'] === 'false' ? false : (args['has-hicreator-ad'] === 'true' ? true : undefined),
    actualCredits: args['actual-credits'],
    sourceMode: args['source-mode'] || '',
    douyinTitle: args['douyin-title'] || '',
    xhsTitle: args['xhs-title'] || '',
    notes: args.notes || '',
    allowNoCover: args['allow-no-cover'] === 'true',
    allowLandscapeCover: args['allow-landscape-cover'] === 'true',
    allowAnyPortrait: args['allow-any-portrait'] === 'true',
    allowLandscapeVideo: args['allow-landscape-video'] === 'true',
    allowDuplicate: args['allow-duplicate'] === 'true',
    skipDedup: args['skip-dedup'] === 'true',
    skipMediaVerify: args['skip-media-verify'] === 'true',
    dryRun: args['dry-run'] === 'true'
  });

  if (!res.dryRun) {
    process.stderr.write(formatVerificationBanner(res));
  }
  console.log(JSON.stringify(res, null, 2));
}

const isDirectEntry = process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
if (isDirectEntry) {
  main().catch((err) => {
    console.error(err?.missing ? JSON.stringify({ error: err.message, status: 'draft_incomplete', missing: err.missing }) :
      err?.message || String(err));
    process.exit(1);
  });
}
