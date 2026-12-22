import test from 'node:test';
import assert from 'node:assert/strict';
import { Script, runInNewContext } from 'node:vm';
import {
  STUDIO_V2_UPLOAD_MERGE_PATCH_MARKER,
  resolveStudioV2UploadMergeMedia,
  patchLiveWorkerStudioV2UploadMerge
} from '../src/domain/studio-v2-upload-merge-patch.mjs';
import { verifyStudioV2Ingest } from '../scripts/upload-studio-v2.mjs';

const EXISTING_STORY_PROJECT = {
  id: 'story_mxyibe7k_j20g',
  title: '今天猫咪给大家做辣子鸡',
  topic: '今天猫咪给大家做辣子鸡',
  batchTag: 'STORY',
  contentCategory: 'family_pet_drama',
  productionTool: 'gemini',
  accountId: 'ai_story_club',
  accountName: 'AI故事会',
  aspectRatio: '9:16',
  commerceHook: '',
  finalDriveId: '1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt',
  finalVideoUrl: '/api/media/gdrive-stream/1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt',
  coverDriveId: '1kteAo8ZpScnwIN7cUv45l7RMO9MOuy11',
  coverUrl: '/api/media/gdrive-thumb/1kteAo8ZpScnwIN7cUv45l7RMO9MOuy11',
  cloudSync: {
    syncedAt: '2026-12-22T09:00:00.000Z',
    onlineUrl: 'https://suishouji.wang/',
    finalDriveId: '1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt',
    finalStreamUrl: '/api/media/gdrive-stream/1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt',
    coverDriveId: '1kteAo8ZpScnwIN7cUv45l7RMO9MOuy11',
    coverStreamUrl: '/api/media/gdrive-thumb/1kteAo8ZpScnwIN7cUv45l7RMO9MOuy11'
  },
  mergedClips: [
    {
      title: '今天猫咪给大家做辣子鸡',
      driveId: '1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt',
      streamUrl: '/api/media/gdrive-stream/1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt',
      durationSec: 64.6,
      width: 1080,
      height: 1920
    }
  ],
  qa: { width: 1080, height: 1920, fps: 60, durationSec: 64.6, passed: true }
};

/**
 * Exact minimal replica of live v207 handleStudioV2 /upload-merge + studioV2SanitizeProject
 * so we execute the real patched worker code end-to-end inside node:vm.
 */
