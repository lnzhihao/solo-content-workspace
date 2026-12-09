#!/usr/bin/env node
import http from 'node:http';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { homedir, hostname, cpus, totalmem, tmpdir } from 'node:os';

const execFileAsync = promisify(execFile);
const HOST = process.env.LOCAL_MEDIA_HOST || '127.0.0.1';
const PORT = Number(process.env.LOCAL_MEDIA_PORT || 8769);
const HOME = homedir();
const THUMB_CACHE_DIR = resolve(tmpdir(), 'suishouji-thumb-cache');
const inFlightThumbs = new Map();

export function resolveFfmpegBin() {
  const candidates = [
    process.env.FFMPEG_BIN,
    resolve(HOME, '.local/bin/ffmpeg'),
    '/opt/homebrew/bin/ffmpeg',
    '/usr/local/bin/ffmpeg'
  ].filter(Boolean);
  for (const bin of candidates) {
    if (existsSync(bin)) return bin;
  }
  return 'ffmpeg';
}

export const ALLOWED_MEDIA_ROOTS = [
  resolve(HOME, 'Desktop/视频生成'),
  resolve(HOME, 'Desktop/视频')
];

const VIDEO_EXT_RE = /\.(mp4|mov|m4v|webm)$/i;
const IMAGE_EXT_RE = /\.(png|jpg|jpeg|webp)$/i;
const ALLOWED_MEDIA_EXT = /\.(mp4|mov|m4v|webm|png|jpg|jpeg|webp)$/i;

const MIME_MAP = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.webm': 'video/webm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

export function resolveCorsOrigin(origin) {
  if (!origin) return '*';
  try {
    const u = new URL(origin);
    if (
      u.hostname === 'suishouji.wang' ||
      u.hostname.endsWith('.suishouji.wang') ||
      u.hostname.endsWith('.workers.dev') ||
      u.hostname === 'localhost' ||
      u.hostname === '127.0.0.1' ||
      u.hostname === '[::1]'
    ) {
      return u.origin;
    }
    return '';
  } catch {
    return '';
  }
}

export function buildCorsHeaders(origin) {
  const allowed = resolveCorsOrigin(origin);
  const headers = {
    'Access-Control-Allow-Origin': allowed || 'https://suishouji.wang',
    'Access-Control-Allow-Private-Network': 'true',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, Content-Type',
    'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length'
  };
  if (allowed && allowed !== '*') {
    headers.Vary = 'Origin';
  }
  return headers;
}

function sendJson(res, status, payload, origin) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    ...buildCorsHeaders(origin),
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

export async function validateSafeMediaPath(filePath, roots = ALLOWED_MEDIA_ROOTS) {
  if (typeof filePath !== 'string' || !filePath.trim() || filePath.includes('\0')) {
    throw new Error('INVALID_PATH');
  }
  const abs = resolve(filePath.trim());
  if (!ALLOWED_MEDIA_EXT.test(abs)) {
    throw new Error('UNSUPPORTED_EXTENSION');
  }
  const lexicalInside = roots.some(root => abs === root || abs.startsWith(root + '/'));
  if (!lexicalInside) {
    throw new Error('PATH_OUTSIDE_WHITELIST');
  }
  const real = await realpath(abs);
  const realRoots = await Promise.all(
    roots.map(async r => {
      try {
        return await realpath(r);
      } catch {
        return r;
      }
    })
  );
  const inside = realRoots.some(root => real === root || real.startsWith(root + '/'));
  if (!inside) {
    throw new Error('PATH_OUTSIDE_WHITELIST');
  }
  return real;
}

export async function resolveThumbPath(mediaPath, roots = ALLOWED_MEDIA_ROOTS) {
  const safePath = await validateSafeMediaPath(mediaPath, roots);
  if (IMAGE_EXT_RE.test(safePath)) return safePath;
  if (!VIDEO_EXT_RE.test(safePath)) return null;
  const stem = safePath.replace(/\.[^.]+$/, '');
  const candidates = [
    `${stem}-封面.png`,
    `${stem}-封面.jpg`,
    `${stem}-封面.jpeg`,
    `${stem}-封面.webp`,
    `${stem}.png`,
    `${stem}.jpg`,
    `${stem}.jpeg`,
    `${stem}.webp`
  ];
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    try {
      const safeCover = await validateSafeMediaPath(candidate, roots);
      const st = await stat(safeCover);
      if (st.isFile()) return safeCover;
    } catch {
      /* Ignore unreadable or symlink-escaped candidate. */
    }
  }
  return null;
}

