import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  VIDEO_PLAYBACK_ACCEL_PATCH_MARKER,
  EDGE_VIDEO_206_PATCH_MARKER,
  STUDIO_UI_PLAYBACK_PATCH_MARKER,
  parseByteRangeHeader,
  parseContentRangeHeader,
  buildDownloadDisposition,
  planAlignedBlockRange,
  isAllowedEdgeVideoUrl,
  createEdgeVideoProxyHandler,
  createEdgeCachedGdriveStreamHandler,
  patchStudioUnifiedPlaybackHtml,
  patchLiveWorkerVideoPlayback
} from '../src/domain/video-playback-accel-patch.mjs';
import {
  inspectMp4MoovBuffer,
  buildFaststartRemuxArgs,
  ensureFaststartMp4,
  shouldGeneratePreviewStream,
  buildPreviewTranscodeArgs
} from '../src/domain/video-faststart-preview.mjs';
import { buildStudioV2Payload } from '../scripts/upload-studio-v2.mjs';

function makeMockCache() {
  const store = new Map();
  return {
    store,
    async match(req) {
      const key = typeof req === 'string' ? req : req.url;
      const hit = store.get(key);
      if (!hit) return undefined;
      return new Response(hit.buf.slice(0), { status: hit.status, headers: new Headers(hit.headers) });
    },
    async put(req, res) {
      const key = typeof req === 'string' ? req : req.url;
      const buf = new Uint8Array(await res.arrayBuffer());
      store.set(key, { status: res.status, headers: new Headers(res.headers), buf });
    }
  };
}

function makeMockCtx() {
  const tasks = [];
  return {
    tasks,
    waitUntil(p) { tasks.push(Promise.resolve(p)); },
    async flush() {
      while (tasks.length) {
        const batch = tasks.splice(0, tasks.length);
        await Promise.all(batch);
      }
    }
  };
}

function makeSyntheticMp4Bytes(size) {
  const buf = new Uint8Array(size);
  for (let i = 0; i < size; i++) buf[i] = (i * 31 + 7) & 0xff;
  return buf;
}

test('byte range parsing, Content-Range parsing, block alignment, and RFC 5987 download disposition', () => {
  assert.deepEqual(parseByteRangeHeader('bytes=0-'), { start: 0, end: null, open: true, suffix: false });
  assert.deepEqual(parseByteRangeHeader('bytes=0-65535'), { start: 0, end: 65535, open: false, suffix: false });
  assert.deepEqual(parseByteRangeHeader('bytes=100-50'), { invalid: true });
  assert.deepEqual(parseContentRangeHeader('bytes 0-4194303/132315977'), { start: 0, end: 4194303, total: 132315977 });

  const plan = planAlignedBlockRange({ start: 0, end: null, open: true }, 10_000_000, 4 * 1024 * 1024);
  assert.equal(plan.blockIdx, 0);
  assert.equal(plan.start, 0);
  assert.equal(plan.end, 4 * 1024 * 1024 - 1);
  assert.equal(plan.isFullBlock, true);

  const oob = planAlignedBlockRange({ start: 10_000_000, end: null, open: true }, 10_000_000, 4 * 1024 * 1024);
  assert.equal(oob.unsatisfiable, true);

  const disp = buildDownloadDisposition('今天猫咪做辣子鸡', 'drive123');
  assert.match(disp, /^attachment; filename=".*\.mp4"; filename\*=UTF-8''/);
  assert.ok(disp.includes(encodeURIComponent('今天猫咪做辣子鸡.mp4')));
});