const LIVE_V207_UPLOAD_MERGE_HARNESS = `
const STUDIO_V2_MAX_PROJECTS = 200;
function studioV2TrimStr(v, max = 200) { return String(v ?? '').trim().slice(0, max); }
function studioV2SafeUrl(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  if (s.startsWith('/')) return s;
  try {
    const u = new URL(s);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.toString() : '';
  } catch { return ''; }
}
function studioV2NormalizeBatchTag(tag) { return String(tag || 'STORY').trim().toUpperCase(); }
function studioV2ResolveAspectRatio(body, existing) { return String(body?.aspectRatio || existing?.aspectRatio || '9:16'); }
function studioV2MergeEvents(prev, next) { return [...(next || []), ...(prev || [])].slice(0, 50); }
function studioV2ComputeMetrics(state) { return { batchMetrics: { total: state.projects.length }, v1VsV2Diff: {} }; }
function studioV2SanitizeMergedClips(rawClips, existingClips = []) {
  const src = Array.isArray(rawClips) ? rawClips : (Array.isArray(existingClips) ? existingClips : []);
  return src.slice(0, 40).map((c, idx) => {
    if (!c || typeof c !== 'object') return null;
    const driveId = studioV2TrimStr(c.driveId || c.fileId || '', 120);
    const streamUrl = studioV2SafeUrl(c.streamUrl || (driveId ? \`/api/media/gdrive-stream/\${encodeURIComponent(driveId)}\` : ''));
    if (!driveId && !streamUrl) return null;
    return {
      title: studioV2TrimStr(c.title || \`片段 \${idx + 1}\`, 160),
      driveId,
      streamUrl,
      durationSec: Number.isFinite(Number(c.durationSec)) && Number(c.durationSec) > 0 ? +(Number(c.durationSec).toFixed(2)) : 0,
      width: Number.isFinite(Number(c.width)) && Number(c.width) > 0 ? Math.round(Number(c.width)) : 0,
      height: Number.isFinite(Number(c.height)) && Number(c.height) > 0 ? Math.round(Number(c.height)) : 0
    };
  }).filter(Boolean);
}
function studioV2SanitizeProject(raw, existing = null) {
  const id = studioV2TrimStr(raw.id || existing?.id, 120);
  const rawCs = raw.cloudSync && typeof raw.cloudSync === 'object' ? raw.cloudSync : {};
  const exCs = existing?.cloudSync && typeof existing.cloudSync === 'object' ? existing.cloudSync : {};
  const finalDriveId = studioV2TrimStr(rawCs.finalDriveId || raw.finalDriveId || exCs.finalDriveId || existing?.finalDriveId, 120);
  const coverDriveId = studioV2TrimStr(rawCs.coverDriveId || raw.coverDriveId || exCs.coverDriveId || existing?.coverDriveId, 120);
  const finalStreamUrl = studioV2SafeUrl(rawCs.finalStreamUrl || raw.finalStreamUrl || raw.finalVideoUrl)
    || (finalDriveId ? \`/api/media/gdrive-stream/\${encodeURIComponent(finalDriveId)}\` : '')
    || exCs.finalStreamUrl || '';
  const coverStreamUrl = studioV2SafeUrl(rawCs.coverStreamUrl || raw.coverStreamUrl || raw.coverUrl)
    || (coverDriveId ? \`/api/media/gdrive-thumb/\${encodeURIComponent(coverDriveId)}\` : '')
    || exCs.coverStreamUrl || '';
  return {
    id,
    title: studioV2TrimStr(raw.title || existing?.title || id, 200),
    batchTag: raw.batchTag || existing?.batchTag || 'STORY',
    aspectRatio: raw.aspectRatio || existing?.aspectRatio || '9:16',
    mergedClips: raw.mergedClips || existing?.mergedClips || [],
    finalDriveId,
    finalVideoUrl: finalStreamUrl,
    coverDriveId,
    coverUrl: coverStreamUrl,
    cloudSync: {
      syncedAt: rawCs.syncedAt || new Date().toISOString(),
      onlineUrl: 'https://suishouji.wang/',
      finalDriveId,
      finalStreamUrl,
      coverDriveId,
      coverStreamUrl
    },
    qa: raw.qa || existing?.qa || {}
  };
}
function response(data, status = 200) { return { status, data }; }
async function studioV2AuthorizeSync() { return true; }
async function studioV2ReadState(env) { return env.__state; }
async function studioV2WriteState(env, state) { env.__state = state; return state; }

async function handleUploadMerge(request, env) {
  const route = '/upload-merge';
  if (route === '/upload-merge' && request.method === 'POST') {
    if (!(await studioV2AuthorizeSync(request, env))) {
      return response({ ok: false, error: 'UNAUTHORIZED', message: '需要有效的 X-Runner-Token / Authorization 或管理员权限' }, 401);
    }
    let body = {};
    try { body = await request.json(); } catch { return response({ ok: false, error: 'INVALID_JSON', message: '无效 JSON 请求体' }, 400); }

    const mode = String(body?.mode || 'single').trim().toLowerCase() === 'merge' ? 'merge' : 'single';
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
    const nowIso = new Date().toISOString();

    const rawAccountId = studioV2TrimStr(body?.accountId || existing?.accountId || '', 80);
    const normTag = studioV2NormalizeBatchTag(
      body?.batchTag || existing?.batchTag || (rawAccountId === 'ai_story_club' ? 'STORY' : 'STORY'),
      reqProjectId,
      { accountId: rawAccountId }
    );
    const resolvedAccountId = rawAccountId || (normTag === 'STORY' ? 'ai_story_club' : '');
    const resolvedAccountName = studioV2TrimStr(
      body?.accountName || existing?.accountName || (normTag === 'STORY' ? 'AI故事会' : ''),
      80
    );

    const projectId = existing
      ? existing.id
      : (reqProjectId || \`\${normTag === 'STORY' ? 'story' : 'proj'}_\${Date.now().toString(36)}_\${Math.random().toString(36).slice(2, 6)}\`);

    let mergedClips = incomingClips;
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
    if (coverDriveId && !reqCoverW && !reqCoverH && body?.coverDriveId && body.coverDriveId !== existing?.coverDriveId) {
      /* probe skipped in unit harness */
    }
    const totalDuration = mergedClips.reduce((sum, c) => sum + (Number(c.durationSec) || 0), 0);
    const clean = studioV2SanitizeProject({
      ...(existing || {}),
      id: projectId,
      title: studioV2TrimStr(body?.title || existing?.title || primaryClip?.title || projectId, 200),
      topic: studioV2TrimStr(body?.topic || body?.title || existing?.topic || '', 300),
      batchTag: normTag,
      contentCategory: body?.contentCategory || body?.category || existing?.contentCategory,
      productionTool: body?.productionTool || body?.modelTool || body?.tool || existing?.productionTool,
      accountId: resolvedAccountId,
      accountName: resolvedAccountName,
      aspectRatio: studioV2ResolveAspectRatio(body, existing),
      commerceHook: body?.commerceHook !== undefined ? studioV2TrimStr(body.commerceHook, 240) : (existing?.commerceHook || ''),
      mergedClips,
      status: 'completed',
      currentStep: 'step4',
      finalDriveId,
      coverDriveId,
      cloudSync: {
        ...(existing?.cloudSync || {}),
        finalDriveId,
        ...(coverDriveId ? { coverDriveId } : {}),
        syncedAt: nowIso
      },
      qa: {
        width: Number(primaryClip?.width || existing?.qa?.width || 1080) || 1080,
        height: Number(primaryClip?.height || existing?.qa?.height || 1920) || 1920,
        fps: Number(body?.fps || existing?.qa?.fps || 60) || 60,
        durationSec: +(totalDuration || Number(body?.durationSec || existing?.qa?.durationSec || 0)).toFixed(2),
        passed: true
      },
      updatedAt: nowIso
    }, existing);

    const nextProjects = state.projects.filter(p => p.id !== clean.id);
    nextProjects.unshift(clean);
    state.projects = nextProjects.slice(0, STUDIO_V2_MAX_PROJECTS);
    state.recentEvents = studioV2MergeEvents(state.recentEvents, [{
      type: mode === 'merge' ? 'upload_merge' : 'upload_new',
      batchTag: clean.batchTag,
      projectId: clean.id,
      title: \`\${mode === 'merge' ? '追加合并成片' : '上传直通入库'}：\${clean.title}\`,
      detail: \`\${clean.accountName || clean.batchTag} · \${mergedClips.length} 段成片 (\${clean.aspectRatio})\`,
      at: nowIso
    }]);

    const saved = await studioV2WriteState(env, state);
    const { batchMetrics, v1VsV2Diff } = studioV2ComputeMetrics(saved);
    return response({
      ok: true,
      projectId: clean.id,
      project: clean,
      count: saved.projects.length,
      updatedAt: saved.updatedAt,
      batchMetrics,
      v1VsV2Diff
    });
  }
}
globalThis.__handleUploadMerge = handleUploadMerge;
`;

