/**
 * Video Playback Lag Fix & Edge Range Cache Accelerator (v209 / #59).
 *
 * Root causes addressed:
 * 1. Worker /api/media/gdrive-stream lacked Cloudflare Cache API (caches.default)
 *    edge caching, capped open ranges to 2MB (~1s of 16.4Mbps video), had no ETag,
 *    and never prefetched sequential blocks via ctx.waitUntil().
 * 2. Studio V2 frontend spawned <video preload="auto"> on list hover, used
 *    preload="auto" in the lightbox player, lacked loading/buffering HUD, and had
 *    no dual-track lightweight preview stream + lossless original download workflow.
 * 3. Upload pipelines lacked automatic faststart remuxing and dual-track preview
 *    metadata support in Studio V2 (/upload-merge & studioV2SanitizeProject).
 *
 * Zero extra paid services: uses free Cloudflare Cache API (caches.default) +
 * existing Google Drive storage. Strictly anchor-checked and idempotent on top of v208.
 */

export const VIDEO_PLAYBACK_ACCEL_PATCH_MARKER = '/* === VIDEO_PLAYBACK_ACCEL_V209 === */';
export const EDGE_VIDEO_206_PATCH_MARKER = '/* === EDGE_VIDEO_206_V209B === */';
export const THUMB_EDGE_CACHE_PATCH_MARKER = '/* === THUMB_EDGE_CACHE_V211 === */';
export const STUDIO_UI_PLAYBACK_PATCH_MARKER = '/* === STUDIO_UI_PLAYBACK_ACCEL_V209 === */';
export const STUDIO_UI_EDGE_VIDEO_PATCH_MARKER = '/* === STUDIO_UI_EDGE_VIDEO_206_V209B === */';
export const GDRIVE_EDGE_BLOCK_BYTES = 4 * 1024 * 1024; // 4 MiB aligned edge blocks
export const GDRIVE_SMALL_PROBE_BYTES = 256 * 1024; // 256 KiB fast probe threshold
export const EDGE_VIDEO_MAX_CACHE_BYTES = 32 * 1024 * 1024; // 32 MiB safe cap for full-object edge slicing

const GDRIVE_ID_RE = /^[A-Za-z0-9_-]{15,80}$/;

/**
 * Strict allowlist for /api/media/edge-video to prevent SSRF / open proxy abuse.
 */
export function isAllowedEdgeVideoUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    const hostOk = host === 'solostack-workbench.pages.dev'
      || host.endsWith('.solostack-workbench.pages.dev')
      || host === 'suishouji.wang'
      || host === 'work.suishouji.wang';
    if (!hostOk) return false;
    return /\.(?:mp4|mov|webm|m4v)$/i.test(u.pathname);
  } catch {
    return false;
  }
}

/**
 * Create a standalone, unit-testable /api/media/edge-video handler that turns
 * upstream 200-only static MP4 hosts (e.g. solostack-workbench.pages.dev) into
 * true HTTP 206 Partial Content byte-range streams backed by Cloudflare Cache API.
 */
export function createEdgeVideoProxyHandler({
  fetchImpl = fetch,
  blockSize = GDRIVE_EDGE_BLOCK_BYTES,
  maxCacheBytes = EDGE_VIDEO_MAX_CACHE_BYTES
} = {}) {
  const scheduleBg = (ctx, p) => {
    const safe = Promise.resolve(p).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(safe);
  };
  const normalizeMime = (rawCt) => {
    const c = String(rawCt || '').toLowerCase().split(';')[0].trim();
    return (!c || c === 'application/octet-stream' || c === 'application/binary') ? 'video/mp4' : c;
  };
  const cacheKeyFor = (targetHref) =>
    new Request(`https://suishouji.wang/__ssj_edge_video/v1?u=${encodeURIComponent(targetHref)}`, { method: 'GET' });

  return async function handleEdgeVideoProxy(request, env = null, ctx = null) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const reqUrl = new URL(request.url);
    const rawTarget = (reqUrl.searchParams.get('url') || '').trim();
    if (!rawTarget || rawTarget.length > 2000 || !isAllowedEdgeVideoUrl(rawTarget)) {
      return new Response('Forbidden edge-video url', { status: 403 });
    }
    const targetUrl = new URL(rawTarget);
    const isDownload = reqUrl.searchParams.get('download') === '1' || reqUrl.searchParams.get('dl') === '1';
    const downloadFilename = reqUrl.searchParams.get('filename') || targetUrl.pathname.split('/').pop() || 'video.mp4';
    const edgeCache = env?.EDGE_CACHE || (typeof caches !== 'undefined' && caches?.default ? caches.default : null);
    const cKey = cacheKeyFor(targetUrl.href);

    const makeHeaders = ({ ct, length, start, end, totalBytes, etag, cacheState }) => {
      const h = new Headers({
        'content-type': ct || 'video/mp4',
        'accept-ranges': 'bytes',
        'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
        'etag': etag || `W/"edgevid-${totalBytes || 0}"`,
        'x-ssj-edge-cache': cacheState || 'MISS',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'Content-Range, Content-Length, Accept-Ranges, ETag, X-SSJ-Edge-Cache'
      });
      if (Number.isFinite(length) && length >= 0) h.set('content-length', String(length));
      if (Number.isFinite(start) && Number.isFinite(end) && totalBytes > 0) {
        h.set('content-range', `bytes ${start}-${end}/${totalBytes}`);
      }
      if (isDownload) {
        h.set('content-disposition', buildDownloadDisposition(downloadFilename, 'video'));
      }
      return h;
    };

    let cachedRes = edgeCache ? await edgeCache.match(cKey).catch(() => null) : null;
    let cacheHit = Boolean(cachedRes && cachedRes.status === 200);

    // Fast HEAD path if cached
    if (request.method === 'HEAD' && cacheHit) {
      const totalBytes = Number(cachedRes.headers.get('content-length') || 0);
      return new Response(null, {
        status: 200,
        headers: makeHeaders({
          ct: normalizeMime(cachedRes.headers.get('content-type')),
          length: totalBytes || undefined,
          totalBytes,
          etag: cachedRes.headers.get('etag') || '',
          cacheState: 'HIT-META'
        })
      });
    }

    let fullBuf = null;
    let ct = 'video/mp4';
    let etag = '';
    if (cacheHit) {
      ct = normalizeMime(cachedRes.headers.get('content-type'));
      etag = cachedRes.headers.get('etag') || '';
      if (isDownload && !request.headers.get('range')) {
        const totalBytes = Number(cachedRes.headers.get('content-length') || 0);
        return new Response(cachedRes.body, {
          status: 200,
          headers: makeHeaders({ ct, length: totalBytes || undefined, totalBytes, etag, cacheState: 'HIT-DOWNLOAD' })
        });
      }
      fullBuf = new Uint8Array(await cachedRes.arrayBuffer());
    } else {
      const up = await fetchImpl(targetUrl.href, {
        method: 'GET',
        headers: { 'user-agent': 'Mozilla/5.0' },
        redirect: 'follow'
      }).catch(() => null);
      if (!up || !up.ok) {
        return new Response(JSON.stringify({ error: 'UPSTREAM_UNAVAILABLE', message: '视频源拉取失败' }), {
          status: 502, headers: { 'content-type': 'application/json; charset=utf-8' }
        });
      }
      ct = normalizeMime(up.headers.get('content-type'));
      const clHeader = Number(up.headers.get('content-length') || 0);
      if (clHeader > maxCacheBytes) {
        // Safety fallback for unexpectedly large files (> 32 MiB): stream through directly
        return new Response(request.method === 'HEAD' ? null : up.body, {
          status: up.status,
          headers: makeHeaders({ ct, length: clHeader, totalBytes: clHeader, etag: up.headers.get('etag') || '', cacheState: 'BYPASS-LARGE' })
        });
      }
      fullBuf = new Uint8Array(await up.arrayBuffer());
      const totalBytes = fullBuf.byteLength;
      etag = (up.headers.get('etag') || '').trim() || `W/"edgevid-${totalBytes}"`;
      if (edgeCache && totalBytes > 0 && totalBytes <= maxCacheBytes) {
        scheduleBg(ctx, edgeCache.put(cKey, new Response(fullBuf.slice(0), {
          status: 200,
          headers: {
            'content-type': ct,
            'content-length': String(totalBytes),
            'cache-control': 'public, max-age=604800, immutable',
            'etag': etag
          }
        })));
      }
    }

    const totalBytes = fullBuf.byteLength;
    if (!etag) etag = `W/"edgevid-${totalBytes}"`;

    if (request.method === 'HEAD') {
      return new Response(null, {
        status: 200,
        headers: makeHeaders({ ct, length: totalBytes, totalBytes, etag, cacheState: cacheHit ? 'HIT-META' : 'MISS-CACHED' })
      });
    }

    const rawRange = request.headers.get('range');
    if (isDownload && !rawRange) {
      return new Response(fullBuf, {
        status: 200,
        headers: makeHeaders({ ct, length: totalBytes, totalBytes, etag, cacheState: cacheHit ? 'HIT-DOWNLOAD' : 'MISS-CACHED' })
      });
    }

    const parsedRange = parseByteRangeHeader(rawRange);
    if (!parsedRange) {
      return new Response(fullBuf, {
        status: 200,
        headers: makeHeaders({ ct, length: totalBytes, totalBytes, etag, cacheState: cacheHit ? 'HIT' : 'MISS-CACHED' })
      });
    }
    if (parsedRange.invalid || parsedRange.multi) {
      return new Response(null, { status: 416, headers: { 'content-range': `bytes */${totalBytes}`, 'accept-ranges': 'bytes' } });
    }

    let start, end;
    if (parsedRange.suffix) {
      const len = Math.min(totalBytes, parsedRange.suffixLen);
      start = Math.max(0, totalBytes - len);
      end = totalBytes - 1;
    } else {
      start = parsedRange.start;
      if (start >= totalBytes) {
        return new Response(null, { status: 416, headers: { 'content-range': `bytes */${totalBytes}`, 'accept-ranges': 'bytes' } });
      }
      if (parsedRange.open) {
        end = Math.min(totalBytes - 1, start + blockSize - 1);
      } else {
        end = Math.min(totalBytes - 1, parsedRange.end);
      }
    }
    const slice = fullBuf.subarray(start, end + 1);
    return new Response(slice, {
      status: 206,
      headers: makeHeaders({
        ct,
        length: slice.byteLength,
        start,
        end,
        totalBytes,
        etag,
        cacheState: cacheHit ? 'HIT' : 'MISS-CACHED'
      })
    });
  };
}

/**
 * Parse an HTTP Range header (single byte range).
 */
export function parseByteRangeHeader(rawRange) {
  if (!rawRange || typeof rawRange !== 'string') return null;
  const trimmed = rawRange.trim();
  if (!/^bytes=/i.test(trimmed)) return null;
  const spec = trimmed.slice(6).trim();
  if (!spec || spec.includes(',')) return { multi: true, raw: trimmed };
  const openMatch = /^(\d+)-$/.exec(spec);
  if (openMatch) {
    return { start: Number(openMatch[1]), end: null, open: true, suffix: false };
  }
  const closedMatch = /^(\d+)-(\d+)$/.exec(spec);
  if (closedMatch) {
    const start = Number(closedMatch[1]);
    const end = Number(closedMatch[2]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return { invalid: true };
    return { start, end, open: false, suffix: false };
  }
  const suffixMatch = /^-(\d+)$/.exec(spec);
  if (suffixMatch) {
    const suffixLen = Number(suffixMatch[1]);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) return { invalid: true };
    return { start: null, end: null, open: false, suffix: true, suffixLen };
  }
  return { invalid: true };
}