test('edge-cached gdrive-stream serves 206 aligned blocks, prefetches next blocks via waitUntil, hits cache, handles 416 & lossless download', async () => {
  const BLOCK = 1024; // 1 KiB block size for fast deterministic testing
  const TOTAL = 3500; // 4 blocks: 0..1023, 1024..2047, 2048..3071, 3072..3499
  const data = makeSyntheticMp4Bytes(TOTAL);
  const upstreamCalls = [];

  const handler = createEdgeCachedGdriveStreamHandler({
    blockSize: BLOCK,
    async fetchUpstream(driveId, method, rangeVal) {
      upstreamCalls.push({ driveId, method, rangeVal });
      if (!rangeVal) {
        return new Response(data.slice(0), {
          status: 200,
          headers: { 'content-type': 'video/mp4', 'content-length': String(TOTAL) }
        });
      }
      const m = /^bytes=(\d+)-(\d*)$/.exec(rangeVal);
      const start = Number(m[1]);
      const end = m[2] ? Math.min(TOTAL - 1, Number(m[2])) : TOTAL - 1;
      if (start >= TOTAL) {
        return new Response(null, { status: 416, headers: { 'content-range': `bytes */${TOTAL}` } });
      }
      const slice = data.slice(start, end + 1);
      return new Response(slice, {
        status: 206,
        headers: {
          'content-type': 'video/mp4',
          'content-length': String(slice.length),
          'content-range': `bytes ${start}-${end}/${TOTAL}`
        }
      });
    }
  });

  const edgeCache = makeMockCache();
  const ctx = makeMockCtx();
  const env = { EDGE_CACHE: edgeCache };
  const driveId = '1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt';
  const baseUrl = `https://suishouji.wang/api/media/gdrive-stream/${driveId}`;

  // 1. Cold open-range request bytes=0- -> MISS-CACHED + background prefetch of blocks 1 & 2
  const r1 = await handler(new Request(baseUrl, { headers: { Range: 'bytes=0-' } }), driveId, env, ctx);
  assert.equal(r1.status, 206);
  assert.equal(r1.headers.get('content-range'), `bytes 0-${BLOCK - 1}/${TOTAL}`);
  assert.equal(r1.headers.get('content-length'), String(BLOCK));
  assert.equal(r1.headers.get('accept-ranges'), 'bytes');
  assert.equal(r1.headers.get('x-ssj-edge-cache'), 'MISS-CACHED');
  assert.ok(r1.headers.get('etag'));
  const b1 = new Uint8Array(await r1.arrayBuffer());
  assert.deepEqual(b1, data.slice(0, BLOCK));
  await ctx.flush();

  const callsAfterCold = upstreamCalls.length;
  // Block 0 (served), Block 1 & Block 2 (prefetched)
  assert.equal(callsAfterCold, 3);

  // 2. Sequential request for Block 1 (bytes=1024-) -> EDGE CACHE HIT with ZERO upstream call for Block 1!
  const r2 = await handler(new Request(baseUrl, { headers: { Range: 'bytes=1024-' } }), driveId, env, ctx);
  assert.equal(r2.status, 206);
  assert.equal(r2.headers.get('x-ssj-edge-cache'), 'HIT');
  assert.equal(r2.headers.get('content-range'), `bytes ${BLOCK}-${BLOCK * 2 - 1}/${TOTAL}`);
  assert.deepEqual(new Uint8Array(await r2.arrayBuffer()), data.slice(BLOCK, BLOCK * 2));
  await ctx.flush();

  // 3. Sub-range slice inside cached Block 0 -> EDGE CACHE HIT with exact byte slice
  const callsBeforeSlice = upstreamCalls.length;
  const r3 = await handler(new Request(baseUrl, { headers: { Range: 'bytes=100-199' } }), driveId, env, ctx);
  assert.equal(r3.status, 206);
  assert.equal(r3.headers.get('x-ssj-edge-cache'), 'HIT');
  assert.equal(r3.headers.get('content-range'), `bytes 100-199/${TOTAL}`);
  assert.deepEqual(new Uint8Array(await r3.arrayBuffer()), data.slice(100, 200));
  await ctx.flush();
  assert.equal(upstreamCalls.length, callsBeforeSlice);

  // 4. HEAD request hits cached metadata with 0 upstream calls
  const rHead = await handler(new Request(baseUrl, { method: 'HEAD' }), driveId, env, ctx);
  assert.equal(rHead.status, 200);
  assert.equal(rHead.headers.get('x-ssj-edge-cache'), 'HIT-META');
  assert.equal(rHead.headers.get('content-length'), String(TOTAL));
  assert.equal(upstreamCalls.length, callsBeforeSlice);

  // 5. Out-of-bounds range returns 416
  const r416 = await handler(new Request(baseUrl, { headers: { Range: `bytes=${TOTAL + 50}-` } }), driveId, env, ctx);
  assert.equal(r416.status, 416);
  assert.equal(r416.headers.get('content-range'), `bytes */${TOTAL}`);

  // 6. Lossless download bypasses chunk cap and sets attachment header
  const rDl = await handler(new Request(`${baseUrl}?download=1&filename=%E8%BE%A3%E5%AD%90%E9%B8%A1.mp4`), driveId, env, ctx);
  assert.equal(rDl.status, 200);
  assert.equal(rDl.headers.get('x-ssj-edge-cache'), 'BYPASS-DOWNLOAD');
  assert.match(rDl.headers.get('content-disposition') || '', /^attachment;/);
  assert.deepEqual(new Uint8Array(await rDl.arrayBuffer()), data);
});