function compilePatchedHandler() {
  const patched = patchLiveWorkerStudioV2UploadMerge(LIVE_V207_UPLOAD_MERGE_HARNESS);
  assert.doesNotThrow(() => new Script(patched));
  const ctx = { URL, encodeURIComponent, Date, Math, Number, String, Array, Set, Boolean, Object };
  runInNewContext(patched, ctx);
  return { patched, handleUploadMerge: ctx.__handleUploadMerge };
}

test('resolveStudioV2UploadMergeMedia overwrites coverUrl/coverStreamUrl and finalVideoUrl/finalStreamUrl on existing projects', () => {
  // 1) Reproduces #25 step 8: coverDriveId + coverUrl + coverStreamUrl + cloudSync.coverStreamUrl
  const r1 = resolveStudioV2UploadMergeMedia({
    body: {
      projectId: 'story_mxyibe7k_j20g',
      coverDriveId: '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
      coverUrl: '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
      coverStreamUrl: '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
      cloudSync: { coverStreamUrl: '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u' }
    },
    existing: EXISTING_STORY_PROJECT,
    mode: 'single',
    incomingClips: EXISTING_STORY_PROJECT.mergedClips,
    mergedClips: EXISTING_STORY_PROJECT.mergedClips
  });
  assert.equal(r1.coverDriveId, '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');
  assert.equal(r1.coverUrl, '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');
  assert.equal(r1.coverStreamUrl, '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');
  assert.equal(r1.finalDriveId, '1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt');
  assert.equal(r1.finalVideoUrl, '/api/media/gdrive-stream/1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt');

  // 2) Self-heals when existing already has new coverDriveId from buggy v207, but stale coverUrl
  const staleExisting = {
    ...EXISTING_STORY_PROJECT,
    coverDriveId: '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
    cloudSync: {
      ...EXISTING_STORY_PROJECT.cloudSync,
      coverDriveId: '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u'
    }
  };
  const r2 = resolveStudioV2UploadMergeMedia({
    body: { coverDriveId: '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u' },
    existing: staleExisting,
    mode: 'merge',
    incomingClips: EXISTING_STORY_PROJECT.mergedClips,
    mergedClips: EXISTING_STORY_PROJECT.mergedClips
  });
  assert.equal(r2.coverUrl, '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');
  assert.equal(r2.coverStreamUrl, '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');

  // 3) In-place video swap via videoDriveId overwrites finalDriveId, finalVideoUrl, finalStreamUrl
  const r3 = resolveStudioV2UploadMergeMedia({
    body: { videoDriveId: 'NEW_VIDEO_DRIVE_999' },
    existing: EXISTING_STORY_PROJECT,
    mode: 'single',
    incomingClips: [{ driveId: 'NEW_VIDEO_DRIVE_999', streamUrl: '/api/media/gdrive-stream/NEW_VIDEO_DRIVE_999' }],
    mergedClips: [{ driveId: 'NEW_VIDEO_DRIVE_999', streamUrl: '/api/media/gdrive-stream/NEW_VIDEO_DRIVE_999' }]
  });
  assert.equal(r3.finalDriveId, 'NEW_VIDEO_DRIVE_999');
  assert.equal(r3.finalVideoUrl, '/api/media/gdrive-stream/NEW_VIDEO_DRIVE_999');
  assert.equal(r3.finalStreamUrl, '/api/media/gdrive-stream/NEW_VIDEO_DRIVE_999');
  // Unchanged cover stays intact
  assert.equal(r3.coverDriveId, EXISTING_STORY_PROJECT.coverDriveId);
  assert.equal(r3.coverUrl, EXISTING_STORY_PROJECT.coverUrl);

  // 4) Explicit finalVideoUrl / coverUrl overrides (e.g. custom CDN or streamUrl)
  const r4 = resolveStudioV2UploadMergeMedia({
    body: {
      coverUrl: 'https://cdn.example.com/covers/v2.png',
      finalVideoUrl: 'https://cdn.example.com/videos/v2.mp4'
    },
    existing: EXISTING_STORY_PROJECT,
    mode: 'single',
    incomingClips: EXISTING_STORY_PROJECT.mergedClips,
    mergedClips: EXISTING_STORY_PROJECT.mergedClips
  });
  assert.equal(r4.coverUrl, 'https://cdn.example.com/covers/v2.png');
  assert.equal(r4.coverStreamUrl, 'https://cdn.example.com/covers/v2.png');
  assert.equal(r4.finalVideoUrl, 'https://cdn.example.com/videos/v2.mp4');
  assert.equal(r4.finalStreamUrl, 'https://cdn.example.com/videos/v2.mp4');

  // 5) Unsafe URL is stripped and safely falls back to Drive stream URL
  const r5 = resolveStudioV2UploadMergeMedia({
    body: {
      coverDriveId: 'SAFE_COV_ID',
      coverUrl: 'javascript:alert(1)',
      finalDriveId: 'SAFE_VID_ID',
      finalVideoUrl: 'javascript:alert(2)'
    },
    existing: EXISTING_STORY_PROJECT,
    mode: 'single',
    incomingClips: [{ driveId: 'SAFE_VID_ID', streamUrl: '/api/media/gdrive-stream/SAFE_VID_ID' }],
    mergedClips: [{ driveId: 'SAFE_VID_ID', streamUrl: '/api/media/gdrive-stream/SAFE_VID_ID' }]
  });
  assert.equal(r5.coverUrl, '/api/media/gdrive-thumb/SAFE_COV_ID');
  assert.equal(r5.finalVideoUrl, '/api/media/gdrive-stream/SAFE_VID_ID');
});

