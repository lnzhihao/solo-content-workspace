/**
 * Studio V2 upload-merge in-place media overwrite fix (v208 / #54).
 *
 * Fixes the bug where POST /api/studio-v2/upload-merge updating an existing
 * projectId spread `...(existing || {})` and `...(existing?.cloudSync || {})`
 * without overriding `coverUrl` / `cloudSync.coverStreamUrl` / `finalVideoUrl`
 * / `cloudSync.finalStreamUrl` (and gave `existing.finalDriveId` precedence over
 * `primaryClip.driveId` and ignored `videoDriveId`).
 */

export const STUDIO_V2_UPLOAD_MERGE_PATCH_MARKER = '/* === STUDIO_V2_UPLOAD_MERGE_MEDIA_FIX_V208 === */';

function defaultTrimStr(value, maxLen = 200) {
  return String(value ?? '').trim().slice(0, maxLen);
}

function defaultSafeUrl(value) {
  const s = String(value ?? '').trim();
  if (!s) return '';
  if (s.startsWith('/')) return s;
  try {
    const u = new URL(s);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.toString() : '';
  } catch {
    return '';
  }
}

/**
 * Pure media-field resolver for POST /api/studio-v2/upload-merge.
 */
export function resolveStudioV2UploadMergeMedia({
  body = {},
  existing = null,
  mode = 'single',
  incomingClips = [],
  mergedClips = [],
  trimStr = defaultTrimStr,
  safeUrl = defaultSafeUrl
} = {}) {
  const reqVideoDriveId = trimStr(
    body?.finalDriveId || body?.videoDriveId || body?.driveId || body?.cloudSync?.finalDriveId || '',
    120
  );
  const reqFinalStreamUrlInput = safeUrl(
    body?.cloudSync?.finalStreamUrl || body?.finalStreamUrl || body?.finalVideoUrl || body?.streamUrl || ''
  );
  const reqCoverDriveId = trimStr(
    body?.coverDriveId || body?.cloudSync?.coverDriveId || '',
    120
  );
  const reqCoverUrlInput = safeUrl(
    body?.cloudSync?.coverStreamUrl || body?.coverStreamUrl || body?.coverUrl || ''
  );

  const primaryClip = (Array.isArray(mergedClips) && mergedClips[0])
    || (Array.isArray(incomingClips) && incomingClips[0])
    || null;

  const finalDriveId = trimStr(
    reqVideoDriveId || primaryClip?.driveId || existing?.finalDriveId || '',
    120
  );
  const coverDriveId = trimStr(
    reqCoverDriveId || existing?.coverDriveId || '',
    120
  );

  const defaultFinalStreamUrl = finalDriveId
    ? `/api/media/gdrive-stream/${encodeURIComponent(finalDriveId)}`
    : '';
  const existingFinalUrl = safeUrl(existing?.cloudSync?.finalStreamUrl || existing?.finalVideoUrl || '');
  const primaryClipUrl = safeUrl(primaryClip?.streamUrl || '');

  let finalStreamUrl = '';
  if (reqFinalStreamUrlInput) {
    finalStreamUrl = (
      finalDriveId &&
      reqFinalStreamUrlInput.startsWith('/api/media/gdrive-stream/') &&
      reqFinalStreamUrlInput !== defaultFinalStreamUrl &&
      (reqVideoDriveId || finalDriveId !== existing?.finalDriveId)
    )
      ? defaultFinalStreamUrl
      : reqFinalStreamUrlInput;
  } else if (
    reqVideoDriveId ||
    (mode === 'single' && Array.isArray(incomingClips) && incomingClips.length > 0) ||
    finalDriveId !== existing?.finalDriveId
  ) {
    finalStreamUrl = (primaryClip?.driveId === finalDriveId && primaryClipUrl)
      ? primaryClipUrl
      : defaultFinalStreamUrl;
  } else if (
    existingFinalUrl &&
    !(finalDriveId && existingFinalUrl.startsWith('/api/media/gdrive-stream/') && existingFinalUrl !== defaultFinalStreamUrl)
  ) {
    finalStreamUrl = existingFinalUrl;
  } else {
    finalStreamUrl = defaultFinalStreamUrl;
  }

  const defaultCoverStreamUrl = coverDriveId
    ? `/api/media/gdrive-thumb/${encodeURIComponent(coverDriveId)}`
    : '';
  const existingCoverUrl = safeUrl(existing?.cloudSync?.coverStreamUrl || existing?.coverUrl || '');

  let coverStreamUrl = '';
  if (reqCoverUrlInput) {
    coverStreamUrl = (
      reqCoverDriveId &&
      reqCoverUrlInput.startsWith('/api/media/gdrive-thumb/') &&
      reqCoverUrlInput !== defaultCoverStreamUrl
    )
      ? defaultCoverStreamUrl
      : reqCoverUrlInput;
  } else if (reqCoverDriveId) {
    coverStreamUrl = defaultCoverStreamUrl;
  } else if (
    existingCoverUrl &&
    !(coverDriveId && existingCoverUrl.startsWith('/api/media/gdrive-thumb/') && existingCoverUrl !== defaultCoverStreamUrl)
  ) {
    coverStreamUrl = existingCoverUrl;
  } else {
    coverStreamUrl = defaultCoverStreamUrl;
  }

  return {
    reqVideoDriveId,
    reqCoverDriveId,
    finalDriveId,
    finalStreamUrl,
    finalVideoUrl: finalStreamUrl,
    coverDriveId,
    coverStreamUrl,
    coverUrl: coverStreamUrl
  };
}