/**
 * Parse Content-Range: bytes start-end/total
 */
export function parseContentRangeHeader(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const m = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(raw.trim());
  if (!m) return null;
  return {
    start: Number(m[1]),
    end: Number(m[2]),
    total: m[3] === '*' ? 0 : Number(m[3])
  };
}

/**
 * Build RFC 5987 safe Content-Disposition attachment header value.
 */
export function buildDownloadDisposition(rawFilename, fallbackId = 'video') {
  const cleanBase = String(rawFilename || '')
    .replace(/[\r\n"\\]/g, '')
    .replace(/[\/:*?<>|]+/g, '_')
    .trim();
  const baseName = cleanBase || `${fallbackId}.mp4`;
  const finalName = /\.[a-z0-9]{2,5}$/i.test(baseName) ? baseName : `${baseName}.mp4`;
  const asciiFallback = finalName.replace(/[^\x20-\x7e]/g, '_').replace(/_{2,}/g, '_') || `${fallbackId}.mp4`;
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(finalName)}`;
}

/**
 * Compute aligned block plan for a byte range request.
 */
export function planAlignedBlockRange(parsedRange, totalBytes = 0, blockSize = GDRIVE_EDGE_BLOCK_BYTES) {
  const start = parsedRange.start;
  if (totalBytes > 0 && start >= totalBytes) {
    return { unsatisfiable: true, totalBytes };
  }
  const blockIdx = Math.floor(start / blockSize);
  const blockStart = blockIdx * blockSize;
  const blockEnd = totalBytes > 0
    ? Math.min(totalBytes - 1, blockStart + blockSize - 1)
    : blockStart + blockSize - 1;
  let end;
  if (parsedRange.open) {
    end = blockEnd;
  } else {
    end = totalBytes > 0 ? Math.min(parsedRange.end, totalBytes - 1) : parsedRange.end;
    // Cap oversized explicit ranges to the current block boundary for memory safety
    if (end > blockEnd) {
      end = blockEnd;
    }
  }
  const isFullBlock = start === blockStart && end === blockEnd;
  const isSmallHeadProbe = !parsedRange.open && start === 0 && (end - start + 1) <= GDRIVE_SMALL_PROBE_BYTES;
  return {
    unsatisfiable: false,
    blockIdx,
    blockStart,
    blockEnd,
    start,
    end,
    length: end - start + 1,
    isFullBlock,
    isSmallHeadProbe
  };
}

/**
 * Create a standalone, unit-testable Google Drive edge-cached Range stream handler
 * mirroring the exact code injected into the live Cloudflare Worker.
 */
export function createEdgeCachedGdriveStreamHandler({
  fetchUpstream,
  blockSize = GDRIVE_EDGE_BLOCK_BYTES
} = {}) {
  const normalizeMime = (rawCt) => {
    const ct = String(rawCt || '').toLowerCase().split(';')[0].trim();
    return (!ct || ct === 'application/binary' || ct === 'application/octet-stream') ? 'video/mp4' : ct;
  };
  const makeEtag = (driveId, totalBytes, upstreamEtag) => {
    if (upstreamEtag && String(upstreamEtag).trim()) return String(upstreamEtag).trim();
    return `W/"gdrive-${driveId}-${totalBytes || 0}"`;
  };
  const blockCacheReq = (driveId, blockIdx) =>
    new Request(`https://suishouji.wang/__ssj_gdrive_block/v2/${encodeURIComponent(driveId)}/b${blockIdx}?bs=${blockSize}`, { method: 'GET' });
  const metaCacheReq = (driveId) =>
    new Request(`https://suishouji.wang/__ssj_gdrive_meta/v2/${encodeURIComponent(driveId)}`, { method: 'GET' });

  const scheduleBg = (ctx, promise) => {
    const safe = Promise.resolve(promise).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(safe);
    }
  };

  async function writeMetaCache(edgeCache, driveId, meta) {
    if (!edgeCache || !meta?.totalBytes) return;
    try {
      await edgeCache.put(metaCacheReq(driveId), new Response(JSON.stringify(meta), {
        status: 200,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'public, max-age=86400'
        }
      }));
    } catch { /* ignore cache put failure */ }
  }

  async function readMetaCache(edgeCache, driveId) {
    if (!edgeCache) return null;
    try {
      const hit = await edgeCache.match(metaCacheReq(driveId));
      if (!hit) return null;
      return await hit.json();
    } catch {
      return null;
    }
  }

  async function warmBlock(edgeCache, driveId, blockIdx, knownTotalBytes, env) {
    if (!edgeCache || blockIdx < 0) return;
    const bStart = blockIdx * blockSize;
    if (knownTotalBytes > 0 && bStart >= knownTotalBytes) return;
    const key = blockCacheReq(driveId, blockIdx);
    try {
      const existing = await edgeCache.match(key);
      if (existing) return;
    } catch { /* continue */ }
    const bEnd = knownTotalBytes > 0
      ? Math.min(knownTotalBytes - 1, bStart + blockSize - 1)
      : (bStart + blockSize - 1);
    const up = await fetchUpstream(driveId, 'GET', `bytes=${bStart}-${bEnd}`, env);
    if (!up || (up.status !== 200 && up.status !== 206)) return;
    const parsedCr = parseContentRangeHeader(up.headers.get('content-range') || '');
    const totalBytes = parsedCr?.total || knownTotalBytes || Number(up.headers.get('content-length') || 0) || 0;
    const actualStart = parsedCr ? parsedCr.start : bStart;
    const actualEnd = parsedCr ? parsedCr.end : Math.min(bEnd, totalBytes > 0 ? totalBytes - 1 : bEnd);
    const actualLen = actualEnd - actualStart + 1;
    const ct = normalizeMime(up.headers.get('content-type'));
    const etag = makeEtag(driveId, totalBytes, up.headers.get('etag'));
    if (actualStart !== bStart || actualLen <= 0 || actualLen > blockSize) {
      try { await up.body?.cancel?.(); } catch {}
      return;
    }
    const cacheHeaders = new Headers({
      'content-type': ct,
      'content-length': String(actualLen),
      'cache-control': 'public, max-age=604800, immutable',
      'etag': etag,
      'x-ssj-total-bytes': String(totalBytes),
      'x-ssj-block-start': String(actualStart),
      'x-ssj-block-end': String(actualEnd)
    });
    try {
      await edgeCache.put(key, new Response(up.body, { status: 200, headers: cacheHeaders }));
    } catch { /* ignore */ }
    if (totalBytes > 0) {
      await writeMetaCache(edgeCache, driveId, { totalBytes, contentType: ct, etag });
    }
  }

  return async function handleEdgeGdriveStream(request, driveId, env = null, ctx = null) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    if (!GDRIVE_ID_RE.test(driveId)) {
      return new Response('Invalid Drive ID', { status: 400 });
    }
    const url = new URL(request.url);
    const isDownload = url.searchParams.get('download') === '1' || url.searchParams.get('dl') === '1';
    const downloadFilename = url.searchParams.get('filename') || '';
    const edgeCache = env?.EDGE_CACHE || (typeof caches !== 'undefined' && caches?.default ? caches.default : null);

    const buildOutHeaders = ({ ct, length, start, end, totalBytes, etag, cacheState, lastModified = '' }) => {
      const h = new Headers({
        'content-type': ct || 'video/mp4',
        'accept-ranges': 'bytes',
        'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
        'etag': etag || makeEtag(driveId, totalBytes, ''),
        'x-ssj-edge-cache': cacheState || 'MISS',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'Content-Range, Content-Length, Accept-Ranges, ETag, X-SSJ-Edge-Cache'
      });
      if (Number.isFinite(length) && length >= 0) h.set('content-length', String(length));
      if (Number.isFinite(start) && Number.isFinite(end) && totalBytes > 0) {
        h.set('content-range', `bytes ${start}-${end}/${totalBytes}`);
      }
      if (lastModified) h.set('last-modified', lastModified);
      if (isDownload) {
        h.set('content-disposition', buildDownloadDisposition(downloadFilename, driveId));
      }
      return h;
    };

    // 1. Lossless original full-file download bypass (no 4MB chunk cap)
    if (isDownload) {
      const rawRange = request.headers.get('range') || '';
      const up = await fetchUpstream(driveId, request.method, rawRange, env);
      if (!up) {
        return new Response(JSON.stringify({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }), {
          status: 502, headers: { 'content-type': 'application/json; charset=utf-8' }
        });
      }
      if (up.status !== 200 && up.status !== 206) {
        return new Response(JSON.stringify({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }), {
          status: 502, headers: { 'content-type': 'application/json; charset=utf-8' }
        });
      }
      const parsedCr = parseContentRangeHeader(up.headers.get('content-range') || '');
      const cl = Number(up.headers.get('content-length') || 0);
      const totalBytes = parsedCr?.total || cl || 0;
      const h = buildOutHeaders({
        ct: normalizeMime(up.headers.get('content-type')),
        length: cl || (parsedCr ? (parsedCr.end - parsedCr.start + 1) : undefined),
        start: parsedCr ? parsedCr.start : undefined,
        end: parsedCr ? parsedCr.end : undefined,
        totalBytes,
        etag: makeEtag(driveId, totalBytes, up.headers.get('etag')),
        cacheState: 'BYPASS-DOWNLOAD',
        lastModified: up.headers.get('last-modified') || ''
      });
      return new Response(request.method === 'HEAD' ? null : up.body, { status: up.status, headers: h });
    }

    // 2. Fast metadata HEAD handler (edge cached)
    if (request.method === 'HEAD') {
      const cachedMeta = await readMetaCache(edgeCache, driveId);
      if (cachedMeta?.totalBytes) {
        const h = buildOutHeaders({
          ct: cachedMeta.contentType || 'video/mp4',
          length: cachedMeta.totalBytes,
          totalBytes: cachedMeta.totalBytes,
          etag: cachedMeta.etag,
          cacheState: 'HIT-META'
        });
        return new Response(null, { status: 200, headers: h });
      }
      const probe = await fetchUpstream(driveId, 'GET', 'bytes=0-0', env);
      if (!probe) {
        return new Response(JSON.stringify({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }), {
          status: 502, headers: { 'content-type': 'application/json; charset=utf-8' }
        });
      }
      if (probe.status !== 200 && probe.status !== 206) {
        return new Response(JSON.stringify({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }), {
          status: 502, headers: { 'content-type': 'application/json; charset=utf-8' }
        });
      }
      try { await probe.body?.cancel?.(); } catch {}
      const parsedCr = parseContentRangeHeader(probe.headers.get('content-range') || '');
      const totalBytes = parsedCr?.total || Number(probe.headers.get('content-length') || 0) || 0;
      const ct = normalizeMime(probe.headers.get('content-type'));
      const etag = makeEtag(driveId, totalBytes, probe.headers.get('etag'));
      if (totalBytes > 0) {
        scheduleBg(ctx, writeMetaCache(edgeCache, driveId, { totalBytes, contentType: ct, etag }));
      }
      const h = buildOutHeaders({ ct, length: totalBytes || undefined, totalBytes, etag, cacheState: 'MISS-META' });
      return new Response(null, { status: 200, headers: h });
    }

    // 3. GET request: check Range header
    const rawRange = request.headers.get('range');
    const parsedRange = parseByteRangeHeader(rawRange);

    // No Range / multi-range / suffix range -> pass through cleanly
    if (!parsedRange || parsedRange.multi || parsedRange.suffix || parsedRange.invalid) {
      if (parsedRange?.invalid) {
        return new Response('Invalid Range', { status: 416 });
      }
      const up = await fetchUpstream(driveId, 'GET', rawRange || '', env);
      if (!up) {
        return new Response(JSON.stringify({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }), {
          status: 502, headers: { 'content-type': 'application/json; charset=utf-8' }
        });
      }
      if (up.status !== 200 && up.status !== 206) {
        return new Response(JSON.stringify({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }), {
          status: 502, headers: { 'content-type': 'application/json; charset=utf-8' }
        });
      }
      const parsedCr = parseContentRangeHeader(up.headers.get('content-range') || '');
      const cl = Number(up.headers.get('content-length') || 0);
      const totalBytes = parsedCr?.total || cl || 0;
      const h = buildOutHeaders({
        ct: normalizeMime(up.headers.get('content-type')),
        length: cl || undefined,
        start: parsedCr ? parsedCr.start : undefined,
        end: parsedCr ? parsedCr.end : undefined,
        totalBytes,
        etag: makeEtag(driveId, totalBytes, up.headers.get('etag')),
        cacheState: 'BYPASS'
      });
      return new Response(up.body, { status: up.status, headers: h });
    }

    // Single byte range: check edge block cache first!
    const cachedMeta = await readMetaCache(edgeCache, driveId);
    const knownTotal = Number(cachedMeta?.totalBytes || 0);
    const plan = planAlignedBlockRange(parsedRange, knownTotal, blockSize);
    if (plan.unsatisfiable) {
      return new Response(null, {
        status: 416,
        headers: {
          'content-range': `bytes */${plan.totalBytes}`,
          'accept-ranges': 'bytes'
        }
      });
    }

    const key = blockCacheReq(driveId, plan.blockIdx);
    const cachedBlock = edgeCache ? await edgeCache.match(key).catch(() => null) : null;
    if (cachedBlock && cachedBlock.status === 200) {
      const totalBytes = Number(cachedBlock.headers.get('x-ssj-total-bytes') || knownTotal || 0);
      const bStart = Number(cachedBlock.headers.get('x-ssj-block-start') || plan.blockStart);
      const bEnd = Number(cachedBlock.headers.get('x-ssj-block-end') || plan.blockEnd);
      if (totalBytes > 0 && plan.start >= totalBytes) {
        return new Response(null, {
          status: 416,
          headers: { 'content-range': `bytes */${totalBytes}`, 'accept-ranges': 'bytes' }
        });
      }
      const effEnd = Math.min(plan.end, bEnd);
      const ct = normalizeMime(cachedBlock.headers.get('content-type'));
      const etag = cachedBlock.headers.get('etag') || makeEtag(driveId, totalBytes, '');
      const localStart = Math.max(0, plan.start - bStart);
      const localEnd = Math.max(localStart, effEnd - bStart);
      const blockLen = bEnd - bStart + 1;
      const outLen = localEnd - localStart + 1;

      // Schedule lookahead prefetch of next block(s)
      if (edgeCache) {
        scheduleBg(ctx, warmBlock(edgeCache, driveId, plan.blockIdx + 1, totalBytes, env));
        if (plan.blockIdx === 0) {
          scheduleBg(ctx, warmBlock(edgeCache, driveId, 2, totalBytes, env));
        }
      }

      const h = buildOutHeaders({
        ct,
        length: outLen,
        start: plan.start,
        end: effEnd,
        totalBytes,
        etag,
        cacheState: 'HIT'
      });

      if (localStart === 0 && outLen === blockLen) {
        return new Response(cachedBlock.body, { status: 206, headers: h });
      }
      const fullBuf = await cachedBlock.arrayBuffer();
      const sliced = fullBuf.slice(localStart, localEnd + 1);
      return new Response(sliced, { status: 206, headers: h });
    }

    // Cache MISS:
    // Case A: Small head probe (e.g. bytes=0-65535) -> return exact range fast AND warm block 0 + 1 in background
    if (plan.isSmallHeadProbe) {
      const up = await fetchUpstream(driveId, 'GET', `bytes=${plan.start}-${plan.end}`, env);
      if (!up) {
        return new Response(JSON.stringify({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }), {
          status: 502, headers: { 'content-type': 'application/json; charset=utf-8' }
        });
      }
      if (up.status !== 200 && up.status !== 206) {
        return new Response(JSON.stringify({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }), {
          status: 502, headers: { 'content-type': 'application/json; charset=utf-8' }
        });
      }
      const parsedCr = parseContentRangeHeader(up.headers.get('content-range') || '');
      const totalBytes = parsedCr?.total || knownTotal || Number(up.headers.get('content-length') || 0) || 0;
      const ct = normalizeMime(up.headers.get('content-type'));
      const etag = makeEtag(driveId, totalBytes, up.headers.get('etag'));
      if (edgeCache) {
        scheduleBg(ctx, warmBlock(edgeCache, driveId, 0, totalBytes, env));
        scheduleBg(ctx, warmBlock(edgeCache, driveId, 1, totalBytes, env));
      }
      const outStart = parsedCr ? parsedCr.start : plan.start;
      const outEnd = parsedCr ? parsedCr.end : plan.end;
      const h = buildOutHeaders({
        ct,
        length: outEnd - outStart + 1,
        start: outStart,
        end: outEnd,
        totalBytes,
        etag,
        cacheState: 'MISS-PROBE'
      });
      return new Response(up.body, { status: up.status, headers: h });
    }

    // Case B: Block-aligned range (e.g. open bytes=0-, bytes=4194304-, etc.) -> stream via tee() directly to client + cache HTTP 200 block + prefetch next blocks!
    const fetchStart = plan.start;
    const fetchEnd = plan.end;
    const up = await fetchUpstream(driveId, 'GET', `bytes=${fetchStart}-${fetchEnd}`, env);
    if (!up) {
      return new Response(JSON.stringify({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }), {
        status: 502, headers: { 'content-type': 'application/json; charset=utf-8' }
      });
    }
    if (up.status === 416) {
      return new Response(null, {
        status: 416,
        headers: {
          'content-range': up.headers.get('content-range') || `bytes */${knownTotal || '*'}`,
          'accept-ranges': 'bytes'
        }
      });
    }
    if (up.status !== 200 && up.status !== 206) {
      return new Response(JSON.stringify({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }), {
        status: 502, headers: { 'content-type': 'application/json; charset=utf-8' }
      });
    }

    const parsedCr = parseContentRangeHeader(up.headers.get('content-range') || '');
    const totalBytes = parsedCr?.total || knownTotal || Number(up.headers.get('content-length') || 0) || 0;
    const actualStart = parsedCr ? parsedCr.start : fetchStart;
    const actualEnd = parsedCr ? parsedCr.end : (totalBytes > 0 ? Math.min(fetchEnd, totalBytes - 1) : fetchEnd);
    const actualLen = Math.max(0, actualEnd - actualStart + 1);
    const ct = normalizeMime(up.headers.get('content-type'));
    const etag = makeEtag(driveId, totalBytes, up.headers.get('etag'));

    let clientBody = up.body;
    const canCacheFullBlock = Boolean(
      edgeCache &&
      up.body &&
      typeof up.body.tee === 'function' &&
      actualStart === plan.blockStart &&
      actualLen > 0 &&
      actualLen <= blockSize &&
      (actualEnd === plan.blockStart + blockSize - 1 || (totalBytes > 0 && actualEnd === totalBytes - 1))
    );

    if (canCacheFullBlock) {
      const [branchClient, branchCache] = up.body.tee();
      clientBody = branchClient;
      const cacheHeaders = new Headers({
        'content-type': ct,
        'content-length': String(actualLen),
        'cache-control': 'public, max-age=604800, immutable',
        'etag': etag,
        'x-ssj-total-bytes': String(totalBytes),
        'x-ssj-block-start': String(actualStart),
        'x-ssj-block-end': String(actualEnd)
      });
      scheduleBg(ctx, edgeCache.put(key, new Response(branchCache, { status: 200, headers: cacheHeaders })));
    }
    if (edgeCache && totalBytes > 0) {
      scheduleBg(ctx, writeMetaCache(edgeCache, driveId, { totalBytes, contentType: ct, etag }));
      // Prefetch next block(s) so sequential playback stays on Edge Cache HITs
      scheduleBg(ctx, warmBlock(edgeCache, driveId, plan.blockIdx + 1, totalBytes, env));
      if (plan.blockIdx === 0 || actualStart > plan.blockStart) {
        scheduleBg(ctx, warmBlock(edgeCache, driveId, plan.blockIdx + 2, totalBytes, env));
      }
    }

    const h = buildOutHeaders({
      ct,
      length: actualLen,
      start: actualStart,
      end: actualEnd,
      totalBytes,
      etag,
      cacheState: canCacheFullBlock ? 'MISS-CACHED' : 'MISS'
    });
    return new Response(clientBody, { status: 206, headers: h });
  };
}

