#!/usr/bin/env node
import { readFile, writeFile, stat, access } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { basename } from 'node:path';
import { loadDriveProxyConfig, uploadFileViaProxy, finalizeDriveUpload, DEFAULT_RUNNER_UA } from './upload-drive.mjs';
import { mirrorToSecondaryTargets } from './dual-sync-targets.mjs';
import { ensureFaststartMp4 } from '../src/domain/video-faststart-preview.mjs';

const execFileAsync = promisify(execFile);
const DEFAULT_BASE = process.env.SOLO_PREVIEW_BASE || 'https://solo-content-workspace.duibiao-ads.workers.dev';
const DEFAULT_FOLDER_NAME = process.env.SOLO_GDRIVE_FOLDER || 'suishouji-内容预览';
const DEFAULT_FOLDER_ID = process.env.SOLO_GDRIVE_FOLDER_ID || '1ltcdd4og1PctipggHrzv5RxlTThfjbzi';
const WORKSPACE_ID = process.env.SOLO_WORKSPACE_ID || 'a0000000-0000-4000-8000-000000000001';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) { out[key] = 'true'; }
    else { out[key] = next; i++; }
  }
  return out;
}

async function runGdrive(args, retries = 5) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const { stdout, stderr } = await execFileAsync('gdrive', args, { maxBuffer: 10 * 1024 * 1024, timeout: 180000 });
      return { stdout, stderr };
    } catch (err) {
      lastErr = err;
      const msg = (err.stderr || err.message || '');
      const isRate = /rateLimitExceeded|RATE_LIMIT_EXCEEDED|defaultPerMinutePerProject|403|429|500|502|503/i.test(msg);
      if ((msg.includes('storageQuotaExceeded') || msg.includes('dailyLimitExceeded')) && !isRate) {
        throw err;
      }
      if (attempt < retries && isRate) {
        const waitMs = Math.min(25000, 2500 * Math.pow(2, attempt - 1));
        process.stderr.write(`  [gdrive retry ${attempt}/${retries}] waiting ${waitMs}ms...\n`);
        await new Promise(r => setTimeout(r, waitMs));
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
    if (folderId !== DEFAULT_FOLDER_ID) {
      await shareAnyoneReader(folderId);
    }
    return folderId;
  }
  const { stdout } = await runGdrive(['readonly', 'search', '--name-exact', folderName, '--json']);
  const found = JSON.parse(stdout || '[]').find(x => x.mimeType === 'application/vnd.google-apps.folder');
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

async function uploadToDrive(filePath, folderId, existingMap) {
  const name = basename(filePath);
  const existing = existingMap.get(name);
  const st = await stat(filePath);
  if (existing && Number(existing.size || 0) === st.size) {
    console.log(`  [gdrive skip] ${name} -> ${existing.id}`);
    return { id: existing.id, sizeBytes: st.size, name };
  }
  const { stdout } = await runGdrive(['mutate', 'upload', filePath, '--parent', folderId]);
  const m = stdout.match(/ID:\s*([A-Za-z0-9_-]+)/);
  if (!m) throw new Error(`Failed to parse Drive ID from upload output: ${stdout}`);
  const id = m[1];
  await shareAnyoneReader(id);
  existingMap.set(name, { id, name, size: String(st.size) });
  console.log(`  [gdrive uploaded] ${name} (${(st.size / 1048576).toFixed(2)} MB) -> ${id}`);
  await new Promise(r => setTimeout(r, 1200));
  return { id, sizeBytes: st.size, name };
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
    `${stem}-封面.webp`
  ];
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      /* Continue checking next suffix. */
    }
  }
  return '';
}

export function parseImageDimensionsBuffer(buf) {
  if (!buf || buf.length < 24) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR width/height at offset 16..24
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), format: 'png' };
  }
  // JPEG: FF D8 ... SOF0..SOF3 / SOF5..SOF7 / SOF9..SOF11 / SOF13..SOF15
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) { i += 2; continue; }
      const segLen = buf.readUInt16BE(i + 2);
      if (segLen < 2) break;
      if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5), format: 'jpeg' };
      }
      i += 2 + segLen;
    }
  }
  // WebP: RIFF....WEBP (VP8X / VP8 / VP8L)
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