test('patched handleStudioV2 /upload-merge updates coverUrl, cloudSync.coverStreamUrl, finalVideoUrl, cloudSync.finalStreamUrl without creating duplicates', async () => {
  const { patched, handleUploadMerge } = compilePatchedHandler();
  assert.ok(patched.includes(STUDIO_V2_UPLOAD_MERGE_PATCH_MARKER));
  // Idempotent when applied twice
  assert.equal(patchLiveWorkerStudioV2UploadMerge(patched), patched);

  // Scenario A: Exact #25 step 8 bug reproduction (existing already had new coverDriveId, stale coverUrl)
  const envA = {
    __state: {
      projects: [
        structuredClone({
          ...EXISTING_STORY_PROJECT,
          coverDriveId: '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
          cloudSync: {
            ...EXISTING_STORY_PROJECT.cloudSync,
            coverDriveId: '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u'
          }
        })
      ],
      recentEvents: []
    }
  };
  const resA = await handleUploadMerge({
    method: 'POST',
    async json() {
      return {
        mode: 'single',
        projectId: 'story_mxyibe7k_j20g',
        coverDriveId: '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
        coverUrl: '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
        coverStreamUrl: '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
        cloudSync: { coverStreamUrl: '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u' },
        coverWidth: 1080,
        coverHeight: 1920,
        clips: [
          {
            title: '今天猫咪给大家做辣子鸡',
            driveId: '1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt',
            durationSec: 64.6,
            width: 1080,
            height: 1920
          }
        ]
      };
    }
  }, envA);

  assert.equal(resA.status, 200);
  assert.equal(resA.data.count, 1);
  assert.equal(resA.data.project.id, 'story_mxyibe7k_j20g');
  assert.equal(resA.data.project.coverDriveId, '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');
  assert.equal(resA.data.project.coverUrl, '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');
  assert.equal(resA.data.project.cloudSync.coverDriveId, '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');
  assert.equal(resA.data.project.cloudSync.coverStreamUrl, '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');
  assert.equal(resA.data.project.finalDriveId, '1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt');
  assert.equal(resA.data.project.finalVideoUrl, '/api/media/gdrive-stream/1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt');
  assert.equal(resA.data.project.cloudSync.finalStreamUrl, '/api/media/gdrive-stream/1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt');

  // Scenario B: Cover-only in-place update without re-sending clips (and without coverUrl)
  const envB = { __state: { projects: [structuredClone(EXISTING_STORY_PROJECT)], recentEvents: [] } };
  const resB = await handleUploadMerge({
    method: 'POST',
    async json() {
      return {
        projectId: 'story_mxyibe7k_j20g',
        coverDriveId: '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
        coverWidth: 1080,
        coverHeight: 1920
      };
    }
  }, envB);
  assert.equal(resB.status, 200);
  assert.equal(resB.data.count, 1);
  assert.equal(resB.data.project.coverDriveId, '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');
  assert.equal(resB.data.project.coverUrl, '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');
  assert.equal(resB.data.project.cloudSync.coverStreamUrl, '/api/media/gdrive-thumb/14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u');
  assert.equal(resB.data.project.finalDriveId, '1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt');
  assert.equal(resB.data.project.finalVideoUrl, '/api/media/gdrive-stream/1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt');

  // Scenario C: In-place video swap via mode=single + clips (UI modal path, no top-level finalDriveId)
  const envC = { __state: { projects: [structuredClone(EXISTING_STORY_PROJECT)], recentEvents: [] } };
  const resC = await handleUploadMerge({
    method: 'POST',
    async json() {
      return {
        mode: 'single',
        projectId: 'story_mxyibe7k_j20g',
        clips: [
          { title: 'V2 新成片', driveId: 'NEW_VIDEO_V2_ID', durationSec: 52.4, width: 1080, height: 1920 }
        ]
      };
    }
  }, envC);
  assert.equal(resC.status, 200);
  assert.equal(resC.data.count, 1);
  assert.equal(resC.data.project.finalDriveId, 'NEW_VIDEO_V2_ID');
  assert.equal(resC.data.project.finalVideoUrl, '/api/media/gdrive-stream/NEW_VIDEO_V2_ID');
  assert.equal(resC.data.project.cloudSync.finalDriveId, 'NEW_VIDEO_V2_ID');
  assert.equal(resC.data.project.cloudSync.finalStreamUrl, '/api/media/gdrive-stream/NEW_VIDEO_V2_ID');
  // Cover untouched
  assert.equal(resC.data.project.coverDriveId, '1kteAo8ZpScnwIN7cUv45l7RMO9MOuy11');
  assert.equal(resC.data.project.coverUrl, '/api/media/gdrive-thumb/1kteAo8ZpScnwIN7cUv45l7RMO9MOuy11');

  // Scenario D: In-place video swap via videoDriveId + finalVideoUrl + cloudSync.finalStreamUrl
  const envD = { __state: { projects: [structuredClone(EXISTING_STORY_PROJECT)], recentEvents: [] } };
  const resD = await handleUploadMerge({
    method: 'POST',
    async json() {
      return {
        mode: 'merge',
        projectId: 'story_mxyibe7k_j20g',
        videoDriveId: 'NEW_VIDEO_DIRECT_777',
        finalVideoUrl: '/api/media/gdrive-stream/NEW_VIDEO_DIRECT_777',
        cloudSync: { finalStreamUrl: '/api/media/gdrive-stream/NEW_VIDEO_DIRECT_777' }
      };
    }
  }, envD);
  assert.equal(resD.status, 200);
  assert.equal(resD.data.project.finalDriveId, 'NEW_VIDEO_DIRECT_777');
  assert.equal(resD.data.project.finalVideoUrl, '/api/media/gdrive-stream/NEW_VIDEO_DIRECT_777');
  assert.equal(resD.data.project.cloudSync.finalStreamUrl, '/api/media/gdrive-stream/NEW_VIDEO_DIRECT_777');

  // Scenario E: Append clip in mode=merge keeps clip 1 as primary finalDriveId & finalVideoUrl
  const envE = { __state: { projects: [structuredClone(EXISTING_STORY_PROJECT)], recentEvents: [] } };
  const resE = await handleUploadMerge({
    method: 'POST',
    async json() {
      return {
        mode: 'merge',
        projectId: 'story_mxyibe7k_j20g',
        clips: [{ title: '追加片段2', driveId: 'APPENDED_CLIP_2', durationSec: 15, width: 1080, height: 1920 }]
      };
    }
  }, envE);
  assert.equal(resE.status, 200);
  assert.equal(resE.data.project.mergedClips.length, 2);
  assert.equal(resE.data.project.finalDriveId, '1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt');
  assert.equal(resE.data.project.finalVideoUrl, '/api/media/gdrive-stream/1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt');

  // Scenario F: Preserves 1080x1920 cover guard (#28)
  const resF = await handleUploadMerge({
    method: 'POST',
    async json() {
      return {
        projectId: 'story_mxyibe7k_j20g',
        coverDriveId: 'BAD_WIDE_COV',
        coverWidth: 1920,
        coverHeight: 1080
      };
    }
  }, envE);
  assert.equal(resF.status, 400);
  assert.equal(resF.data.error, 'COVER_NOT_1080X1920');

  // Scenario G: New project without clips still returns 400 MISSING_CLIPS
  const resG = await handleUploadMerge({
    method: 'POST',
    async json() {
      return { title: '空项目', coverDriveId: 'ONLY_COVER' };
    }
  }, envE);
  assert.equal(resG.status, 400);
  assert.equal(resG.data.error, 'MISSING_CLIPS');
});