const OLD_UPLOAD_MERGE_CLIPS_BLOCK = `    const mode = String(body?.mode || 'single').trim().toLowerCase() === 'merge' ? 'merge' : 'single';
    const rawClipsInput = Array.isArray(body?.clips) && body.clips.length
      ? body.clips
      : (body?.driveId || body?.finalDriveId
        ? [{
            title: body?.title || '成片',
            driveId: body?.driveId || body?.finalDriveId,
            streamUrl: body?.streamUrl || body?.finalStreamUrl || '',
            durationSec: body?.durationSec || 0,
            width: body?.width || 0,
            height: body?.height || 0
          }]
        : []);
    const incomingClips = studioV2SanitizeMergedClips(rawClipsInput, []);
    if (!incomingClips.length) {
      return response({ ok: false, error: 'MISSING_CLIPS', message: '请提供至少一条包含 driveId 的成片记录' }, 400);
    }

    const state = await studioV2ReadState(env);
    const reqProjectId = studioV2TrimStr(body?.projectId || body?.targetProjectId || body?.id || '', 120);
    const existing = reqProjectId ? state.projects.find(p => p.id === reqProjectId) : null;
    const nowIso = new Date().toISOString();`;

const NEW_UPLOAD_MERGE_CLIPS_BLOCK = `    ${STUDIO_V2_UPLOAD_MERGE_PATCH_MARKER}
    const mode = String(body?.mode || 'single').trim().toLowerCase() === 'merge' ? 'merge' : 'single';
    const reqVideoDriveId = studioV2TrimStr(
      body?.finalDriveId || body?.videoDriveId || body?.driveId || body?.cloudSync?.finalDriveId || '',
      120
    );
    const reqFinalStreamUrlInput = studioV2SafeUrl(
      body?.cloudSync?.finalStreamUrl || body?.finalStreamUrl || body?.finalVideoUrl || body?.streamUrl || ''
    );
    const reqCoverDriveId = studioV2TrimStr(
      body?.coverDriveId || body?.cloudSync?.coverDriveId || '',
      120
    );
    const reqCoverUrlInput = studioV2SafeUrl(
      body?.cloudSync?.coverStreamUrl || body?.coverStreamUrl || body?.coverUrl || ''
    );
    const rawClipsInput = Array.isArray(body?.clips) && body.clips.length
      ? body.clips
      : (reqVideoDriveId
        ? [{
            title: body?.title || '成片',
            driveId: reqVideoDriveId,
            streamUrl: reqFinalStreamUrlInput || '',
            durationSec: body?.durationSec || 0,
            width: body?.width || 0,
            height: body?.height || 0
          }]
        : []);
    const incomingClips = studioV2SanitizeMergedClips(rawClipsInput, []);

    const state = await studioV2ReadState(env);
    const reqProjectId = studioV2TrimStr(body?.projectId || body?.targetProjectId || body?.id || '', 120);
    const existing = reqProjectId ? state.projects.find(p => p.id === reqProjectId) : null;
    const existingBaseClips = existing
      ? (Array.isArray(existing.mergedClips) && existing.mergedClips.length
        ? existing.mergedClips
        : (existing.finalDriveId
          ? [{
              title: existing.title || '原片',
              driveId: existing.finalDriveId,
              streamUrl: existing.finalVideoUrl || existing.cloudSync?.finalStreamUrl || \`/api/media/gdrive-stream/\${encodeURIComponent(existing.finalDriveId)}\`,
              durationSec: Number(existing.qa?.durationSec || 0) || 0,
              width: Number(existing.qa?.width || 0) || 0,
              height: Number(existing.qa?.height || 0) || 0
            }]
          : []))
      : [];
    const hasMediaUpdateForExisting = Boolean(
      existing && existingBaseClips.length && (reqCoverDriveId || reqCoverUrlInput || reqFinalStreamUrlInput)
    );
    if (!incomingClips.length && !hasMediaUpdateForExisting) {
      return response({ ok: false, error: 'MISSING_CLIPS', message: '请提供至少一条包含 driveId 的成片记录' }, 400);
    }
    const nowIso = new Date().toISOString();`;

