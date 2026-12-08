#!/usr/bin/env node
import { readFile, stat, mkdtemp, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { basename, extname, join } from 'node:path';
import { tmpdir } from 'node:os';

const execFileAsync = promisify(execFile);
const DEFAULT_BASE = process.env.SOLO_PREVIEW_BASE || 'https://solo-content-workspace.duibiao-ads.workers.dev';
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

function guessMime(filePath) {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  return 'application/octet-stream';
}

async function extractAutoCover(videoPath, tempDir) {
  const outPath = join(tempDir, basename(videoPath, extname(videoPath)) + '-auto.webp');
  for (const ss of ['0.5', '0']) {
    try {
      await execFileAsync('ffmpeg', ['-y', '-ss', ss, '-i', videoPath, '-frames:v', '1', '-vf', 'scale=720:-2', '-quality', '84', outPath], { timeout: 25000 });
      const info = await stat(outPath);
      if (info.size > 0 && info.size < 500 * 1024) {
        return { path: outPath, mime: 'image/webp' };
      }
    } catch { /* Try fallback timestamp. */ }
  }
  return null;
}

async function maybeCompressCover(coverPath, tempDir) {
  if (!coverPath) return null;
  const ext = extname(coverPath).toLowerCase();
  if (ext === '.webp') return { path: coverPath, mime: 'image/webp' };
  const outPath = join(tempDir, basename(coverPath, ext) + '.webp');
  try {
    await execFileAsync('ffmpeg', ['-y', '-i', coverPath, '-vf', 'scale=720:-2', '-quality', '84', outPath], { timeout: 20000 });
    const info = await stat(outPath);
    if (info.size > 0 && info.size < 500 * 1024) {
      return { path: outPath, mime: 'image/webp' };
    }
  } catch { /* Fall back to original cover if ffmpeg fails. */ }
  return { path: coverPath, mime: guessMime(coverPath) };
}

async function fetchJsonWithRetry(url, options, retries = 3) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { ...options, signal: AbortSignal.timeout(45000) });
      const text = await res.text();
      let data = {};
      try { data = JSON.parse(text); } catch { data = { message: text.slice(0, 200) }; }
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${data.message || data.error || text.slice(0, 120)}`);
      return data;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await new Promise(r => setTimeout(r, attempt * 800));
    }
  }
  throw lastErr;
}

async function uploadFile(base, filePath, mimeType, stableFileId) {
  const bytes = await readFile(filePath);
  const init = await fetchJsonWithRetry(`${base}/api/media/upload/init`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-workspace-id': WORKSPACE_ID },
    body: JSON.stringify({
      fileId: stableFileId,
      filename: basename(filePath),
      mimeType,
      sizeBytes: bytes.length
    })
  });
  const { fileId, chunkSize, chunkCount } = init;
  let nextIdx = 0;
  let completed = 0;
  const concurrency = 4;
  async function worker() {
    while (true) {
      const i = nextIdx++;
      if (i >= chunkCount) return;
      const slice = bytes.subarray(i * chunkSize, Math.min(bytes.length, (i + 1) * chunkSize));
      await fetchJsonWithRetry(`${base}/api/media/upload/chunk`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-workspace-id': WORKSPACE_ID },
        body: JSON.stringify({
          fileId,
          chunkIndex: i,
          dataB64: slice.toString('base64')
        })
      }, 5);
      completed++;
      if (completed % 10 === 0 || completed === chunkCount) {
        process.stdout.write(`  [${basename(filePath)}] ${completed}/${chunkCount} chunks\n`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, chunkCount) }, () => worker()));
  return fileId;
}

export async function uploadEntry(base, entry) {
  const tempDir = await mkdtemp(join(tmpdir(), 'solo-cover-'));
  try {
    const videoId = entry.id || undefined;
    const videoFileId = await uploadFile(
      base,
      entry.videoPath,
      guessMime(entry.videoPath),
      videoId ? `mf-${videoId}-video` : undefined
    );
    let coverFileId = '';
    const prepared = entry.coverPath
      ? await maybeCompressCover(entry.coverPath, tempDir)
      : await extractAutoCover(entry.videoPath, tempDir);
    if (prepared) {
      coverFileId = await uploadFile(
        base,
        prepared.path,
        prepared.mime,
        videoId ? `mf-${videoId}-cover` : undefined
      );
    }
    const saved = await fetchJsonWithRetry(`${base}/api/media/videos`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-workspace-id': WORKSPACE_ID },
      body: JSON.stringify({
        id: videoId,
        title: entry.title,
        workDate: entry.workDate || '',
        groupName: entry.groupName || '成片',
        status: entry.status || '待审片',
        videoFileId,
        coverFileId,
        durationText: entry.durationText || '',
        specText: entry.specText || '',
        douyinTitle: entry.douyinTitle || '',
        douyinBody: entry.douyinBody || '',
        douyinTags: entry.douyinTags || '',
        xhsTitle: entry.xhsTitle || '',
        xhsBody: entry.xhsBody || '',
        xhsTags: entry.xhsTags || '',
        notes: entry.notes || '',
        sourcePath: entry.videoPath
      })
    });
    return saved.video;
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  const base = (args.base || DEFAULT_BASE).replace(/\/$/, '');
  if (args.manifest) {
    const list = JSON.parse(await readFile(args.manifest, 'utf8'));
    let existingIds = new Set();
    if (args['skip-existing']) {
      const existing = await fetchJsonWithRetry(`${base}/api/media/videos`, { method: 'GET' });
      existingIds = new Set((existing.videos || []).map(v => v.id));
    }
    for (const item of list) {
      if (item.id && existingIds.has(item.id)) {
        console.log(`Skipping already uploaded: ${item.id}`);
        continue;
      }
      console.log(`Uploading ${item.id || item.title}...`);
      const v = await uploadEntry(base, item);
      console.log(`Done: ${v.id} -> ${base}${v.videoUrl}`);
    }
  } else {
    if (!args.video || !args.title) {
      console.error('Usage: node scripts/upload-preview-video.mjs --video <mp4> --title <title> [--date YYYY-MM-DD] [--cover <png>] [--group <group>]');
      process.exit(1);
    }
    const v = await uploadEntry(base, {
      id: args.id,
      videoPath: args.video,
      coverPath: args.cover,
      title: args.title,
      workDate: args.date || '',
      groupName: args.group || '成片',
      status: args.status || '待审片',
      durationText: args.duration || '',
      specText: args.spec || '',
      douyinTitle: args['douyin-title'] || '',
      douyinBody: args['douyin-body'] || '',
      douyinTags: args['douyin-tags'] || '',
      xhsTitle: args['xhs-title'] || '',
      xhsBody: args['xhs-body'] || '',
      xhsTags: args['xhs-tags'] || ''
    });
    console.log(JSON.stringify(v, null, 2));
  }
}