async function extractCachedVideoThumb(safePath) {
  const st = await stat(safePath);
  if (!st.isFile()) return null;
  const key = createHash('sha1').update(`${safePath}:${st.mtimeMs}:${st.size}`).digest('hex');
  const outPath = resolve(THUMB_CACHE_DIR, `${key}.jpg`);
  try {
    if (existsSync(outPath)) {
      const cached = await stat(outPath);
      if (cached.isFile() && cached.size > 0) return outPath;
    }
  } catch {
    /* Fall through to regenerate. */
  }
  if (inFlightThumbs.has(key)) return inFlightThumbs.get(key);

  const task = (async () => {
    const ffmpegBin = resolveFfmpegBin();
    await mkdir(THUMB_CACHE_DIR, { recursive: true });
    const tmpOut = `${outPath}.${process.pid}.${Date.now()}.tmp.jpg`;
    const runExtract = async ss => {
      await execFileAsync(
        ffmpegBin,
        ['-y', '-ss', ss, '-i', safePath, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', '-f', 'image2', tmpOut],
        { timeout: 8000, maxBuffer: 2 * 1024 * 1024 }
      );
      const s = await stat(tmpOut);
      return s.isFile() && s.size > 0;
    };
    try {
      let ok = false;
      try {
        ok = await runExtract('0.5');
      } catch {
        ok = false;
      }
      if (!ok) {
        ok = await runExtract('0');
      }
      if (!ok) {
        await unlink(tmpOut).catch(() => {});
        return null;
      }
      await rename(tmpOut, outPath);
      return outPath;
    } catch {
      await unlink(tmpOut).catch(() => {});
      return null;
    }
  })();

  inFlightThumbs.set(key, task);
  try {
    return await task;
  } finally {
    inFlightThumbs.delete(key);
  }
}

export function parseRangeHeader(rangeHeader, totalSize) {
  if (!rangeHeader || typeof rangeHeader !== 'string') return null;
  const m = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!m) return { invalid: true };
  const [, rawStart, rawEnd] = m;
  if (!rawStart && !rawEnd) return { invalid: true };

  let start;
  let end;
  if (!rawStart) {
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Number(rawEnd) : totalSize - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
    return { invalid: true };
  }
  end = Math.min(end, totalSize - 1);
  return { start, end };
}

export function parseVmStat(stdout) {
  const pageMatch = /page size of (\d+) bytes/i.exec(stdout || '');
  const pageSize = pageMatch ? Number(pageMatch[1]) : 16384;
  const readPages = label => {
    const re = new RegExp(`"?${label}"?:\\s+(\\d+)\\.?`, 'i');
    const m = re.exec(stdout || '');
    return m ? Number(m[1]) : 0;
  };
  return {
    pageSize,
    free: readPages('Pages free'),
    active: readPages('Pages active'),
    inactive: readPages('Pages inactive'),
    speculative: readPages('Pages speculative'),
    wired: readPages('Pages wired down'),
    purgeable: readPages('Pages purgeable'),
    compressor: readPages('Pages occupied by compressor')
  };
}

export function parseSwapUsage(stdout) {
  const m = /used\s*=\s*([\d.]+)\s*([MGK]?)/i.exec(stdout || '');
  if (!m) return 0;
  const val = Number(m[1]);
  const unit = (m[2] || 'M').toUpperCase();
  if (!Number.isFinite(val)) return 0;
  if (unit === 'G') return Math.round(val * 1024 * 10) / 10;
  if (unit === 'K') return Math.round((val / 1024) * 10) / 10;
  return Math.round(val * 10) / 10;
}

async function safeExec(bin, args, timeout = 3000) {
  try {
    const { stdout } = await execFileAsync(bin, args, { timeout, maxBuffer: 2 * 1024 * 1024 });
    return stdout || '';
  } catch {
    return '';
  }
}