// === Live Cloudflare Worker Patcher Constants & Anchors ===

const WORKER_GDRIVE_STREAM_OLD_START = 'async function handleGdriveStream(request, driveId, env = null) {';
const WORKER_GDRIVE_STREAM_NEXT_FN = '\nasync function handleGdriveThumb(';

const WORKER_GDRIVE_STREAM_NEW = `async function handleGdriveStream(request, driveId, env = null, ctx = null) {
  ${VIDEO_PLAYBACK_ACCEL_PATCH_MARKER}
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (!GDRIVE_ID_RE.test(driveId)) {
    return new Response('Invalid Drive ID', { status: 400 });
  }
  const BLOCK_SIZE = 4 * 1024 * 1024;
  const SMALL_PROBE_BYTES = 256 * 1024;
  const url = new URL(request.url);
  const isDownload = url.searchParams.get('download') === '1' || url.searchParams.get('dl') === '1';
  const downloadFilename = url.searchParams.get('filename') || '';
  const edgeCache = env?.EDGE_CACHE || (typeof caches !== 'undefined' && caches?.default ? caches.default : null);

  const normalizeMime = (rawCt) => {
    const c = String(rawCt || '').toLowerCase().split(';')[0].trim();
    return (!c || c === 'application/binary' || c === 'application/octet-stream') ? 'video/mp4' : c;
  };
  const makeEtag = (tot, upEtag) => (upEtag && String(upEtag).trim()) ? String(upEtag).trim() : \`W/"gdrive-\${driveId}-\${tot || 0}"\`;
  const parseCR = (raw) => {
    const m = /^bytes\\s+(\\d+)-(\\d+)\\/(\\d+|\\*)$/i.exec(String(raw || '').trim());
    return m ? { start: Number(m[1]), end: Number(m[2]), total: m[3] === '*' ? 0 : Number(m[3]) } : null;
  };
  const parseRng = (raw) => {
    if (!raw || typeof raw !== 'string') return null;
    const t = raw.trim();
    if (!/^bytes=/i.test(t)) return null;
    const sp = t.slice(6).trim();
    if (!sp || sp.includes(',')) return { multi: true };
    const om = /^(\\d+)-$/.exec(sp);
    if (om) return { start: Number(om[1]), end: null, open: true };
    const cm = /^(\\d+)-(\\d+)$/.exec(sp);
    if (cm) {
      const s = Number(cm[1]), e = Number(cm[2]);
      return e < s ? { invalid: true } : { start: s, end: e, open: false };
    }
    const sm = /^-(\\d+)$/.exec(sp);
    if (sm) return { suffix: true };
    return { invalid: true };
  };
  const buildDisp = (rawName) => {
    const clean = String(rawName || '').replace(/[\\r\\n"\\\\]/g, '').replace(/[\\/:*?<>|]+/g, '_').trim() || \`\${driveId}.mp4\`;
    const fname = /\\.[a-z0-9]{2,5}$/i.test(clean) ? clean : \`\${clean}.mp4\`;
    const ascii = fname.replace(/[^\\x20-\\x7e]/g, '_').replace(/_{2,}/g, '_') || \`\${driveId}.mp4\`;
    return \`attachment; filename="\${ascii}"; filename*=UTF-8''\${encodeURIComponent(fname)}\`;
  };
  const scheduleBg = (p) => {
    const safe = Promise.resolve(p).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(safe);
  };
  const blockKey = (bIdx) => new Request(\`https://suishouji.wang/__ssj_gdrive_block/v2/\${encodeURIComponent(driveId)}/b\${bIdx}?bs=\${BLOCK_SIZE}\`, { method: 'GET' });
  const metaKey = () => new Request(\`https://suishouji.wang/__ssj_gdrive_meta/v2/\${encodeURIComponent(driveId)}\`, { method: 'GET' });

  const fetchDrive = async (method, rangeVal) => {
    const target = \`https://drive.usercontent.google.com/download?id=\${encodeURIComponent(driveId)}&export=download&confirm=t\`;
    const reqHeaders = new Headers({ 'user-agent': 'Mozilla/5.0' });
    if (rangeVal) reqHeaders.set('range', rangeVal);
    let upstream = null;
    try {
      upstream = await fetch(target, { method, headers: reqHeaders, redirect: 'follow' });
    } catch {
      upstream = null;
    }
    let ct = (upstream?.headers?.get('content-type') || '').toLowerCase();
    if (!upstream || (upstream.status !== 200 && upstream.status !== 206 && upstream.status !== 416) || ct.startsWith('text/html')) {
      const credCfg = env ? resolveDriveCredentialConfig(env) : null;
      if (credCfg?.configured) {
        try {
          const fetcher = typeof env?.DRIVE_FETCH === 'function' ? env.DRIVE_FETCH : fetch;
          const accessToken = await getRunnerDriveAccessToken(env, credCfg, fetcher);
          const oauthHeaders = new Headers({ Authorization: \`Bearer \${accessToken}\` });
          if (rangeVal) oauthHeaders.set('range', rangeVal);
          const oauthRes = await fetcher(
            \`https://www.googleapis.com/drive/v3/files/\${encodeURIComponent(driveId)}?alt=media&supportsAllDrives=true\`,
            { method, headers: oauthHeaders, redirect: 'follow' }
          );
          const oauthCt = (oauthRes?.headers?.get('content-type') || '').toLowerCase();
          if (oauthRes && (oauthRes.status === 200 || oauthRes.status === 206 || oauthRes.status === 416) && !oauthCt.startsWith('text/html')) {
            upstream = oauthRes;
          }
        } catch { /* fall through */ }
      }
    }
    return upstream;
  };

  const readMeta = async () => {
    if (!edgeCache) return null;
    try {
      const hit = await edgeCache.match(metaKey());
      return hit ? await hit.json() : null;
    } catch { return null; }
  };
  const writeMeta = async (meta) => {
    if (!edgeCache || !meta?.totalBytes) return;
    try {
      await edgeCache.put(metaKey(), new Response(JSON.stringify(meta), {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400' }
      }));
    } catch {}
  };
  const warmBlock = async (bIdx, knownTotal) => {
    if (!edgeCache || bIdx < 0) return;
    const bStart = bIdx * BLOCK_SIZE;
    if (knownTotal > 0 && bStart >= knownTotal) return;
    const k = blockKey(bIdx);
    try { if (await edgeCache.match(k)) return; } catch {}
    const bEnd = knownTotal > 0 ? Math.min(knownTotal - 1, bStart + BLOCK_SIZE - 1) : (bStart + BLOCK_SIZE - 1);
    const up = await fetchDrive('GET', \`bytes=\${bStart}-\${bEnd}\`);
    const uct = (up?.headers?.get('content-type') || '').toLowerCase();
    if (!up || (up.status !== 200 && up.status !== 206) || uct.startsWith('text/html')) return;
    const cr = parseCR(up.headers.get('content-range'));
    const totalBytes = cr?.total || knownTotal || Number(up.headers.get('content-length') || 0) || 0;
    const aStart = cr ? cr.start : bStart;
    const aEnd = cr ? cr.end : Math.min(bEnd, totalBytes > 0 ? totalBytes - 1 : bEnd);
    const aLen = aEnd - aStart + 1;
    if (aStart !== bStart || aLen <= 0 || aLen > BLOCK_SIZE) {
      try { await up.body?.cancel?.(); } catch {}
      return;
    }
    const ct = normalizeMime(uct);
    const etag = makeEtag(totalBytes, up.headers.get('etag'));
    try {
      await edgeCache.put(k, new Response(up.body, {
        status: 200,
        headers: {
          'content-type': ct,
          'content-length': String(aLen),
          'cache-control': 'public, max-age=604800, immutable',
          'etag': etag,
          'x-ssj-total-bytes': String(totalBytes),
          'x-ssj-block-start': String(aStart),
          'x-ssj-block-end': String(aEnd)
        }
      }));
    } catch {}
    if (totalBytes > 0) await writeMeta({ totalBytes, contentType: ct, etag });
  };

  const mkHeaders = ({ ct, length, start, end, totalBytes, etag, cacheState, lastModified = '' }) => {
    const h = new Headers({
      'content-type': ct || 'video/mp4',
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
      'etag': etag || makeEtag(totalBytes, ''),
      'x-ssj-edge-cache': cacheState || 'MISS',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'Content-Range, Content-Length, Accept-Ranges, ETag, X-SSJ-Edge-Cache'
    });
    if (Number.isFinite(length) && length >= 0) h.set('content-length', String(length));
    if (Number.isFinite(start) && Number.isFinite(end) && totalBytes > 0) {
      h.set('content-range', \`bytes \${start}-\${end}/\${totalBytes}\`);
    }
    if (lastModified) h.set('last-modified', lastModified);
    if (isDownload) h.set('content-disposition', buildDisp(downloadFilename));
    return h;
  };

  if (isDownload) {
    const rawRange = request.headers.get('range') || '';
    const up = await fetchDrive(request.method, rawRange);
    const uct = (up?.headers?.get('content-type') || '').toLowerCase();
    if (!up) return response({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }, 502);
    if ((up.status !== 200 && up.status !== 206) || uct.startsWith('text/html')) {
      return response({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }, 502);
    }
    const cr = parseCR(up.headers.get('content-range'));
    const cl = Number(up.headers.get('content-length') || 0);
    const totalBytes = cr?.total || cl || 0;
    const h = mkHeaders({
      ct: normalizeMime(uct),
      length: cl || (cr ? (cr.end - cr.start + 1) : undefined),
      start: cr ? cr.start : undefined,
      end: cr ? cr.end : undefined,
      totalBytes,
      etag: makeEtag(totalBytes, up.headers.get('etag')),
      cacheState: 'BYPASS-DOWNLOAD',
      lastModified: up.headers.get('last-modified') || ''
    });
    return new Response(request.method === 'HEAD' ? null : up.body, { status: up.status, headers: h });
  }

  if (request.method === 'HEAD') {
    const cachedMeta = await readMeta();
    if (cachedMeta?.totalBytes) {
      return new Response(null, {
        status: 200,
        headers: mkHeaders({
          ct: cachedMeta.contentType || 'video/mp4',
          length: cachedMeta.totalBytes,
          totalBytes: cachedMeta.totalBytes,
          etag: cachedMeta.etag,
          cacheState: 'HIT-META'
        })
      });
    }
    const probe = await fetchDrive('GET', 'bytes=0-0');
    const pct = (probe?.headers?.get('content-type') || '').toLowerCase();
    if (!probe) return response({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }, 502);
    if ((probe.status !== 200 && probe.status !== 206) || pct.startsWith('text/html')) {
      return response({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }, 502);
    }
    try { await probe.body?.cancel?.(); } catch {}
    const cr = parseCR(probe.headers.get('content-range'));
    const totalBytes = cr?.total || Number(probe.headers.get('content-length') || 0) || 0;
    const ct = normalizeMime(pct);
    const etag = makeEtag(totalBytes, probe.headers.get('etag'));
    if (totalBytes > 0) scheduleBg(writeMeta({ totalBytes, contentType: ct, etag }));
    return new Response(null, {
      status: 200,
      headers: mkHeaders({ ct, length: totalBytes || undefined, totalBytes, etag, cacheState: 'MISS-META' })
    });
  }

  const rawRange = request.headers.get('range');
  const rng = parseRng(rawRange);
  if (!rng || rng.multi || rng.suffix || rng.invalid) {
    if (rng?.invalid) return new Response('Invalid Range', { status: 416 });
    const up = await fetchDrive('GET', rawRange || '');
    const uct = (up?.headers?.get('content-type') || '').toLowerCase();
    if (!up) return response({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }, 502);
    if ((up.status !== 200 && up.status !== 206) || uct.startsWith('text/html')) {
      return response({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }, 502);
    }
    const cr = parseCR(up.headers.get('content-range'));
    const cl = Number(up.headers.get('content-length') || 0);
    const totalBytes = cr?.total || cl || 0;
    return new Response(up.body, {
      status: up.status,
      headers: mkHeaders({
        ct: normalizeMime(uct),
        length: cl || undefined,
        start: cr ? cr.start : undefined,
        end: cr ? cr.end : undefined,
        totalBytes,
        etag: makeEtag(totalBytes, up.headers.get('etag')),
        cacheState: 'BYPASS',
        lastModified: up.headers.get('last-modified') || ''
      })
    });
  }

  const cachedMeta = await readMeta();
  const knownTotal = Number(cachedMeta?.totalBytes || 0);
  if (knownTotal > 0 && rng.start >= knownTotal) {
    return new Response(null, { status: 416, headers: { 'content-range': \`bytes */\${knownTotal}\`, 'accept-ranges': 'bytes' } });
  }
  const blockIdx = Math.floor(rng.start / BLOCK_SIZE);
  const blockStart = blockIdx * BLOCK_SIZE;
  const blockEnd = knownTotal > 0 ? Math.min(knownTotal - 1, blockStart + BLOCK_SIZE - 1) : (blockStart + BLOCK_SIZE - 1);
  let reqEnd = rng.open ? blockEnd : (knownTotal > 0 ? Math.min(rng.end, knownTotal - 1) : rng.end);
  if (reqEnd > blockEnd) reqEnd = blockEnd;
  const isSmallHeadProbe = !rng.open && rng.start === 0 && (reqEnd - rng.start + 1) <= SMALL_PROBE_BYTES;

  const bKey = blockKey(blockIdx);
  const cachedBlock = edgeCache ? await edgeCache.match(bKey).catch(() => null) : null;
  if (cachedBlock && cachedBlock.status === 200) {
    const totalBytes = Number(cachedBlock.headers.get('x-ssj-total-bytes') || knownTotal || 0);
    const bStart = Number(cachedBlock.headers.get('x-ssj-block-start') || blockStart);
    const bEnd = Number(cachedBlock.headers.get('x-ssj-block-end') || blockEnd);
    if (totalBytes > 0 && rng.start >= totalBytes) {
      return new Response(null, { status: 416, headers: { 'content-range': \`bytes */\${totalBytes}\`, 'accept-ranges': 'bytes' } });
    }
    const effEnd = Math.min(reqEnd, bEnd);
    const localStart = Math.max(0, rng.start - bStart);
    const localEnd = Math.max(localStart, effEnd - bStart);
    const blockLen = bEnd - bStart + 1;
    const outLen = localEnd - localStart + 1;
    const ct = normalizeMime(cachedBlock.headers.get('content-type'));
    const etag = cachedBlock.headers.get('etag') || makeEtag(totalBytes, '');
    if (edgeCache) {
      scheduleBg(warmBlock(blockIdx + 1, totalBytes));
      if (blockIdx === 0) scheduleBg(warmBlock(2, totalBytes));
    }
    const h = mkHeaders({ ct, length: outLen, start: rng.start, end: effEnd, totalBytes, etag, cacheState: 'HIT' });
    if (localStart === 0 && outLen === blockLen) {
      return new Response(cachedBlock.body, { status: 206, headers: h });
    }
    const buf = await cachedBlock.arrayBuffer();
    return new Response(buf.slice(localStart, localEnd + 1), { status: 206, headers: h });
  }

  if (isSmallHeadProbe) {
    const up = await fetchDrive('GET', \`bytes=\${rng.start}-\${reqEnd}\`);
    const uct = (up?.headers?.get('content-type') || '').toLowerCase();
    if (!up) return response({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }, 502);
    if ((up.status !== 200 && up.status !== 206) || uct.startsWith('text/html')) {
      return response({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }, 502);
    }
    const cr = parseCR(up.headers.get('content-range'));
    const totalBytes = cr?.total || knownTotal || Number(up.headers.get('content-length') || 0) || 0;
    const ct = normalizeMime(uct);
    const etag = makeEtag(totalBytes, up.headers.get('etag'));
    if (edgeCache) {
      scheduleBg(warmBlock(0, totalBytes));
      scheduleBg(warmBlock(1, totalBytes));
    }
    const oStart = cr ? cr.start : rng.start;
    const oEnd = cr ? cr.end : reqEnd;
    return new Response(up.body, {
      status: up.status,
      headers: mkHeaders({ ct, length: oEnd - oStart + 1, start: oStart, end: oEnd, totalBytes, etag, cacheState: 'MISS-PROBE' })
    });
  }

  const up = await fetchDrive('GET', \`bytes=\${rng.start}-\${reqEnd}\`);
  const uct = (up?.headers?.get('content-type') || '').toLowerCase();
  if (!up) return response({ error: 'UPSTREAM_FETCH_FAILED', message: '云端视频流连接失败' }, 502);
  if (up.status === 416) {
    return new Response(null, { status: 416, headers: { 'content-range': up.headers.get('content-range') || \`bytes */\${knownTotal || '*'}\`, 'accept-ranges': 'bytes' } });
  }
  if ((up.status !== 200 && up.status !== 206) || uct.startsWith('text/html')) {
    return response({ error: 'UPSTREAM_UNAVAILABLE', message: '云端视频未开放只读权限或暂不可直连' }, 502);
  }
  const cr = parseCR(up.headers.get('content-range'));
  const totalBytes = cr?.total || knownTotal || Number(up.headers.get('content-length') || 0) || 0;
  const aStart = cr ? cr.start : rng.start;
  const aEnd = cr ? cr.end : (totalBytes > 0 ? Math.min(reqEnd, totalBytes - 1) : reqEnd);
  const aLen = Math.max(0, aEnd - aStart + 1);
  const ct = normalizeMime(uct);
  const etag = makeEtag(totalBytes, up.headers.get('etag'));

  let clientBody = up.body;
  const canCacheFull = Boolean(
    edgeCache &&
    up.body &&
    typeof up.body.tee === 'function' &&
    aStart === blockStart &&
    aLen > 0 &&
    aLen <= BLOCK_SIZE &&
    (aEnd === blockStart + BLOCK_SIZE - 1 || (totalBytes > 0 && aEnd === totalBytes - 1))
  );
  if (canCacheFull) {
    const [brClient, brCache] = up.body.tee();
    clientBody = brClient;
    scheduleBg(edgeCache.put(bKey, new Response(brCache, {
      status: 200,
      headers: {
        'content-type': ct,
        'content-length': String(aLen),
        'cache-control': 'public, max-age=604800, immutable',
        'etag': etag,
        'x-ssj-total-bytes': String(totalBytes),
        'x-ssj-block-start': String(aStart),
        'x-ssj-block-end': String(aEnd)
      }
    })));
  }
  if (edgeCache && totalBytes > 0) {
    scheduleBg(writeMeta({ totalBytes, contentType: ct, etag }));
    scheduleBg(warmBlock(blockIdx + 1, totalBytes));
    if (blockIdx === 0 || aStart > blockStart) scheduleBg(warmBlock(blockIdx + 2, totalBytes));
  }
  return new Response(clientBody, {
    status: 206,
    headers: mkHeaders({
      ct,
      length: aLen,
      start: aStart,
      end: aEnd,
      totalBytes,
      etag,
      cacheState: canCacheFull ? 'MISS-CACHED' : 'MISS',
      lastModified: up.headers.get('last-modified') || ''
    })
  });
}`;