test('patchStudioUnifiedPlaybackHtml enforces pure cover wall, preload=metadata, loading HUD, dual-track & lossless download idempotently', () => {
  const sampleHtml = `
    .lb-single-stage video {
      max-width: 100%; max-height: 100%; width: auto; height: 100%;
      object-fit: contain; border-radius: 12px; background: #000000; display: block;
    }
      const resolveProjectVideoSrc = (proj) => {
        if (!proj) return '';
        const clip0 = Array.isArray(proj.mergedClips) && proj.mergedClips.length ? proj.mergedClips[0] : null;
        return resolveMediaSrc(
          proj.finalDriveId || proj.cloudSync?.finalDriveId || clip0?.driveId,
          proj.finalVideoUrl || proj.finalSrc || proj.cloudSync?.finalStreamUrl || clip0?.streamUrl,
          'stream'
        );
      };
        function schedule(cardEl) {
          if (!cardEl || state.lightboxOpen || state.tab !== 'review') return;
          const videoSrc = cardEl.dataset.videoSrc || '';
          if (!videoSrc) return;
          if (activeCard === cardEl && (activeVideo || timer)) return;
          teardown();
          activeCard = cardEl;
          timer = setTimeout(() => {
            timer = null;
            if (!activeCard || !document.body.contains(activeCard) || state.lightboxOpen || state.tab !== 'review') {
              teardown();
              return;
            }
            const mediaBox = activeCard.querySelector('.xhs-media');
            if (!mediaBox) return;
            const prog = document.createElement('div');
            prog.className = 'xhs-hover-progress';
            mediaBox.appendChild(prog);
            activeProgress = prog;

            const vid = document.createElement('video');
            vid.className = 'xhs-hover-video';
            vid.muted = true;
            vid.defaultMuted = true;
            vid.playsInline = true;
            vid.loop = true;
            vid.preload = 'auto';
            vid.autoplay = true;
            const reveal = () => {
              if (activeVideo !== vid) return;
              vid.classList.add('is-ready');
              if (activeProgress) {
                activeProgress.remove();
                activeProgress = null;
              }
            };
            vid.addEventListener('loadeddata', reveal, { once: true });
            vid.addEventListener('canplay', reveal, { once: true });
            vid.addEventListener('error', () => {
              if (activeVideo === vid) teardown();
            }, { once: true });
            vid.src = videoSrc;
            mediaBox.appendChild(vid);
            activeVideo = vid;
            vid.play().catch(() => {});
          }, 180);
        }
        const activeFinalSrc = activeClip ? (resolveMediaSrc(activeClip.driveId, activeClip.streamUrl, 'stream') || finalSrc) : finalSrc;
        if (mode === 'single') {
          stageMediaHtml = \`<div class="lb-single-stage">
            \${activeFinalSrc
              ? \`<video id="vid-final" controls playsinline preload="auto" src="\${esc(activeFinalSrc)}"></video>\`
              : \`<div class="video-empty"><span>成片尚未同步云端</span></div>\`}
          </div>\`;
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span class="badge badge-green" id="vid-single-aspect" \${mode === 'single' ? '' : 'hidden'}>\${aspect === '16:9' ? '16:9 横屏·完整适配' : '9:16 竖屏'}</span>
                \${driveOriginUrl ? \`<a class="lb-dark-btn" id="lb-gdrive-origin-link" href="\${esc(driveOriginUrl)}" target="_blank" rel="noopener">☁️ 打开 Google Drive 原画</a>\` : ''}
        applyPlaybackPrefsToLightbox();
        if (ev.target.closest('#lb-loop-btn')) {
  `;

  const patched = patchStudioUnifiedPlaybackHtml(sampleHtml);
  assert.ok(patched.includes(STUDIO_UI_PLAYBACK_PATCH_MARKER));
  assert.ok(!patched.includes('preload="auto"'));
  assert.ok(patched.includes('preload="metadata"'));
  assert.ok(!patched.includes("document.createElement('video')"));
  assert.ok(patched.includes('id="lb-video-loader"'));
  assert.ok(patched.includes('id="lb-buffer-pill"'));
  assert.ok(patched.includes('id="lb-original-download-link"'));
  assert.ok(patched.includes('id="lb-quality-toggle-btn"'));
  assert.equal(patchStudioUnifiedPlaybackHtml(patched), patched);
  assert.throws(() => patchStudioUnifiedPlaybackHtml('<html>broken</html>'), /missing anchor/);
});