export async function collectSystemMetrics() {
  const [vmOut, memOut, swapOut, psOut] = await Promise.all([
    safeExec('vm_stat', []),
    safeExec('sysctl', ['-n', 'hw.memsize']),
    safeExec('sysctl', ['vm.swapusage']),
    safeExec('ps', ['-axo', 'comm='])
  ]);

  const parsedMem = Number(memOut.trim());
  const totalBytes = Number.isFinite(parsedMem) && parsedMem > 0 ? parsedMem : totalmem();
  const vm = parseVmStat(vmOut);
  const rawUsedBytes = (vm.active + vm.wired + vm.compressor) * vm.pageSize;
  const usedBytes = Math.min(totalBytes, Math.max(0, rawUsedBytes));
  const freeBytes = Math.max(0, totalBytes - usedBytes);

  const totalGb = Number((totalBytes / 1073741824).toFixed(2));
  const usedGb = Number((usedBytes / 1073741824).toFixed(2));
  const freeGb = Number((freeBytes / 1073741824).toFixed(2));
  const usedPct = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0;
  const swapUsedMb = parseSwapUsage(swapOut);
  const pressure = (usedPct >= 88 || swapUsedMb >= 4096)
    ? 'critical'
    : (usedPct >= 75 || swapUsedMb >= 1024)
      ? 'warn'
      : 'normal';

  const activeRenderProcs = psOut
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(line => /(?:^|\/)(?:ffmpeg|python[0-9.]*)$/i.test(line))
    .length;

  return {
    ok: true,
    totalGb,
    usedGb,
    freeGb,
    usedPct,
    pressure,
    swapUsedMb,
    activeRenderProcs,
    cpuCores: cpus().length,
    ts: new Date().toISOString()
  };
}