// === Frontend Studio Unified HTML Playback Patcher ===

const UI_STAGE_CSS_ANCHOR = `    .lb-single-stage video {
      max-width: 100%; max-height: 100%; width: auto; height: 100%;
      object-fit: contain; border-radius: 12px; background: #000000; display: block;
    }`;

const UI_STAGE_CSS_REPLACEMENT = `    ${STUDIO_UI_PLAYBACK_PATCH_MARKER}
    .lb-single-stage video {
      max-width: 100%; max-height: 100%; width: auto; height: 100%;
      object-fit: contain; border-radius: 12px; background: #000000; display: block;
    }
    .lb-video-loader {
      position: absolute; inset: 0; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 10px;
      background: rgba(10, 14, 12, 0.56); backdrop-filter: blur(4px);
      border-radius: 12px; color: #F2FAF5; font-size: 12.5px; font-weight: 600;
      pointer-events: none; transition: opacity 0.2s ease; z-index: 4;
    }
    .lb-video-loader.is-hidden { opacity: 0; visibility: hidden; }
    .lb-video-spinner {
      width: 28px; height: 28px; border-radius: 50%;
      border: 3px solid rgba(255,255,255,0.22); border-top-color: #4ADE80;
      animation: lbSpin 0.8s linear infinite;
    }
    @keyframes lbSpin { to { transform: rotate(360deg); } }
    .lb-buffer-pill {
      display: inline-flex; align-items: center; gap: 5px;
      font-size: 11.2px; font-weight: 650; color: #D7F5E3;
      background: rgba(34, 197, 94, 0.16); border: 1px solid rgba(74, 222, 128, 0.32);
      padding: 3px 9px; border-radius: 999px; white-space: nowrap;
    }
    .lb-download-btn {
      background: rgba(34, 197, 94, 0.2); border-color: rgba(74, 222, 128, 0.48); color: #DCFCE7;
    }
    .lb-download-btn:hover { background: rgba(34, 197, 94, 0.34); }`;