test('patchLiveWorkerVideoPlayback upgrades handleGdriveStream, adds /api/media/edge-video 206 proxy, passes ctx, and is idempotent', () => {
  const mockWorker = [
    "if(url.pathname.startsWith('/api/media/gdrive-stream/')) return handleGdriveStream(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-stream/'.length)), env);",
    "async function handleGdriveStream(request, driveId, env = null) { return new Response('old'); }",
    "async function handleGdriveThumb(request, driveId) { return new Response('thumb'); }"
  ].join('\n');
  const patched = patchLiveWorkerVideoPlayback(mockWorker);
  assert.ok(patched.includes(VIDEO_PLAYBACK_ACCEL_PATCH_MARKER));
  assert.ok(patched.includes(EDGE_VIDEO_206_PATCH_MARKER));
  assert.ok(patched.includes("if(url.pathname === '/api/media/edge-video') return handleEdgeVideoProxy(request, env, ctx);"));
  assert.ok(patched.includes("handleGdriveStream(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-stream/'.length)), env, ctx)"));
  assert.equal(patchLiveWorkerVideoPlayback(patched), patched);
});

test('edge-video proxy enforces host allowlist and converts 200-only pages.dev MP4 into true HTTP 206 + Cache API HIT', async () => {
  assert.equal(isAllowedEdgeVideoUrl('https://solostack-workbench.pages.dev/s01e01-halloween-16x9.mp4'), true);
  assert.equal(isAllowedEdgeVideoUrl('https://evil.example.com/test.mp4'), false);
  assert.equal(isAllowedEdgeVideoUrl('http://solostack-workbench.pages.dev/test.mp4'), false);
  assert.equal(isAllowedEdgeVideoUrl('https://solostack-workbench.pages.dev/secret.json'), false);

  const TOTAL = 12000;
  const payload = makeSyntheticMp4Bytes(TOTAL);
  let upstreamCount = 0;
  const handler = createEdgeVideoProxyHandler({
    blockSize: 4096,
    async fetchImpl() {
      upstreamCount++;
      // Simulate solostack-workbench.pages.dev ignoring Range and returning full 200 OK
      return new Response(payload.slice(0), {
        status: 200,
        headers: { 'content-type': 'video/mp4', 'content-length': String(TOTAL) }
      });
    }
  });

  const edgeCache = makeMockCache();
  const ctx = makeMockCtx();
  const env = { EDGE_CACHE: edgeCache };
  const target = 'https://solostack-workbench.pages.dev/s01e01-halloween-16x9.mp4';
  const proxyUrl = `https://suishouji.wang/api/media/edge-video?url=${encodeURIComponent(target)}`;

  // 0. Disallowed host -> 403
  const rBad = await handler(new Request('https://suishouji.wang/api/media/edge-video?url=https://evil.com/a.mp4'), env, ctx);
  assert.equal(rBad.status, 403);

  // 1. Cold Range bytes=0-1023 -> returns TRUE HTTP 206 (1024 bytes, NOT full 12000) and caches in edgeCache
  const r1 = await handler(new Request(proxyUrl, { headers: { Range: 'bytes=0-1023' } }), env, ctx);
  assert.equal(r1.status, 206);
  assert.equal(r1.headers.get('content-range'), `bytes 0-1023/${TOTAL}`);
  assert.equal(r1.headers.get('content-length'), '1024');
  assert.equal(r1.headers.get('accept-ranges'), 'bytes');
  assert.equal(r1.headers.get('x-ssj-edge-cache'), 'MISS-CACHED');
  assert.deepEqual(new Uint8Array(await r1.arrayBuffer()), payload.slice(0, 1024));
  await ctx.flush();
  assert.equal(upstreamCount, 1);

  // 2. Warm seek Range bytes=6000- -> EDGE CACHE HIT (0 extra upstream calls!) and capped at 4096 bytes
  const r2 = await handler(new Request(proxyUrl, { headers: { Range: 'bytes=6000-' } }), env, ctx);
  assert.equal(r2.status, 206);
  assert.equal(r2.headers.get('x-ssj-edge-cache'), 'HIT');
  assert.equal(r2.headers.get('content-range'), `bytes 6000-10095/${TOTAL}`);
  assert.deepEqual(new Uint8Array(await r2.arrayBuffer()), payload.slice(6000, 10096));
  assert.equal(upstreamCount, 1);

  // 3. HEAD returns HIT-META with total Content-Length
  const rHead = await handler(new Request(proxyUrl, { method: 'HEAD' }), env, ctx);
  assert.equal(rHead.status, 200);
  assert.equal(rHead.headers.get('x-ssj-edge-cache'), 'HIT-META');
  assert.equal(rHead.headers.get('content-length'), String(TOTAL));
  assert.equal(upstreamCount, 1);

  // 4. Out-of-bounds range returns 416
  const r416 = await handler(new Request(proxyUrl, { headers: { Range: 'bytes=99999-' } }), env, ctx);
  assert.equal(r416.status, 416);

  // 5. ?download=1 streams full file with attachment disposition from edge cache
  const rDl = await handler(new Request(`${proxyUrl}&download=1&filename=halloween.mp4`), env, ctx);
  assert.equal(rDl.status, 200);
  assert.equal(rDl.headers.get('x-ssj-edge-cache'), 'HIT-DOWNLOAD');
  assert.match(rDl.headers.get('content-disposition') || '', /^attachment;/);
  assert.deepEqual(new Uint8Array(await rDl.arrayBuffer()), payload);
  assert.equal(upstreamCount, 1);
});