const OLD_UPLOAD_MERGE_RESOLVE_BLOCK = `    let mergedClips = incomingClips;
    if (mode === 'merge' && existing) {
      const baseClips = Array.isArray(existing.mergedClips) && existing.mergedClips.length
        ? existing.mergedClips
        : (existing.finalDriveId
          ? [{
              title: existing.title || '原片',
              driveId: existing.finalDriveId,
              streamUrl: existing.finalVideoUrl || existing.cloudSync?.finalStreamUrl || \`/api/media/gdrive-stream/\${encodeURIComponent(existing.finalDriveId)}\`,
              durationSec: Number(existing.qa?.durationSec || 0) || 0,
              width: Number(existing.qa?.width || 0) || 0,
              height: Number(existing.qa?.height || 0) || 0
            }]
          : []);
      const seenDriveIds = new Set();
      mergedClips = [];
      for (const clip of [...baseClips, ...incomingClips]) {
        const key = clip.driveId || clip.streamUrl;
        if (key && seenDriveIds.has(key)) continue;
        if (key) seenDriveIds.add(key);
        mergedClips.push(clip);
      }
    }

    const primaryClip = mergedClips[0] || incomingClips[0];
    const finalDriveId = studioV2TrimStr(body?.finalDriveId || existing?.finalDriveId || primaryClip?.driveId || '', 120);
    const coverDriveId = studioV2TrimStr(body?.coverDriveId || existing?.coverDriveId || '', 120);
    const reqCoverW = Number(body?.coverMeta?.width || body?.coverWidth || 0);
    const reqCoverH = Number(body?.coverMeta?.height || body?.coverHeight || 0);
    if ((reqCoverW > 0 || reqCoverH > 0) && (reqCoverW !== 1080 || reqCoverH !== 1920)) {
      return response({ ok: false, error: 'COVER_NOT_1080X1920', message: \`封面必须为精确 1080×1920 竖屏正常抖音封面（当前 \${reqCoverW}×\${reqCoverH}）\` }, 400);
    }
    if (coverDriveId && !reqCoverW && !reqCoverH && body?.coverDriveId && body.coverDriveId !== existing?.coverDriveId) {`;