const UI_RESOLVE_VIDEO_ANCHOR = `      const resolveProjectVideoSrc = (proj) => {
        if (!proj) return '';
        const clip0 = Array.isArray(proj.mergedClips) && proj.mergedClips.length ? proj.mergedClips[0] : null;
        return resolveMediaSrc(
          proj.finalDriveId || proj.cloudSync?.finalDriveId || clip0?.driveId,
          proj.finalVideoUrl || proj.finalSrc || proj.cloudSync?.finalStreamUrl || clip0?.streamUrl,
          'stream'
        );
      };`;

const UI_RESOLVE_VIDEO_REPLACEMENT = `      const resolveStreamHostUrl = (mediaPath) => {
        const clean = String(mediaPath || '').trim();
        if (!clean) return '';
        if (clean.startsWith('/api/media/gdrive-stream/') || clean.startsWith('/api/media/edge-video')) {
          try {
            if (typeof window !== 'undefined' && window.location && window.location.hostname === 'suishouji.wang') {
              return \`https://work.suishouji.wang\${clean}\`;
            }
          } catch {}
        }
        return clean;
      };

      const wrapEdgeVideoUrl = (rawUrl) => {
        const clean = safeHref(rawUrl);
        if (!clean) return '';
        if (/^https:\/\/(?:[a-z0-9-]+\.)?solostack-workbench\.pages\.dev\/.+\.(?:mp4|mov|webm|m4v)(?:$|\?)/i.test(clean)) {
          return resolveStreamHostUrl(\`/api/media/edge-video?url=\${encodeURIComponent(clean)}\`);
        }
        return resolveStreamHostUrl(clean);
      };

      const resolveProjectVideoSrc = (proj) => {
        if (!proj) return '';
        const clip0 = Array.isArray(proj.mergedClips) && proj.mergedClips.length ? proj.mergedClips[0] : null;
        return wrapEdgeVideoUrl(resolveMediaSrc(
          proj.finalDriveId || proj.cloudSync?.finalDriveId || clip0?.driveId,
          proj.finalVideoUrl || proj.finalSrc || proj.cloudSync?.finalStreamUrl || clip0?.streamUrl,
          'stream'
        ));
      };

      const resolveProjectPreviewSrc = (proj) => {
        if (!proj) return '';
        const previewDirect = safeHref(proj.previewVideoUrl || proj.previewStreamUrl || proj.cloudSync?.previewStreamUrl || '');
        if (previewDirect) return wrapEdgeVideoUrl(previewDirect);
        const pDriveId = String(proj.previewDriveId || proj.cloudSync?.previewDriveId || '').trim();
        return pDriveId ? resolveStreamHostUrl(\`/api/media/gdrive-stream/\${encodeURIComponent(pDriveId)}\`) : '';
      };

      const resolveOriginalDownloadInfo = (proj) => {
        if (!proj) return { href: '', filename: 'original.mp4' };
        const cleanTitle = String(proj.title || proj.id || 'original')
          .replace(/[\\/:*?"<>|\\r\\n]+/g, '_')
          .slice(0, 60)
          .trim() || 'original';
        const filename = cleanTitle.endsWith('.mp4') ? cleanTitle : \`\${cleanTitle}.mp4\`;
        const clip0 = Array.isArray(proj.mergedClips) && proj.mergedClips.length ? proj.mergedClips[0] : null;
        const driveId = String(proj.finalDriveId || proj.cloudSync?.finalDriveId || clip0?.driveId || '').trim();
        if (driveId) {
          return {
            href: \`/api/media/gdrive-stream/\${encodeURIComponent(driveId)}?download=1&filename=\${encodeURIComponent(filename)}\`,
            filename
          };
        }
        const rawDirect = resolveMediaSrc('', proj.finalVideoUrl || proj.finalSrc || proj.cloudSync?.finalStreamUrl || clip0?.streamUrl, 'stream');
        if (/^https:\/\/(?:[a-z0-9-]+\.)?solostack-workbench\.pages\.dev\/.+\.(?:mp4|mov|webm|m4v)(?:$|\?)/i.test(rawDirect)) {
          return {
            href: \`/api/media/edge-video?url=\${encodeURIComponent(rawDirect)}&download=1&filename=\${encodeURIComponent(filename)}\`,
            filename
          };
        }
        return { href: rawDirect || resolveDriveOriginalUrl(proj), filename };
      };`;

const UI_HOVER_SCHEDULE_ANCHOR = `        function schedule(cardEl) {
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
        }`;

const UI_HOVER_SCHEDULE_REPLACEMENT = `        function schedule() {
          // Pure cover placeholder wall: never spawn hidden/hover <video> streams on the list grid
          teardown();
        }`;

const UI_SINGLE_STAGE_ANCHOR = `        const activeFinalSrc = activeClip ? (resolveMediaSrc(activeClip.driveId, activeClip.streamUrl, 'stream') || finalSrc) : finalSrc;`;

const UI_SINGLE_STAGE_REPLACEMENT = `        const activeFinalSrc = activeClip ? (wrapEdgeVideoUrl(resolveMediaSrc(activeClip.driveId, activeClip.streamUrl, 'stream')) || finalSrc) : finalSrc;
        const previewSrc = safeClipIdx === 0 ? resolveProjectPreviewSrc(current) : '';
        const hasPreviewTrack = Boolean(previewSrc && previewSrc !== activeFinalSrc);
        const usePreviewTrack = hasPreviewTrack && state.playQuality !== 'original';
        const activePlaySrc = usePreviewTrack ? previewSrc : activeFinalSrc;
        const activeCoverPoster = resolveProjectCoverSrc(current);
        const originalDownload = resolveOriginalDownloadInfo(current);`;