test('patchLiveWorkerStudioV2UploadMerge rejects missing anchors and verifyStudioV2Ingest catches stale coverUrl/finalVideoUrl', async () => {
  assert.throws(() => patchLiveWorkerStudioV2UploadMerge('export default {}'), /missing \/upload-merge route anchor/);

  const staleStateFetch = async () => new Response(JSON.stringify({
    ok: true,
    projects: [{
      id: 'story_mxyibe7k_j20g',
      finalDriveId: '1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt',
      finalVideoUrl: '/api/media/gdrive-stream/1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt',
      coverDriveId: '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
      coverUrl: '/api/media/gdrive-thumb/1kteAo8ZpScnwIN7cUv45l7RMO9MOuy11',
      cloudSync: {
        finalDriveId: '1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt',
        finalStreamUrl: '/api/media/gdrive-stream/1lOPn5srM8H0S3qK_hXj4zUBZuATFvgGt',
        coverDriveId: '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
        coverStreamUrl: '/api/media/gdrive-thumb/1kteAo8ZpScnwIN7cUv45l7RMO9MOuy11'
      }
    }]
  }), { status: 200, headers: { 'content-type': 'application/json' } });

  await assert.rejects(() => verifyStudioV2Ingest({
    base: 'https://suishouji.wang',
    projectId: 'story_mxyibe7k_j20g',
    coverDriveId: '14QZSxuCgZW5BevpXCytIUIO5NX1p4R-u',
    verifyMedia: false,
    fetchImpl: staleStateFetch
  }), /STUDIO_V2_VERIFY_COVER_URL_MISMATCH/);
});