test('MP4 faststart inspection, automatic remux, preview transcode args, and upload-studio-v2 dual-track payload', async () => {
  // Build synthetic MP4 buffers: faststart (ftyp -> moov -> mdat) vs non-faststart (ftyp -> mdat -> moov)
  const makeBox = (type, payloadLen) => {
    const b = Buffer.alloc(8 + payloadLen);
    b.writeUInt32BE(8 + payloadLen, 0);
    b.write(type, 4, 4, 'ascii');
    return b;
  };
  const fastBuf = Buffer.concat([makeBox('ftyp', 16), makeBox('moov', 32), makeBox('mdat', 64)]);
  const slowBuf = Buffer.concat([makeBox('ftyp', 16), makeBox('mdat', 64), makeBox('moov', 32)]);

  assert.equal(inspectMp4MoovBuffer(fastBuf).hasMoovBeforeMdat, true);
  assert.equal(inspectMp4MoovBuffer(slowBuf).hasMoovBeforeMdat, false);

  const dir = mkdtempSync(join(tmpdir(), 'ssj-faststart-'));
  try {
    const slowFile = join(dir, 'slow.mp4');
    const fastFile = join(dir, 'fast.mp4');
    writeFileSync(slowFile, slowBuf);
    writeFileSync(fastFile, fastBuf);

    const rFast = await ensureFaststartMp4(fastFile, { execImpl: async () => { throw new Error('should not run ffmpeg'); } });
    assert.equal(rFast.remuxed, false);
    assert.equal(rFast.alreadyFaststart, true);

    const ran = [];
    const rSlow = await ensureFaststartMp4(slowFile, {
      outDir: dir,
      execImpl: async (bin, args) => { ran.push({ bin, args }); }
    });
    assert.equal(rSlow.remuxed, true);
    assert.equal(ran.length, 1);
    assert.ok(ran[0].args.includes('+faststart'));
    assert.deepEqual(buildFaststartRemuxArgs('a.mp4', 'b.mp4').slice(-3), ['-movflags', '+faststart', 'b.mp4']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  assert.equal(shouldGeneratePreviewStream({ fileSizeBytes: 132_315_977, durationSec: 64.6 }), true);
  assert.equal(shouldGeneratePreviewStream({ fileSizeBytes: 12_000_000, durationSec: 60 }), false);

  const portraitArgs = buildPreviewTranscodeArgs('in.mp4', 'out.mp4', { width: 1080, height: 1920 });
  assert.ok(portraitArgs.includes("scale='min(720,iw)':-2:flags=lanczos"));
  assert.ok(portraitArgs.includes('+faststart'));

  const landscapeArgs = buildPreviewTranscodeArgs('in.mp4', 'out.mp4', { width: 1920, height: 1080 });
  assert.ok(landscapeArgs.includes("scale='min(1280,iw)':-2:flags=lanczos"));

  const payload = buildStudioV2Payload({
    title: '测试双轨成片',
    videoDriveId: 'ORIG_DRIVE_ID_123456',
    previewDriveId: 'PREV_DRIVE_ID_654321',
    coverDriveId: 'COV_DRIVE_ID_123456'
  });
  assert.equal(payload.previewDriveId, 'PREV_DRIVE_ID_654321');
  assert.equal(payload.previewVideoUrl, '/api/media/gdrive-stream/PREV_DRIVE_ID_654321');
  assert.equal(payload.clips[0].driveId, 'ORIG_DRIVE_ID_123456');
});