const UI_SINGLE_VIDEO_ANCHOR = `        if (mode === 'single') {
          stageMediaHtml = \`<div class="lb-single-stage">
            \${activeFinalSrc
              ? \`<video id="vid-final" controls playsinline preload="auto" src="\${esc(activeFinalSrc)}"></video>\`
              : \`<div class="video-empty"><span>成片尚未同步云端</span></div>\`}
          </div>\`;`;

const UI_SINGLE_VIDEO_REPLACEMENT = `        if (mode === 'single') {
          stageMediaHtml = \`<div class="lb-single-stage">
            \${activePlaySrc
              ? \`<video id="vid-final" controls playsinline preload="metadata" \${activeCoverPoster ? \`poster="\${esc(activeCoverPoster)}"\` : ''} src="\${esc(activePlaySrc)}"></video>
                 <div class="lb-video-loader" id="lb-video-loader" aria-live="polite">
                   <div class="lb-video-spinner"></div>
                   <span id="lb-video-loader-text">\${usePreviewTrack ? '流畅审片首帧加载中...' : '边缘加速流首帧加载中...'}</span>
                 </div>\`
              : \`<div class="video-empty"><span>成片尚未同步云端</span></div>\`}
          </div>\`;`;

const UI_TOP_BADGE_ANCHOR = `              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span class="badge badge-green" id="vid-single-aspect" \${mode === 'single' ? '' : 'hidden'}>\${aspect === '16:9' ? '16:9 横屏·完整适配' : '9:16 竖屏'}</span>`;

const UI_TOP_BADGE_REPLACEMENT = `              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span class="lb-buffer-pill" id="lb-buffer-pill">\${usePreviewTrack ? '⚡ 流畅审片流' : '⚡ 边缘缓存原流'}</span>
                <span class="badge badge-green" id="vid-single-aspect" \${mode === 'single' ? '' : 'hidden'}>\${aspect === '16:9' ? '16:9 横屏·完整适配' : '9:16 竖屏'}</span>`;

const UI_STAGE_CONTROLS_ANCHOR = `                \${driveOriginUrl ? \`<a class="lb-dark-btn" id="lb-gdrive-origin-link" href="\${esc(driveOriginUrl)}" target="_blank" rel="noopener">☁️ 打开 Google Drive 原画</a>\` : ''}`;

const UI_STAGE_CONTROLS_REPLACEMENT = `                \${hasPreviewTrack ? \`<button type="button" class="lb-dark-btn\${usePreviewTrack ? ' active' : ''}" id="lb-quality-toggle-btn" title="切换轻量化流畅审片流或原画直看">\${usePreviewTrack ? '⚡ 流畅审片（点切原画）' : '🎞 原画直看（点切流畅）'}</button>\` : ''}
                \${originalDownload.href ? \`<a class="lb-dark-btn lb-download-btn" id="lb-original-download-link" href="\${esc(originalDownload.href)}" download="\${esc(originalDownload.filename)}">⬇ 原片无损下载</a>\` : ''}
                \${driveOriginUrl ? \`<a class="lb-dark-btn" id="lb-gdrive-origin-link" href="\${esc(driveOriginUrl)}" target="_blank" rel="noopener">☁️ Drive 原画</a>\` : ''}`;

const UI_POST_RENDER_ANCHOR = `        applyPlaybackPrefsToLightbox();`;

const UI_POST_RENDER_REPLACEMENT = `        applyPlaybackPrefsToLightbox();
        (() => {
          const modal = document.getElementById('review-lightbox-modal');
          const allVids = modal ? [...modal.querySelectorAll('video')] : [];
          // Single-instance mutual exclusion when not in synchronized compare mode
          allVids.forEach(v => {
            v.addEventListener('play', () => {
              if (state.playerMode === 'single') {
                document.querySelectorAll('video').forEach(other => {
                  if (other !== v && !other.paused) {
                    try { other.pause(); } catch {}
                  }
                });
              }
            });
          });
          const vid = document.getElementById('vid-final');
          const loader = document.getElementById('lb-video-loader');
          const loaderTxt = document.getElementById('lb-video-loader-text');
          const bufPill = document.getElementById('lb-buffer-pill');
          if (!vid) return;
          const trackLabel = usePreviewTrack ? '⚡ 流畅审片流' : '⚡ 边缘缓存原流';
          const getBufPct = () => {
            try {
              if (!vid.duration || !Number.isFinite(vid.duration) || !vid.buffered || !vid.buffered.length) return 0;
              const end = vid.buffered.end(vid.buffered.length - 1);
              return Math.min(100, Math.max(0, Math.round((end / vid.duration) * 100)));
            } catch { return 0; }
          };
          const updateBuf = (extra = '') => {
            const pct = getBufPct();
            if (bufPill) {
              bufPill.textContent = pct > 0 ? \`\${trackLabel} · 已缓冲 \${pct}%\${extra}\` : \`\${trackLabel}\${extra}\`;
            }
          };
          const hideLoader = () => { if (loader) loader.classList.add('is-hidden'); updateBuf(); };
          const showLoader = (msg) => {
            if (loaderTxt && msg) loaderTxt.textContent = msg;
            if (loader) loader.classList.remove('is-hidden');
          };
          vid.addEventListener('loadedmetadata', () => { updateBuf(); if (vid.readyState >= 2) hideLoader(); });
          vid.addEventListener('loadeddata', hideLoader);
          vid.addEventListener('canplay', hideLoader);
          vid.addEventListener('playing', hideLoader);
          vid.addEventListener('progress', () => updateBuf());
          vid.addEventListener('waiting', () => {
            const pct = getBufPct();
            showLoader(pct > 0 ? \`缓冲中 \${pct}%...\` : '正在缓冲视频分片...');
            updateBuf(' · 缓冲中');
          });
          vid.addEventListener('stalled', () => {
            showLoader('网络波动，正在边缘重试缓冲...');
            updateBuf(' · 重试中');
          });
          vid.addEventListener('error', () => {
            showLoader('视频流加载受阻，可点击下方原片无损下载或重试');
          });
          if (vid.readyState >= 2) hideLoader();
        })();`;

const UI_QUALITY_CLICK_ANCHOR = `        if (ev.target.closest('#lb-loop-btn')) {`;

const UI_QUALITY_CLICK_REPLACEMENT = `        if (ev.target.closest('#lb-quality-toggle-btn')) {
          const curVid = document.getElementById('vid-final');
          const resumeTime = Number(curVid?.currentTime || 0);
          const wasPlaying = Boolean(curVid && !curVid.paused);
          state.playQuality = state.playQuality === 'original' ? 'preview' : 'original';
          releaseLightboxVideos();
          renderLightbox();
          const nextVid = document.getElementById('vid-final');
          if (nextVid && resumeTime > 0.2) {
            nextVid.addEventListener('loadedmetadata', () => {
              try { nextVid.currentTime = Math.min(resumeTime, Math.max(0, (nextVid.duration || resumeTime) - 0.5)); } catch {}
              if (wasPlaying) nextVid.play().catch(() => {});
            }, { once: true });
          } else if (nextVid && wasPlaying) {
            nextVid.play().catch(() => {});
          }
          return;
        }
        if (ev.target.closest('#lb-loop-btn')) {`;

/**
 * Patch Studio V2 unified HTML for zero-hover-video cover wall, preload="metadata",
 * single-instance playback mutual exclusion, loading/buffering HUD, and dual-track
 * preview + original lossless download.
 */
export function patchStudioUnifiedPlaybackHtml(rawHtml) {
  const html = String(rawHtml || '');
  if (html.includes(STUDIO_UI_PLAYBACK_PATCH_MARKER)) {
    return html;
  }
  const steps = [
    ['stage CSS', UI_STAGE_CSS_ANCHOR, UI_STAGE_CSS_REPLACEMENT],
    ['resolveProjectVideoSrc helpers', UI_RESOLVE_VIDEO_ANCHOR, UI_RESOLVE_VIDEO_REPLACEMENT],
    ['hoverPreview pure cover wall', UI_HOVER_SCHEDULE_ANCHOR, UI_HOVER_SCHEDULE_REPLACEMENT],
    ['dual-track activePlaySrc', UI_SINGLE_STAGE_ANCHOR, UI_SINGLE_STAGE_REPLACEMENT],
    ['single stage preload=metadata + loader', UI_SINGLE_VIDEO_ANCHOR, UI_SINGLE_VIDEO_REPLACEMENT],
    ['top buffer pill', UI_TOP_BADGE_ANCHOR, UI_TOP_BADGE_REPLACEMENT],
    ['original lossless download button', UI_STAGE_CONTROLS_ANCHOR, UI_STAGE_CONTROLS_REPLACEMENT],
    ['post-render video lifecycle', UI_POST_RENDER_ANCHOR, UI_POST_RENDER_REPLACEMENT],
    ['quality toggle click handler', UI_QUALITY_CLICK_ANCHOR, UI_QUALITY_CLICK_REPLACEMENT]
  ];
  let out = html;
  for (const [label, target, replacement] of steps) {
    const idx = out.indexOf(target);
    if (idx === -1) {
      throw new Error(`patchStudioUnifiedPlaybackHtml: missing anchor [${label}]`);
    }
    out = out.slice(0, idx) + replacement + out.slice(idx + target.length);
  }
  return out;
}

// === Studio V2 Dual-Track Preview Schema Anchors (Worker backend) ===

const SANITIZE_DRIVE_IDS_OLD = `  const finalDriveId = studioV2TrimStr(rawCs.finalDriveId || raw.finalDriveId || exCs.finalDriveId || existing?.finalDriveId, 120);
  const coverDriveId = studioV2TrimStr(rawCs.coverDriveId || raw.coverDriveId || exCs.coverDriveId || existing?.coverDriveId, 120);`;

const SANITIZE_DRIVE_IDS_NEW = `  const finalDriveId = studioV2TrimStr(rawCs.finalDriveId || raw.finalDriveId || exCs.finalDriveId || existing?.finalDriveId, 120);
  const previewDriveId = studioV2TrimStr(rawCs.previewDriveId || raw.previewDriveId || exCs.previewDriveId || existing?.previewDriveId, 120);
  const coverDriveId = studioV2TrimStr(rawCs.coverDriveId || raw.coverDriveId || exCs.coverDriveId || existing?.coverDriveId, 120);`;

const SANITIZE_STREAMS_OLD = `  const finalStreamUrl = studioV2SafeUrl(rawCs.finalStreamUrl || raw.finalStreamUrl || raw.finalVideoUrl)
    || (finalDriveId ? \`/api/media/gdrive-stream/\${encodeURIComponent(finalDriveId)}\` : '')
    || exCs.finalStreamUrl || '';`;

const SANITIZE_STREAMS_NEW = `  const finalStreamUrl = studioV2SafeUrl(rawCs.finalStreamUrl || raw.finalStreamUrl || raw.finalVideoUrl)
    || (finalDriveId ? \`/api/media/gdrive-stream/\${encodeURIComponent(finalDriveId)}\` : '')
    || exCs.finalStreamUrl || '';
  const previewStreamUrl = studioV2SafeUrl(rawCs.previewStreamUrl || raw.previewStreamUrl || raw.previewVideoUrl)
    || (previewDriveId ? \`/api/media/gdrive-stream/\${encodeURIComponent(previewDriveId)}\` : '')
    || exCs.previewStreamUrl || '';`;