async function handleStream(req, res, filePath, origin, { isThumb = false } = {}) {
  const st = await stat(filePath);
  if (!st.isFile()) {
    sendJson(res, 404, { ok: false, error: 'NOT_A_FILE' }, origin);
    return;
  }
  const total = st.size;
  const ext = extname(filePath).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';
  const baseHeaders = {
    ...buildCorsHeaders(origin),
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': isThumb ? 'public, max-age=86400, immutable' : 'public, max-age=3600'
  };

  if (total === 0) {
    res.writeHead(200, { ...baseHeaders, 'Content-Length': 0 });
    res.end();
    return;
  }

  const range = parseRangeHeader(req.headers.range, total);
  if (range?.invalid) {
    res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${total}` });
    res.end();
    return;
  }

  if (range) {
    const { start, end } = range;
    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': end - start + 1
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = createReadStream(filePath, { start, end, highWaterMark: 256 * 1024 });
    stream.on('error', () => {
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'READ_ERROR' }, origin);
      else res.destroy();
    });
    stream.pipe(res);
    return;
  }

  res.writeHead(200, { ...baseHeaders, 'Content-Length': total });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = createReadStream(filePath, { highWaterMark: 256 * 1024 });
  stream.on('error', () => {
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'READ_ERROR' }, origin);
    else res.destroy();
  });
  stream.pipe(res);
}

export function createLocalMediaServer(roots = ALLOWED_MEDIA_ROOTS) {
  return http.createServer(async (req, res) => {
    const origin = req.headers.origin || '';
    if (origin && !resolveCorsOrigin(origin)) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN_ORIGIN' }, origin);
      return;
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        ...buildCorsHeaders(origin),
        'Access-Control-Max-Age': '86400'
      });
      res.end();
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, origin);
      return;
    }

    try {
      const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);

      if (url.pathname === '/health') {
        sendJson(res, 200, { ok: true, mode: 'local-nvme', runner: getRunnerSnapshot() }, origin);
        return;
      }

      if (url.pathname === '/runner') {
        sendJson(res, 200, { ok: true, ...getRunnerSnapshot() }, origin);
        return;
      }

      if (url.pathname === '/system') {
        const metrics = await collectSystemMetrics();
        sendJson(res, 200, metrics, origin);
        return;
      }

      if (url.pathname === '/tts-preview') {
        const voiceId = (url.searchParams.get('voice_id') || '').trim();
        const lang = (url.searchParams.get('lang') || '中文').trim();
        if (!voiceId || !/^[A-Za-z0-9_() .-]{2,90}$/.test(voiceId)) {
          sendJson(res, 400, { ok: false, error: 'INVALID_VOICE_ID' }, origin);
          return;
        }
        const cacheDir = resolve(homedir(), 'Desktop/视频生成/音色试听缓存');
        await mkdir(cacheDir, { recursive: true });
        const safeName = voiceId.replace(/[^A-Za-z0-9_-]/g, '_');
        const cacheFile = resolve(cacheDir, `${safeName}.mp3`);
        let audioBuf = null;
        try {
          audioBuf = await readFile(cacheFile);
        } catch {
          const envText = await readFile(resolve(homedir(), '.gemini/config/.env'), 'utf8').catch(() => '');
          const m = /^MINIMAX_API_KEY\s*=\s*(.+)$/m.exec(envText);
          const apiKey = m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
          if (!apiKey) {
            sendJson(res, 503, { ok: false, error: 'MINIMAX_API_KEY_MISSING' }, origin);
            return;
          }
          const sampleText = lang === '粤语'
            ? '大家好，呢段系粤语配音试听，用自动化工作台轻松搞掂海外达人。'
            : lang === '英文'
              ? 'Hello everyone, this is a voice preview for Hi Creator automated video production.'
              : '大家好，这是沉稳自然的配音试听。用 Hi Creator 自动化产线，一个人就能跑通高效内容工厂。';
          const mmRes = await fetch('https://api.minimaxi.com/v1/t2a_v2', {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: 'speech-2.8-turbo',
              text: sampleText,
              stream: false,
              voice_setting: { voice_id: voiceId, speed: 1.0, vol: 1.0, pitch: 0 },
              audio_setting: { sample_rate: 32000, bitrate: 128000, format: 'mp3', channel: 1 }
            })
          });
          const mmJson = await mmRes.json();
          const hex = mmJson?.data?.audio || '';
          if (!hex) {
            sendJson(res, 502, { ok: false, error: 'TTS_FAILED' }, origin);
            return;
          }
          audioBuf = Buffer.from(hex, 'hex');
          await writeFile(cacheFile, audioBuf);
        }
        res.writeHead(200, {
          'access-control-allow-origin': origin || '*',
          'vary': 'Origin',
          'content-type': 'audio/mpeg',
          'content-length': String(audioBuf.length),
          'cache-control': 'public, max-age=86400'
        });
        res.end(audioBuf);
        return;
      }

      if (url.pathname === '/stream') {
        const target = url.searchParams.get('path') || '';
        const safePath = await validateSafeMediaPath(target, roots);
        await handleStream(req, res, safePath, origin);
        return;
      }

      if (url.pathname === '/thumb') {
        const target = url.searchParams.get('path') || '';
        const safePath = await validateSafeMediaPath(target, roots);
        let thumbPath = await resolveThumbPath(safePath, roots);
        if (!thumbPath && VIDEO_EXT_RE.test(safePath)) {
          thumbPath = await extractCachedVideoThumb(safePath);
        }
        if (!thumbPath) {
          sendJson(res, 404, { ok: false, error: 'THUMB_NOT_FOUND' }, origin);
          return;
        }
        await handleStream(req, res, thumbPath, origin, { isThumb: true });
        return;
      }

      sendJson(res, 404, { ok: false, error: 'NOT_FOUND' }, origin);
    } catch (err) {
      const msg = err?.message || 'BAD_REQUEST';
      const status = msg === 'PATH_OUTSIDE_WHITELIST' || msg === 'UNSUPPORTED_EXTENSION' ? 403
        : err?.code === 'ENOENT' ? 404
        : 400;
      sendJson(res, status, { ok: false, error: msg }, origin);
    }
  });
}

const RUNNER_CLOUD_BASE = (process.env.SOLO_PREVIEW_BASE || 'https://work.suishouji.wang').replace(/\/$/, '');
const RUNNER_WORKSPACE_ID = process.env.SOLO_WORKSPACE_ID || 'a0000000-0000-4000-8000-000000000001';
const RUNNER_ID = (process.env.SOLO_RUNNER_ID || hostname() || 'local-mac').replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 60);
const RUNNER_MAX_CONCURRENCY = Math.max(1, Math.min(6, Number(process.env.SOLO_RUNNER_CONCURRENCY || 3) || 3));
const RUNNER_INBOX_DIR = resolve(HOME, 'Desktop/视频/runner-inbox');
const runnerState = {
  runnerId: RUNNER_ID,
  hostname: hostname(),
  cloudBase: RUNNER_CLOUD_BASE,
  maxConcurrency: RUNNER_MAX_CONCURRENCY,
  activeIds: [],
  capabilities: ['ffmpeg', 'google-flow-ultra', 'gdrive-upload', 'local-nvme'],
  lastHeartbeatAt: '',
  lastLog: '本机执行器已就绪，等待云端派单',
  lastError: ''
};

const locallyClaimedSteps = new Map();

export function getRunnerSnapshot() {
  return { ...runnerState, activeIds: [...runnerState.activeIds] };
}

async function runnerPost(path, body) {
  const res = await fetch(`${RUNNER_CLOUD_BASE}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-workspace-id': RUNNER_WORKSPACE_ID,
      origin: RUNNER_CLOUD_BASE
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
  return res.json();
}

export async function runRunnerTick() {
  try {
    await runnerPost('/api/runner/heartbeat', {
      runnerId: runnerState.runnerId,
      hostname: runnerState.hostname,
      platform: process.platform,
      status: 'online',
      maxConcurrency: runnerState.maxConcurrency,
      activeIds: runnerState.activeIds,
      capabilities: runnerState.capabilities,
      lastLog: runnerState.lastLog
    });
    runnerState.lastHeartbeatAt = new Date().toISOString();
    runnerState.lastError = '';

    const slots = Math.max(0, runnerState.maxConcurrency - runnerState.activeIds.length);
    if (slots > 0 && process.env.SOLO_RUNNER_AUTO_CLAIM !== '0') {
      const claimRes = await runnerPost('/api/runner/claim', {
        runnerId: runnerState.runnerId,
        hostname: runnerState.hostname,
        maxSlots: slots,
        leaseSec: 240
      });
      const claimed = Array.isArray(claimRes?.claimed) ? claimRes.claimed : [];
      if (claimed.length) {
        await mkdir(RUNNER_INBOX_DIR, { recursive: true });
      }
      for (const proj of claimed) {
        const manifestPath = resolve(RUNNER_INBOX_DIR, `${proj.id}.json`);
        if (locallyClaimedSteps.get(proj.id) === proj.currentStep && existsSync(manifestPath)) {
          continue;
        }
        await writeFile(manifestPath, JSON.stringify({
          claimedAt: new Date().toISOString(),
          runnerId: runnerState.runnerId,
          project: proj
        }, null, 2), 'utf8');
        locallyClaimedSteps.set(proj.id, proj.currentStep);
        runnerState.lastLog = `已认领落盘 ${proj.title.slice(0, 24)} → ${manifestPath}（等手动推进或分身接管）`;
        // 服务端 /api/runner/claim 已一次写入 claimedBy/runnerState/lastLog，避免每轮再额外 /report 写一次 KV
        if (proj.runnerState !== 'claimed') {
          await runnerPost('/api/runner/report', {
            id: proj.id,
            claimedBy: runnerState.runnerId,
            runnerState: 'claimed',
            lastLog: `[${runnerState.hostname}] 已落盘任务单至 runner-inbox/${proj.id}.json，当前仅落盘等待「推进」或对话分身执行 ${proj.currentStep}`
          }).catch(() => {});
        }
      }
      // 落盘后不长期占满本地并发槽，避免后续任务被静默阻塞
      runnerState.activeIds = [];
    }
  } catch (err) {
    runnerState.lastError = String(err?.message || err);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createLocalMediaServer();
  server.listen(PORT, HOST, () => {
    console.log(`Suishouji Local Media Accelerator + Runner listening on http://${HOST}:${PORT} (runner=${RUNNER_ID})`);
    if (process.env.SOLO_RUNNER_DISABLE !== '1') {
      void runRunnerTick();
      setInterval(() => void runRunnerTick(), 25_000).unref();
    }
  });
}