export async function validatePreviewCover(coverPath, { allowNoCover = false, allowLandscapeCover = false } = {}) {
  if (!coverPath) {
    if (allowNoCover) return { ok: true, coverPath: '', dims: null };
    throw new Error('MISSING_COVER: 每条成片必须提供 9:16 (1080×1920) guizang-social-card 封面图（或放置同名 -封面.png），严禁无封面直传');
  }
  await access(coverPath);
  const dims = await probeImageDimensions(coverPath);
  if (dims && !allowLandscapeCover && dims.width >= dims.height) {
    throw new Error(`COVER_NOT_9X16_PORTRAIT: 封面 ${basename(coverPath)} 尺寸为 ${dims.width}×${dims.height}（非 9:16 竖屏），预览卡片会被裁切吞字，请先生成 1080×1920 竖版封面后再上传`);
  }
  return { ok: true, coverPath, dims };
}

async function registerVideo(base, payload) {
  const res = await fetch(`${base}/api/media/videos`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-workspace-id': WORKSPACE_ID, 'user-agent': DEFAULT_RUNNER_UA },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000)
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { message: text }; }
  if (!res.ok) throw new Error(`API ${res.status}: ${data.message || data.error || text}`);
  await mirrorToSecondaryTargets({
    primaryBase: base,
    path: '/api/media/videos',
    method: 'POST',
    body: payload,
    workspaceId: WORKSPACE_ID,
    headers: { 'user-agent': DEFAULT_RUNNER_UA }
  });
  return data.video;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  const base = (args.base || DEFAULT_BASE).replace(/\/$/, '');
  const prepareOnly = args['prepare-only'] === 'true';
  const syncOnly = args['sync-only'] === 'true';
  const allowNoCover = args['allow-no-cover'] === 'true';
  const allowLandscapeCover = args['allow-landscape-cover'] === 'true';

  if (args.manifest) {
    const manifest = JSON.parse(await readFile(args.manifest, 'utf8'));
    let records = manifest;
    const skipList = args['skip-list'] === 'true';
    const proxyCfg = loadDriveProxyConfig();
    const forceCli = process.env.SOLO_GDRIVE_FORCE_CLI === '1' || args['use-cli'] === 'true';
    if (!syncOnly) {
      const targetFolderId = args['folder-id'] || DEFAULT_FOLDER_ID;
      let folderId = targetFolderId;
      let existingMap = null;
      let useProxy = !forceCli && proxyCfg.configured;
      if (useProxy && args.base) proxyCfg.apiBase = args.base.replace(/\/+$/, '');
      records = [];
      for (const item of manifest) {
        console.log(`Processing ${item.id || item.title}...`);
        const resolvedCoverPath = item.coverPath || await resolveSiblingCover(item.videoPath);
        await validatePreviewCover(resolvedCoverPath, { allowNoCover, allowLandscapeCover });
        let uploadItemVideoPath = item.videoPath;
        if (uploadItemVideoPath && args['skip-faststart'] !== 'true') {
          try {
            const fsRes = await ensureFaststartMp4(uploadItemVideoPath);
            if (fsRes.remuxed && fsRes.videoPath) {
              uploadItemVideoPath = fsRes.videoPath;
              console.log(`  [faststart] 自动补齐 +faststart: ${basename(uploadItemVideoPath)}`);
            }
          } catch (fsErr) {
            console.warn(`  [faststart warn] ${fsErr?.message || fsErr}`);
          }
        }
        let vid = null;
        let cov = null;
        if (useProxy) {
          try {
            vid = await uploadFileViaProxy(proxyCfg, uploadItemVideoPath, { folderId: targetFolderId, finalize: false });
            cov = resolvedCoverPath ? await uploadFileViaProxy(proxyCfg, resolvedCoverPath, { folderId: targetFolderId, finalize: false }) : null;
            await finalizeDriveUpload(proxyCfg, {
              videoFileId: vid.id,
              coverFileId: cov?.id || '',
              shareAnyoneReader: true
            });
          } catch (proxyErr) {
            const msg = proxyErr?.message || String(proxyErr);
            if (!/DRIVE_PROXY_(?:503|401|404|NOT_CONFIGURED)|尚未配置/i.test(msg)) {
              throw proxyErr;
            }
            console.warn(`  [drive-proxy fallback] 批量模式云端代理不可用 (${msg})，切换本地 gdrive CLI...`);
            useProxy = false;
            vid = null;
            cov = null;
          }
        }
        if (!vid) {
          if (!existingMap) {
            folderId = await resolveFolderId(targetFolderId, args.folder || DEFAULT_FOLDER_NAME);
            existingMap = skipList ? new Map() : await listFolderMap(folderId);
          }
          vid = await uploadToDrive(item.videoPath, folderId, existingMap);
          cov = resolvedCoverPath ? await uploadToDrive(resolvedCoverPath, folderId, existingMap) : null;
        }
        records.push({
          ...item,
          storageProvider: 'gdrive',
          videoDriveId: vid.id,
          coverDriveId: cov?.id || '',
          fileSizeBytes: vid.sizeBytes + (cov?.sizeBytes || 0),
          ...driveUrls(vid.id, cov?.id || '')
        });
      }
      if (args.out) {
        await writeFile(args.out, JSON.stringify(records, null, 2), 'utf8');
        console.log(`Saved Drive manifest to ${args.out}`);
      }
    }
    if (!prepareOnly) {
      for (const rec of records) {
        const saved = await registerVideo(base, {
          id: rec.id,
          title: rec.title,
          groupName: rec.groupName || '成片',
          status: rec.status || '待审片',
          storageProvider: 'gdrive',
          videoFileId: '',
          coverFileId: '',
          externalVideoUrl: rec.externalVideoUrl,
          externalCoverUrl: rec.externalCoverUrl,
          externalDownloadUrl: rec.externalDownloadUrl,
          fileSizeBytes: rec.fileSizeBytes || 0,
          durationText: rec.durationText || '',
          specText: rec.specText || '',
          douyinTitle: rec.douyinTitle || '',
          douyinBody: rec.douyinBody || '',
          douyinTags: rec.douyinTags || '',
          xhsTitle: rec.xhsTitle || '',
          xhsBody: rec.xhsBody || '',
          xhsTags: rec.xhsTags || '',
          notes: rec.notes || '',
          sourcePath: rec.videoPath || '',
          bgmTrack: rec.bgmTrack || null,
          voiceTrack: rec.voiceTrack || null,
          featured: Boolean(rec.featured),
          priorityLabel: rec.priorityLabel || '',
          ...(rec.requester ? { requester: rec.requester } : {}),
          ...(rec.actualCredits !== undefined ? { actualCredits: rec.actualCredits, creditsSource: 'actual' } : {}),
          ...(rec.estimatedCredits !== undefined ? { estimatedCredits: rec.estimatedCredits } : {}),
          ...(rec.estimatedCreditsNote ? { estimatedCreditsNote: rec.estimatedCreditsNote } : {}),
          ...(rec.productionTime ? { productionTime: rec.productionTime } : {})
        });
        console.log(`Synced to API: ${saved.id} -> ${saved.videoUrl}`);
      }
      if (args.cleanup === 'true') {
        const res = await fetch(`${base}/api/media/cleanup-orphans`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-workspace-id': WORKSPACE_ID, 'user-agent': DEFAULT_RUNNER_UA },
          body: '{}'
        });
        console.log('Cleanup orphans:', await res.text());
      }
    }
  } else {
    if (!args.video || !args.title) {
      console.error('Usage: node scripts/upload-preview-gdrive.mjs --video <mp4> --title <title> [--cover <png>] [--group <group>]');
      process.exit(1);
    }
    const resolvedCover = args.cover || await resolveSiblingCover(args.video);
    await validatePreviewCover(resolvedCover, { allowNoCover, allowLandscapeCover });
    let singleUploadVideoPath = args.video;
    if (singleUploadVideoPath && !args['video-drive-id'] && args['skip-faststart'] !== 'true') {
      try {
        const fsRes = await ensureFaststartMp4(singleUploadVideoPath);
        if (fsRes.remuxed && fsRes.videoPath) {
          singleUploadVideoPath = fsRes.videoPath;
          console.log(`  [faststart] 自动补齐 +faststart: ${basename(singleUploadVideoPath)}`);
        }
      } catch (fsErr) {
        console.warn(`  [faststart warn] ${fsErr?.message || fsErr}`);
      }
    }
    const proxyCfg = loadDriveProxyConfig();
    const forceCli = process.env.SOLO_GDRIVE_FORCE_CLI === '1' || args['use-cli'] === 'true';
    const videoDriveIdArg = args['video-drive-id'] || '';
    const coverDriveIdArg = args['cover-drive-id'] || '';
    const skipList = args['skip-list'] === 'true';

    const videoMetaPayload = {
      id: args.id,
      title: args.title,
      groupName: args.group || '成片',
      status: args.status || '待审片',
      storageProvider: 'gdrive',
      videoFileId: '',
      coverFileId: '',
      durationText: args.duration || '',
      specText: args.spec || '',
      douyinTitle: args['douyin-title'] || '',
      douyinBody: args['douyin-body'] || '',
      douyinTags: args['douyin-tags'] || '',
      xhsTitle: args['xhs-title'] || '',
      xhsBody: args['xhs-body'] || '',
      xhsTags: args['xhs-tags'] || '',
      sourcePath: args.video,
      bgmTrack: args['bgm-json'] ? JSON.parse(args['bgm-json']) : (args['bgm-title'] ? { id: args['bgm-id'] || '', title: args['bgm-title'], style: args['bgm-style'] || '科技极简干货', audioUrl: args['bgm-url'] || '' } : undefined),
      voiceTrack: args['voice-id'] ? { id: args['voice-id'], name: args['voice-name'] || args['voice-id'], pinned: args['voice-id'] === 'male-qn-jingying-jingpin' } : undefined,
      featured: args.featured === 'true',
      priorityLabel: args['priority-label'] || (args.featured === 'true' ? '重点查看' : ''),
      ...(args.requester ? { requester: args.requester } : {}),
      ...(args['qa-summary'] ? { qaSummary: args['qa-summary'] } : {}),
      ...(args.notes ? { notes: args.notes } : {}),
      ...(args['actual-credits'] !== undefined ? { actualCredits: Number(args['actual-credits']), creditsSource: 'actual' } : {}),
      ...(args['estimated-credits'] !== undefined ? { estimatedCredits: Number(args['estimated-credits']) } : {}),
      ...(args['credits-note'] ? { estimatedCreditsNote: args['credits-note'] } : {}),
      ...(args['production-time'] ? { productionTime: args['production-time'] } : {})
    };

    let vid = null;
    let cov = null;
    let proxyHandled = false;
    if (!videoDriveIdArg && !forceCli && proxyCfg.configured) {
      try {
        if (args.base) proxyCfg.apiBase = args.base.replace(/\/+$/, '');
        const folderId = args['folder-id'] || DEFAULT_FOLDER_ID;
        console.log(`  [drive-proxy] 使用受鉴权 Resumable 直传至目录 ${folderId}...`);
        vid = await uploadFileViaProxy(proxyCfg, singleUploadVideoPath, { folderId, finalize: false });
        cov = resolvedCover ? await uploadFileViaProxy(proxyCfg, resolvedCover, { folderId, finalize: false }) : null;
        const fin = await finalizeDriveUpload(proxyCfg, {
          videoFileId: vid.id,
          coverFileId: cov?.id || '',
          shareAnyoneReader: true,
          registerVideo: videoMetaPayload
        });
        if (fin.video) {
          await mirrorToSecondaryTargets({
            primaryBase: proxyCfg.apiBase || base,
            path: '/api/media/videos',
            method: 'POST',
            body: {
              ...videoMetaPayload,
              ...driveUrls(vid.id, cov?.id || ''),
              fileSizeBytes: vid.sizeBytes + (cov?.sizeBytes || 0)
            },
            workspaceId: WORKSPACE_ID,
            headers: { 'user-agent': DEFAULT_RUNNER_UA }
          });
          console.log(JSON.stringify(fin.video, null, 2));
          proxyHandled = true;
          process.exit(0);
        }
      } catch (proxyErr) {
        const msg = proxyErr?.message || String(proxyErr);
        if (!/DRIVE_PROXY_(?:503|401|404|NOT_CONFIGURED)|尚未配置/i.test(msg)) {
          throw proxyErr;
        }
        console.warn(`  [drive-proxy fallback] 云端代理不可用 (${msg})，自动回落本地 gdrive CLI...`);
      }
    }
    if (!proxyHandled && videoDriveIdArg) {
      const vst = await stat(args.video);
      const cst = resolvedCover ? await stat(args.cover || resolvedCover) : { size: 0 };
      vid = { id: videoDriveIdArg, sizeBytes: vst.size };
      cov = coverDriveIdArg ? { id: coverDriveIdArg, sizeBytes: cst.size } : null;
    } else if (!proxyHandled) {
      const folderId = await resolveFolderId(args['folder-id'] || DEFAULT_FOLDER_ID, args.folder || DEFAULT_FOLDER_NAME);
      const existingMap = skipList ? new Map() : await listFolderMap(folderId);
      vid = await uploadToDrive(singleUploadVideoPath, folderId, existingMap);
      cov = resolvedCover ? await uploadToDrive(resolvedCover, folderId, existingMap) : null;
    }
    const saved = await registerVideo(base, {
      ...videoMetaPayload,
      ...driveUrls(vid.id, cov?.id || ''),
      fileSizeBytes: vid.sizeBytes + (cov?.sizeBytes || 0)
    });
    console.log(JSON.stringify(saved, null, 2));
  }
}