const SANITIZE_RETURN_OLD = `      finalDriveId,
      finalStreamUrl,
      coverDriveId,
      coverStreamUrl,
      storyboardDriveId,
      storyboardStreamUrl,
      error: rawCs.error ? studioV2TrimStr(rawCs.error, 200) : null
    },
    originalDriveId,
    finalDriveId,
    coverDriveId,
    storyboardDriveId,
    originalVideoUrl: originalStreamUrl,
    finalVideoUrl: finalStreamUrl,`;

const SANITIZE_RETURN_NEW = `      finalDriveId,
      finalStreamUrl,
      previewDriveId,
      previewStreamUrl,
      coverDriveId,
      coverStreamUrl,
      storyboardDriveId,
      storyboardStreamUrl,
      error: rawCs.error ? studioV2TrimStr(rawCs.error, 200) : null
    },
    originalDriveId,
    finalDriveId,
    previewDriveId,
    coverDriveId,
    storyboardDriveId,
    originalVideoUrl: originalStreamUrl,
    finalVideoUrl: finalStreamUrl,
    previewVideoUrl: previewStreamUrl,
    previewStreamUrl,`;

const UPLOAD_MERGE_REQ_OLD = `    const reqCoverUrlInput = studioV2SafeUrl(
      body?.cloudSync?.coverStreamUrl || body?.coverStreamUrl || body?.coverUrl || ''
    );`;

const UPLOAD_MERGE_REQ_NEW = `    const reqCoverUrlInput = studioV2SafeUrl(
      body?.cloudSync?.coverStreamUrl || body?.coverStreamUrl || body?.coverUrl || ''
    );
    const reqPreviewDriveId = studioV2TrimStr(
      body?.previewDriveId || body?.cloudSync?.previewDriveId || '',
      120
    );
    const reqPreviewUrlInput = studioV2SafeUrl(
      body?.cloudSync?.previewStreamUrl || body?.previewStreamUrl || body?.previewVideoUrl || ''
    );`;

const UPLOAD_MERGE_MEDIA_UPD_OLD = `    const hasMediaUpdateForExisting = Boolean(
      existing && existingBaseClips.length && (reqCoverDriveId || reqCoverUrlInput || reqFinalStreamUrlInput)
    );`;

const UPLOAD_MERGE_MEDIA_UPD_NEW = `    const hasMediaUpdateForExisting = Boolean(
      existing && existingBaseClips.length && (reqCoverDriveId || reqCoverUrlInput || reqFinalStreamUrlInput || reqPreviewDriveId || reqPreviewUrlInput)
    );`;

const UPLOAD_MERGE_SANITIZE_OLD = `      finalDriveId,
      finalVideoUrl: finalStreamUrl,
      finalStreamUrl,
      coverDriveId,
      coverUrl: coverStreamUrl,
      coverStreamUrl,
      cloudSync: {
        ...(existing?.cloudSync || {}),
        finalDriveId,
        finalStreamUrl,
        ...(coverDriveId ? { coverDriveId } : {}),
        coverStreamUrl,
        syncedAt: nowIso
      },`;

const UPLOAD_MERGE_SANITIZE_NEW = `      finalDriveId,
      finalVideoUrl: finalStreamUrl,
      finalStreamUrl,
      ...(reqPreviewDriveId || existing?.previewDriveId ? { previewDriveId: reqPreviewDriveId || existing?.previewDriveId } : {}),
      ...((reqPreviewUrlInput || (reqPreviewDriveId ? \`/api/media/gdrive-stream/\${encodeURIComponent(reqPreviewDriveId)}\` : '') || existing?.previewVideoUrl || existing?.cloudSync?.previewStreamUrl)
        ? {
            previewVideoUrl: reqPreviewUrlInput || (reqPreviewDriveId ? \`/api/media/gdrive-stream/\${encodeURIComponent(reqPreviewDriveId)}\` : '') || existing?.previewVideoUrl || existing?.cloudSync?.previewStreamUrl,
            previewStreamUrl: reqPreviewUrlInput || (reqPreviewDriveId ? \`/api/media/gdrive-stream/\${encodeURIComponent(reqPreviewDriveId)}\` : '') || existing?.previewVideoUrl || existing?.cloudSync?.previewStreamUrl
          }
        : {}),
      coverDriveId,
      coverUrl: coverStreamUrl,
      coverStreamUrl,
      cloudSync: {
        ...(existing?.cloudSync || {}),
        finalDriveId,
        finalStreamUrl,
        ...(reqPreviewDriveId || existing?.cloudSync?.previewDriveId ? { previewDriveId: reqPreviewDriveId || existing?.cloudSync?.previewDriveId } : {}),
        ...((reqPreviewUrlInput || (reqPreviewDriveId ? \`/api/media/gdrive-stream/\${encodeURIComponent(reqPreviewDriveId)}\` : '') || existing?.cloudSync?.previewStreamUrl)
          ? { previewStreamUrl: reqPreviewUrlInput || (reqPreviewDriveId ? \`/api/media/gdrive-stream/\${encodeURIComponent(reqPreviewDriveId)}\` : '') || existing?.cloudSync?.previewStreamUrl }
          : {}),
        ...(coverDriveId ? { coverDriveId } : {}),
        coverStreamUrl,
        syncedAt: nowIso
      },`;

const WORKER_EDGE_VIDEO_FN = `async function handleEdgeVideoProxy(request, env = null, ctx = null) {
  ${EDGE_VIDEO_206_PATCH_MARKER}
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const reqUrl = new URL(request.url);
  const rawTarget = (reqUrl.searchParams.get('url') || '').trim();
  let targetUrl;
  try {
    targetUrl = new URL(rawTarget);
  } catch {
    return new Response('Forbidden edge-video url', { status: 403 });
  }
  const host = targetUrl.hostname.toLowerCase();
  const hostOk = targetUrl.protocol === 'https:' && (
    host === 'solostack-workbench.pages.dev' ||
    host.endsWith('.solostack-workbench.pages.dev') ||
    host === 'suishouji.wang' ||
    host === 'work.suishouji.wang'
  );
  if (!hostOk || !/\\.(?:mp4|mov|webm|m4v)$/i.test(targetUrl.pathname)) {
    return new Response('Forbidden edge-video url', { status: 403 });
  }

  const BLOCK_SIZE = 4 * 1024 * 1024;
  const MAX_CACHE_BYTES = 32 * 1024 * 1024;
  const isDownload = reqUrl.searchParams.get('download') === '1' || reqUrl.searchParams.get('dl') === '1';
  const downloadFilename = reqUrl.searchParams.get('filename') || targetUrl.pathname.split('/').pop() || 'video.mp4';
  const edgeCache = env?.EDGE_CACHE || (typeof caches !== 'undefined' && caches?.default ? caches.default : null);
  const cKey = new Request(\`https://suishouji.wang/__ssj_edge_video/v1?u=\${encodeURIComponent(targetUrl.href)}\`, { method: 'GET' });
  const scheduleBg = (p) => {
    const safe = Promise.resolve(p).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(safe);
  };
  const normalizeMime = (rawCt) => {
    const c = String(rawCt || '').toLowerCase().split(';')[0].trim();
    return (!c || c === 'application/octet-stream' || c === 'application/binary') ? 'video/mp4' : c;
  };
  const buildDisp = (rawName) => {
    const clean = String(rawName || '').replace(/[\\r\\n"\\\\]/g, '').replace(/[\\/:*?<>|]+/g, '_').trim() || 'video.mp4';
    const fname = /\\.[a-z0-9]{2,5}$/i.test(clean) ? clean : \`\${clean}.mp4\`;
    const ascii = fname.replace(/[^\\x20-\\x7e]/g, '_').replace(/_{2,}/g, '_') || 'video.mp4';
    return \`attachment; filename="\${ascii}"; filename*=UTF-8''\${encodeURIComponent(fname)}\`;
  };
  const mkHeaders = ({ ct, length, start, end, totalBytes, etag, cacheState }) => {
    const h = new Headers({
      'content-type': ct || 'video/mp4',
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
      'etag': etag || \`W/"edgevid-\${totalBytes || 0}"\`,
      'x-ssj-edge-cache': cacheState || 'MISS',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'Content-Range, Content-Length, Accept-Ranges, ETag, X-SSJ-Edge-Cache'
    });
    if (Number.isFinite(length) && length >= 0) h.set('content-length', String(length));
    if (Number.isFinite(start) && Number.isFinite(end) && totalBytes > 0) {
      h.set('content-range', \`bytes \${start}-\${end}/\${totalBytes}\`);
    }
    if (isDownload) h.set('content-disposition', buildDisp(downloadFilename));
    return h;
  };

  const cachedRes = edgeCache ? await edgeCache.match(cKey).catch(() => null) : null;
  const cacheHit = Boolean(cachedRes && cachedRes.status === 200);
  if (request.method === 'HEAD' && cacheHit) {
    const totalBytes = Number(cachedRes.headers.get('content-length') || 0);
    return new Response(null, {
      status: 200,
      headers: mkHeaders({
        ct: normalizeMime(cachedRes.headers.get('content-type')),
        length: totalBytes || undefined,
        totalBytes,
        etag: cachedRes.headers.get('etag') || '',
        cacheState: 'HIT-META'
      })
    });
  }

  let fullBuf = null;
  let ct = 'video/mp4';
  let etag = '';
  if (cacheHit) {
    ct = normalizeMime(cachedRes.headers.get('content-type'));
    etag = cachedRes.headers.get('etag') || '';
    if (isDownload && !request.headers.get('range')) {
      const totalBytes = Number(cachedRes.headers.get('content-length') || 0);
      return new Response(cachedRes.body, {
        status: 200,
        headers: mkHeaders({ ct, length: totalBytes || undefined, totalBytes, etag, cacheState: 'HIT-DOWNLOAD' })
      });
    }
    fullBuf = new Uint8Array(await cachedRes.arrayBuffer());
  } else {
    const up = await fetch(targetUrl.href, {
      method: 'GET',
      headers: { 'user-agent': 'Mozilla/5.0' },
      redirect: 'follow'
    }).catch(() => null);
    if (!up || !up.ok) {
      return response({ error: 'UPSTREAM_UNAVAILABLE', message: '视频源拉取失败' }, 502);
    }
    ct = normalizeMime(up.headers.get('content-type'));
    const clHeader = Number(up.headers.get('content-length') || 0);
    if (clHeader > MAX_CACHE_BYTES) {
      return new Response(request.method === 'HEAD' ? null : up.body, {
        status: up.status,
        headers: mkHeaders({ ct, length: clHeader, totalBytes: clHeader, etag: up.headers.get('etag') || '', cacheState: 'BYPASS-LARGE' })
      });
    }
    fullBuf = new Uint8Array(await up.arrayBuffer());
    const totalBytes = fullBuf.byteLength;
    etag = (up.headers.get('etag') || '').trim() || \`W/"edgevid-\${totalBytes}"\`;
    if (edgeCache && totalBytes > 0 && totalBytes <= MAX_CACHE_BYTES) {
      scheduleBg(edgeCache.put(cKey, new Response(fullBuf.slice(0), {
        status: 200,
        headers: {
          'content-type': ct,
          'content-length': String(totalBytes),
          'cache-control': 'public, max-age=604800, immutable',
          'etag': etag
        }
      })));
    }
  }

  const totalBytes = fullBuf.byteLength;
  if (!etag) etag = \`W/"edgevid-\${totalBytes}"\`;
  if (request.method === 'HEAD') {
    return new Response(null, {
      status: 200,
      headers: mkHeaders({ ct, length: totalBytes, totalBytes, etag, cacheState: cacheHit ? 'HIT-META' : 'MISS-CACHED' })
    });
  }

  const rawRange = request.headers.get('range');
  if (!rawRange) {
    return new Response(fullBuf, {
      status: 200,
      headers: mkHeaders({ ct, length: totalBytes, totalBytes, etag, cacheState: cacheHit ? (isDownload ? 'HIT-DOWNLOAD' : 'HIT') : 'MISS-CACHED' })
    });
  }
  const t = rawRange.trim();
  if (!/^bytes=/i.test(t) || t.includes(',')) {
    return new Response(null, { status: 416, headers: { 'content-range': \`bytes */\${totalBytes}\`, 'accept-ranges': 'bytes' } });
  }
  const sp = t.slice(6).trim();
  let start = 0;
  let end = totalBytes - 1;
  const om = /^(\\d+)-$/.exec(sp);
  const cm = /^(\\d+)-(\\d+)$/.exec(sp);
  const sm = /^-(\\d+)$/.exec(sp);
  if (om) {
    start = Number(om[1]);
    if (start >= totalBytes) {
      return new Response(null, { status: 416, headers: { 'content-range': \`bytes */\${totalBytes}\`, 'accept-ranges': 'bytes' } });
    }
    end = Math.min(totalBytes - 1, start + BLOCK_SIZE - 1);
  } else if (cm) {
    start = Number(cm[1]);
    end = Math.min(totalBytes - 1, Number(cm[2]));
    if (start >= totalBytes || end < start) {
      return new Response(null, { status: 416, headers: { 'content-range': \`bytes */\${totalBytes}\`, 'accept-ranges': 'bytes' } });
    }
  } else if (sm) {
    const len = Math.min(totalBytes, Number(sm[1]));
    start = Math.max(0, totalBytes - len);
    end = totalBytes - 1;
  } else {
    return new Response(null, { status: 416, headers: { 'content-range': \`bytes */\${totalBytes}\`, 'accept-ranges': 'bytes' } });
  }

  const slice = fullBuf.subarray(start, end + 1);
  return new Response(slice, {
    status: 206,
    headers: mkHeaders({
      ct,
      length: slice.byteLength,
      start,
      end,
      totalBytes,
      etag,
      cacheState: cacheHit ? 'HIT' : 'MISS-CACHED'
    })
  });
}

`;

