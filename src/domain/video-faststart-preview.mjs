/**
 * MP4 Faststart & Lightweight Preview Stream Helpers (v209 / #59).
 *
 * Ensures uploaded MP4s place the `moov` atom before `mdat` (-movflags +faststart)
 * for instant online playback, and generates lightweight (~1.8–2.4 Mbps H.264)
 * preview streams for high-bitrate originals while preserving lossless original files.
 */
import { open, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';

const execFileAsync = promisify(execFile);

export const DEFAULT_PREVIEW_BITRATE_THRESHOLD_MBPS = 4.0;
export const DEFAULT_PREVIEW_MAXRATE_KBPS = 2400;
export const DEFAULT_PREVIEW_BUFSIZE_KBPS = 4800;

/**
 * Inspect top-level MP4 boxes from a Buffer to determine whether `moov` precedes `mdat`.
 */
export function inspectMp4MoovBuffer(buf) {
  if (!buf || buf.length < 16) {
    return { isMp4: false, hasMoovBeforeMdat: false, boxes: [] };
  }
  const boxes = [];
  let offset = 0;
  let moovIdx = -1;
  let mdatIdx = -1;
  let isMp4 = false;
  while (offset + 8 <= buf.length) {
    let size = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    let headerSize = 8;
    if (size === 1 && offset + 16 <= buf.length) {
      size = Number(buf.readBigUInt64BE(offset + 8));
      headerSize = 16;
    } else if (size === 0) {
      size = buf.length - offset;
    }
    if (!/^[a-zA-Z0-9 _-]{4}$/.test(type) || size < headerSize) break;
    if (type === 'ftyp') isMp4 = true;
    if (type === 'moov' && moovIdx === -1) moovIdx = boxes.length;
    if (type === 'mdat' && mdatIdx === -1) mdatIdx = boxes.length;
    boxes.push({ type, offset, size });
    if (offset + size > buf.length) break;
    offset += size;
  }
  return {
    isMp4,
    hasMoovBeforeMdat: moovIdx !== -1 && (mdatIdx === -1 || moovIdx < mdatIdx),
    boxes
  };
}

/**
 * Inspect a local MP4 file's leading bytes to see if `moov` is already at head.
 */
export async function inspectMp4MoovFile(filePath, probeBytes = 262144) {
  const fh = await open(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(probeBytes);
    const { bytesRead } = await fh.read(buf, 0, probeBytes, 0);
    return inspectMp4MoovBuffer(buf.subarray(0, bytesRead));
  } finally {
    await fh.close();
  }
}

/**
 * Build ffmpeg arguments for lossless -movflags +faststart remux.
 */
export function buildFaststartRemuxArgs(inputPath, outputPath) {
  return [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-i', inputPath,
    '-c', 'copy',
    '-movflags', '+faststart',
    outputPath
  ];
}

/**
 * Ensure an MP4 file has faststart (`moov` before `mdat`).
 * Returns { videoPath, remuxed, alreadyFaststart, tempFile }.
 */
export async function ensureFaststartMp4(videoPath, {
  skipFaststart = false,
  ffmpegBin = 'ffmpeg',
  execImpl = execFileAsync,
  outDir = tmpdir()
} = {}) {
  if (!videoPath || skipFaststart) {
    return { videoPath, remuxed: false, alreadyFaststart: false, tempFile: '' };
  }
  const ext = extname(videoPath).toLowerCase();
  if (ext && ext !== '.mp4' && ext !== '.m4v' && ext !== '.mov') {
    return { videoPath, remuxed: false, alreadyFaststart: false, tempFile: '' };
  }
  const inspection = await inspectMp4MoovFile(videoPath).catch(() => ({ isMp4: false, hasMoovBeforeMdat: false }));
  if (!inspection.isMp4 || inspection.hasMoovBeforeMdat) {
    return { videoPath, remuxed: false, alreadyFaststart: Boolean(inspection.hasMoovBeforeMdat), tempFile: '' };
  }
  const stem = basename(videoPath, ext || '.mp4').replace(/[^\w.-]+/g, '_');
  const outPath = join(outDir, `${stem}-faststart-${Date.now()}.mp4`);
  await execImpl(ffmpegBin, buildFaststartRemuxArgs(videoPath, outPath), { timeout: 120000 });
  return { videoPath: outPath, remuxed: true, alreadyFaststart: false, tempFile: outPath };
}

/**
 * Estimate bitrate in Mbps and decide whether a lightweight preview stream is warranted.
 */
export function shouldGeneratePreviewStream({
  fileSizeBytes = 0,
  durationSec = 0,
  thresholdMbps = DEFAULT_PREVIEW_BITRATE_THRESHOLD_MBPS
} = {}) {
  if (!fileSizeBytes || !durationSec || durationSec <= 0) return false;
  const mbps = (fileSizeBytes * 8) / durationSec / 1e6;
  return mbps >= thresholdMbps;
}

/**
 * Build ffmpeg arguments for a lightweight 720p/1080p ~1.8-2.4 Mbps H.264 +faststart preview MP4.
 */
export function buildPreviewTranscodeArgs(inputPath, outputPath, {
  width = 0,
  height = 0,
  crf = 24,
  maxRateKbps = DEFAULT_PREVIEW_MAXRATE_KBPS,
  bufSizeKbps = DEFAULT_PREVIEW_BUFSIZE_KBPS,
  fps = 30
} = {}) {
  // Portrait (9:16) -> cap width at 720 (720x1280); Landscape (16:9) -> cap height at 720 (1280x720)
  const isLandscape = width > 0 && height > 0 && width > height;
  const scaleExpr = isLandscape
    ? "scale='min(1280,iw)':-2:flags=lanczos"
    : "scale='min(720,iw)':-2:flags=lanczos";
  return [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-i', inputPath,
    '-vf', scaleExpr,
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-profile:v', 'high',
    '-level', '4.0',
    '-pix_fmt', 'yuv420p',
    '-crf', String(crf),
    '-maxrate', `${maxRateKbps}k`,
    '-bufsize', `${bufSizeKbps}k`,
    '-r', String(fps),
    '-g', String(fps * 2),
    '-c:a', 'aac',
    '-b:a', '128k',
    '-ac', '2',
    '-movflags', '+faststart',
    outputPath
  ];
}

/**
 * Transcode a local high-bitrate video to a lightweight faststart preview MP4.
 */
export async function generatePreviewStreamMp4(videoPath, {
  width = 0,
  height = 0,
  durationSec = 0,
  force = false,
  thresholdMbps = DEFAULT_PREVIEW_BITRATE_THRESHOLD_MBPS,
  ffmpegBin = 'ffmpeg',
  execImpl = execFileAsync,
  outDir = tmpdir()
} = {}) {
  if (!videoPath) return { generated: false, previewPath: '', bitrateMbps: 0 };
  const st = await stat(videoPath);
  const bitrateMbps = durationSec > 0 ? +((st.size * 8) / durationSec / 1e6).toFixed(2) : 0;
  if (!force && !shouldGeneratePreviewStream({ fileSizeBytes: st.size, durationSec, thresholdMbps })) {
    return { generated: false, previewPath: '', bitrateMbps };
  }
  const stem = basename(videoPath, extname(videoPath)).replace(/[^\w.-]+/g, '_');
  const outPath = join(outDir, `${stem}-preview720p-${Date.now()}.mp4`);
  await execImpl(ffmpegBin, buildPreviewTranscodeArgs(videoPath, outPath, { width, height }), { timeout: 300000 });
  const outStat = await stat(outPath);
  return {
    generated: true,
    previewPath: outPath,
    bitrateMbps,
    previewSizeBytes: outStat.size,
    previewBitrateMbps: durationSec > 0 ? +((outStat.size * 8) / durationSec / 1e6).toFixed(2) : 0
  };
}