const NEW_UPLOAD_MERGE_RESOLVE_BLOCK = `    let mergedClips = incomingClips.length ? incomingClips : existingBaseClips;
    if (mode === 'merge' && existing && incomingClips.length) {
      const seenDriveIds = new Set();
      mergedClips = [];
      for (const clip of [...existingBaseClips, ...incomingClips]) {
        const key = clip.driveId || clip.streamUrl;
        if (key && seenDriveIds.has(key)) continue;
        if (key) seenDriveIds.add(key);
        mergedClips.push(clip);
      }
    }

    const primaryClip = mergedClips[0] || incomingClips[0];
    const finalDriveId = studioV2TrimStr(reqVideoDriveId || primaryClip?.driveId || existing?.finalDriveId || '', 120);
    const coverDriveId = studioV2TrimStr(reqCoverDriveId || existing?.coverDriveId || '', 120);
    const defaultFinalStreamUrl = finalDriveId
      ? \`/api/media/gdrive-stream/\${encodeURIComponent(finalDriveId)}\`
      : '';
    const existingFinalUrl = studioV2SafeUrl(existing?.cloudSync?.finalStreamUrl || existing?.finalVideoUrl || '');
    const primaryClipUrl = studioV2SafeUrl(primaryClip?.streamUrl || '');
    let finalStreamUrl = '';
    if (reqFinalStreamUrlInput) {
      finalStreamUrl = (
        finalDriveId &&
        reqFinalStreamUrlInput.startsWith('/api/media/gdrive-stream/') &&
        reqFinalStreamUrlInput !== defaultFinalStreamUrl &&
        (reqVideoDriveId || finalDriveId !== existing?.finalDriveId)
      )
        ? defaultFinalStreamUrl
        : reqFinalStreamUrlInput;
    } else if (reqVideoDriveId || (mode === 'single' && incomingClips.length) || finalDriveId !== existing?.finalDriveId) {
      finalStreamUrl = (primaryClip?.driveId === finalDriveId && primaryClipUrl)
        ? primaryClipUrl
        : defaultFinalStreamUrl;
    } else if (
      existingFinalUrl &&
      !(finalDriveId && existingFinalUrl.startsWith('/api/media/gdrive-stream/') && existingFinalUrl !== defaultFinalStreamUrl)
    ) {
      finalStreamUrl = existingFinalUrl;
    } else {
      finalStreamUrl = defaultFinalStreamUrl;
    }

    const defaultCoverStreamUrl = coverDriveId
      ? \`/api/media/gdrive-thumb/\${encodeURIComponent(coverDriveId)}\`
      : '';
    const existingCoverUrl = studioV2SafeUrl(existing?.cloudSync?.coverStreamUrl || existing?.coverUrl || '');
    let coverStreamUrl = '';
    if (reqCoverUrlInput) {
      coverStreamUrl = (
        reqCoverDriveId &&
        reqCoverUrlInput.startsWith('/api/media/gdrive-thumb/') &&
        reqCoverUrlInput !== defaultCoverStreamUrl
      )
        ? defaultCoverStreamUrl
        : reqCoverUrlInput;
    } else if (reqCoverDriveId) {
      coverStreamUrl = defaultCoverStreamUrl;
    } else if (
      existingCoverUrl &&
      !(coverDriveId && existingCoverUrl.startsWith('/api/media/gdrive-thumb/') && existingCoverUrl !== defaultCoverStreamUrl)
    ) {
      coverStreamUrl = existingCoverUrl;
    } else {
      coverStreamUrl = defaultCoverStreamUrl;
    }

    const reqCoverW = Number(body?.coverMeta?.width || body?.coverWidth || 0);
    const reqCoverH = Number(body?.coverMeta?.height || body?.coverHeight || 0);
    if ((reqCoverW > 0 || reqCoverH > 0) && (reqCoverW !== 1080 || reqCoverH !== 1920)) {
      return response({ ok: false, error: 'COVER_NOT_1080X1920', message: \`封面必须为精确 1080×1920 竖屏正常抖音封面（当前 \${reqCoverW}×\${reqCoverH}）\` }, 400);
    }
    if (coverDriveId && !reqCoverW && !reqCoverH && reqCoverDriveId && reqCoverDriveId !== existing?.coverDriveId) {`;

const OLD_UPLOAD_MERGE_SANITIZE_MEDIA_BLOCK = `      finalDriveId,
      coverDriveId,
      cloudSync: {
        ...(existing?.cloudSync || {}),
        finalDriveId,
        ...(coverDriveId ? { coverDriveId } : {}),
        syncedAt: nowIso
      },`;

const NEW_UPLOAD_MERGE_SANITIZE_MEDIA_BLOCK = `      finalDriveId,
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

/**
 * Patch the live Cloudflare Worker source for Studio V2 upload-merge (v208).
 * Strictly anchor-checked and idempotent; never touches any other route or UI asset.
 */
export function patchLiveWorkerStudioV2UploadMerge(sourceCode) {
  const code = String(sourceCode || '');
  if (code.includes(STUDIO_V2_UPLOAD_MERGE_PATCH_MARKER)) {
    return code;
  }
  const routeAnchor = "if (route === '/upload-merge' && request.method === 'POST')";
  const routeIdx = code.indexOf(routeAnchor);
  if (routeIdx === -1) {
    throw new Error('patchLiveWorkerStudioV2UploadMerge: missing /upload-merge route anchor');
  }

  let out = code;
  const steps = [
    ['clips block', OLD_UPLOAD_MERGE_CLIPS_BLOCK, NEW_UPLOAD_MERGE_CLIPS_BLOCK],
    ['resolve block', OLD_UPLOAD_MERGE_RESOLVE_BLOCK, NEW_UPLOAD_MERGE_RESOLVE_BLOCK],
    ['sanitize media block', OLD_UPLOAD_MERGE_SANITIZE_MEDIA_BLOCK, NEW_UPLOAD_MERGE_SANITIZE_MEDIA_BLOCK]
  ];

  for (const [label, target, replacement] of steps) {
    const startIdx = out.indexOf(routeAnchor);
    const hitIdx = out.indexOf(target, startIdx);
    if (hitIdx === -1) {
      throw new Error(`patchLiveWorkerStudioV2UploadMerge: missing ${label} anchor inside /upload-merge`);
    }
    out = out.slice(0, hitIdx) + replacement + out.slice(hitIdx + target.length);
  }

  return out;
}