/**
 * Patch live Cloudflare Worker v208 source code to v209:
 * 1. Upgrade handleGdriveStream with 4MB aligned Cloudflare Cache API blocks, lookahead prefetch,
 *    ETag/206/416 compliance, HEAD metadata cache, and ?download=1 lossless streaming; pass ctx at call sites.
 * 2. Add /api/media/edge-video true HTTP 206 + Cache API proxy for pages.dev static MP4s.
 * 3. Add dual-track previewDriveId/previewVideoUrl support to studioV2SanitizeProject and /upload-merge.
 * 4. Patch all 4 studio entry HTML bundles (/index.html, /studio-unified.html, /console.html, /admin.html).
 * Strictly anchor-checked and idempotent.
 */
export function patchLiveWorkerVideoPlayback(sourceCode) {
  let out = String(sourceCode || '');
  if (!out.includes(VIDEO_PLAYBACK_ACCEL_PATCH_MARKER)) {
    // 1. Replace handleGdriveStream function
    const fnStart = out.indexOf(WORKER_GDRIVE_STREAM_OLD_START);
    if (fnStart === -1) {
      throw new Error('patchLiveWorkerVideoPlayback: missing handleGdriveStream start anchor');
    }
    const fnEnd = out.indexOf(WORKER_GDRIVE_STREAM_NEXT_FN, fnStart);
    if (fnEnd === -1) {
      throw new Error('patchLiveWorkerVideoPlayback: missing handleGdriveThumb anchor after handleGdriveStream');
    }
    out = out.slice(0, fnStart) + WORKER_GDRIVE_STREAM_NEW + '\n' + out.slice(fnEnd);

    // 2. Pass ctx to top-level /api/media/gdrive-stream/ call site
    const callSite1 = "if(url.pathname.startsWith('/api/media/gdrive-stream/')) return handleGdriveStream(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-stream/'.length)), env);";
    const callSite1New = "if(url.pathname.startsWith('/api/media/gdrive-stream/')) return handleGdriveStream(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-stream/'.length)), env, ctx);";
    if (!out.includes(callSite1)) {
      throw new Error('patchLiveWorkerVideoPlayback: missing top-level /api/media/gdrive-stream/ call site');
    }
    out = out.replace(callSite1, callSite1New);

    // 3. Patch studioV2SanitizeProject & /upload-merge for dual-track preview fields (if present in Worker)
    if (out.includes('function studioV2SanitizeProject')) {
      const schemaSteps = [
        ['sanitize driveIds', SANITIZE_DRIVE_IDS_OLD, SANITIZE_DRIVE_IDS_NEW],
        ['sanitize streams', SANITIZE_STREAMS_OLD, SANITIZE_STREAMS_NEW],
        ['sanitize return', SANITIZE_RETURN_OLD, SANITIZE_RETURN_NEW],
        ['upload-merge req preview', UPLOAD_MERGE_REQ_OLD, UPLOAD_MERGE_REQ_NEW],
        ['upload-merge hasMediaUpdate', UPLOAD_MERGE_MEDIA_UPD_OLD, UPLOAD_MERGE_MEDIA_UPD_NEW],
        ['upload-merge sanitize media', UPLOAD_MERGE_SANITIZE_OLD, UPLOAD_MERGE_SANITIZE_NEW]
      ];
      for (const [label, target, replacement] of schemaSteps) {
        const idx = out.indexOf(target);
        if (idx === -1) {
          throw new Error(`patchLiveWorkerVideoPlayback: missing schema anchor [${label}]`);
        }
        out = out.slice(0, idx) + replacement + out.slice(idx + target.length);
      }
    }
  }

  // 3b. Add /api/media/edge-video true 206 proxy for pages.dev MP4s (idempotent on v208 or v209)
  if (!out.includes(EDGE_VIDEO_206_PATCH_MARKER)) {
    const thumbAnchor = '\nasync function handleGdriveThumb(';
    const thumbIdx = out.indexOf(thumbAnchor);
    if (thumbIdx === -1) {
      throw new Error('patchLiveWorkerVideoPlayback: missing handleGdriveThumb anchor for edge-video');
    }
    out = out.slice(0, thumbIdx) + '\n' + WORKER_EDGE_VIDEO_FN + out.slice(thumbIdx);

    const routeAnchor = "if(url.pathname.startsWith('/api/media/gdrive-stream/')) return handleGdriveStream(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-stream/'.length)), env, ctx);";
    const routeReplacement = routeAnchor + "\n  if(url.pathname === '/api/media/edge-video') return handleEdgeVideoProxy(request, env, ctx);";
    if (!out.includes(routeAnchor)) {
      throw new Error('patchLiveWorkerVideoPlayback: missing gdrive-stream route anchor for edge-video');
    }
    out = out.replace(routeAnchor, routeReplacement);
  }

  // 3c. Upgrade handleGdriveThumb to fast JPEG w400 default + Cloudflare Cache API (avoids 2MB PNG head-of-line blocking)
  if (!out.includes(THUMB_EDGE_CACHE_PATCH_MARKER)) {
    const oldThumbStart = 'async function handleGdriveThumb(request, driveId) {';
    const oldThumbEnd = '\nconst COVER_PROXY_HOST_SUFFIXES = [';
    const ts = out.indexOf(oldThumbStart);
    const te = out.indexOf(oldThumbEnd, ts);
    if (ts !== -1 && te !== -1) {
      const newThumbFn = `async function handleGdriveThumb(request, driveId, ctx = null) {
  ${THUMB_EDGE_CACHE_PATCH_MARKER}
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (!GDRIVE_ID_RE.test(driveId)) {
    return new Response('Invalid Drive ID', { status: 400 });
  }
  const reqUrl = new URL(request.url);
  const rawSz = String(reqUrl.searchParams.get('sz') || 'w400').trim();
  const sz = /^w(?:320|400|480|600|800)$/.test(rawSz) ? rawSz : 'w400';
  const edgeCache = (typeof caches !== 'undefined' && caches?.default) ? caches.default : null;
  const cKey = new Request(\`https://suishouji.wang/__ssj_gdrive_thumb/v2/\${encodeURIComponent(driveId)}?sz=\${sz}\`, { method: 'GET' });
  if (edgeCache) {
    const hit = await edgeCache.match(cKey).catch(() => null);
    if (hit && hit.status === 200) {
      const h = new Headers(hit.headers);
      h.set('x-ssj-edge-cache', 'HIT');
      return new Response(request.method === 'HEAD' ? null : hit.body, { status: 200, headers: h });
    }
  }
  const target = \`https://drive.google.com/thumbnail?id=\${encodeURIComponent(driveId)}&sz=\${sz}\`;
  let upstream;
  try {
    upstream = await fetch(target, {
      method: 'GET',
      headers: { 'user-agent': 'Mozilla/5.0' },
      redirect: 'follow',
      cf: { cacheEverything: true, cacheTtl: 604800 }
    });
  } catch {
    return new Response(null, { status: 502 });
  }
  const ct = (upstream.headers.get('content-type') || '').toLowerCase();
  if (!upstream.ok || !ct.startsWith('image/')) {
    return new Response(null, { status: 502 });
  }
  const outHeaders = new Headers({
    'content-type': ct,
    'cache-control': 'public, max-age=604800, immutable',
    'x-ssj-edge-cache': 'MISS-CACHED',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'access-control-allow-origin': '*'
  });
  const cl = upstream.headers.get('content-length');
  if (cl) outHeaders.set('content-length', cl);
  if (edgeCache && upstream.body && typeof upstream.body.tee === 'function') {
    const [brClient, brCache] = upstream.body.tee();
    const putP = edgeCache.put(cKey, new Response(brCache, { status: 200, headers: outHeaders })).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(putP);
    return new Response(request.method === 'HEAD' ? null : brClient, { status: 200, headers: outHeaders });
  }
  return new Response(request.method === 'HEAD' ? null : upstream.body, { status: 200, headers: outHeaders });
}\n`;
      out = out.slice(0, ts) + newThumbFn + out.slice(te);
      out = out.replace(
        "if(url.pathname.startsWith('/api/media/gdrive-thumb/')) return handleGdriveThumb(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-thumb/'.length)));",
        "if(url.pathname.startsWith('/api/media/gdrive-thumb/')) return handleGdriveThumb(request, decodeURIComponent(url.pathname.slice('/api/media/gdrive-thumb/'.length)), ctx);"
      );
    }
  }

  // 4. Patch all 4 studio entry HTML bundles in the embedded static files object (if present)
  const studioKeys = ['/index.html', '/studio-unified.html', '/console.html', '/admin.html'];
  for (const key of studioKeys) {
    const marker = `"${key}":{"body":`;
    const startPos = out.indexOf(marker);
    if (startPos === -1) continue;
    const bodyJsonStart = startPos + marker.length;
    const typePos = out.indexOf(',"type":', bodyJsonStart);
    if (typePos === -1) continue;
    const rawBodyJson = out.slice(bodyJsonStart, typePos);
    let htmlStr;
    try {
      htmlStr = JSON.parse(rawBodyJson);
    } catch {
      continue;
    }
    if (typeof htmlStr === 'string' && htmlStr.includes('lb-single-stage') && !htmlStr.includes(STUDIO_UI_PLAYBACK_PATCH_MARKER)) {
      const patchedHtml = patchStudioUnifiedPlaybackHtml(htmlStr);
      const patchedJson = JSON.stringify(patchedHtml);
      out = out.slice(0, bodyJsonStart) + patchedJson + out.slice(typePos);
    }
  }

  return out;
}
