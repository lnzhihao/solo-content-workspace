import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DEFAULT_DRIVE_FOLDER_ID,
  STUDIO_V2_DEFAULT_BASE,
  resolveStudioV2Base,
  validateStudioV2Cover,
  parseDurationSec,
  parseSpecDimensions,
  inferContentCategory,
  inferBatchTag,
  buildCommerceHook,
  buildStudioV2Payload,
  buildVerificationCommands,
  verifyStudioV2Ingest,
  runStudioV2IngestOne
} from '../scripts/upload-studio-v2.mjs';

function makeFakePng(w, h) {
  const buf = Buffer.alloc(24);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  buf.writeUInt32BE(w, 16);
  buf.writeUInt32BE(h, 20);
  return buf;
}

test('validateStudioV2Cover enforces exact 1080x1920 portrait cover by default', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-v2-cover-'));
  try {
    const okPng = join(dir, 'ok-1080x1920.png');
    const wrongPortrait = join(dir, 'wrong-720x1280.png');
    const landscapePng = join(dir, 'wide-1920x1080.png');
    const brokenFile = join(dir, 'broken.png');

    await writeFile(okPng, makeFakePng(1080, 1920));
    await writeFile(wrongPortrait, makeFakePng(720, 1280));
    await writeFile(landscapePng, makeFakePng(1920, 1080));
    await writeFile(brokenFile, Buffer.from('not-an-image'));

    const res = await validateStudioV2Cover(okPng);
    assert.equal(res.ok, true);
    assert.deepEqual(res.dims, { width: 1080, height: 1920, format: 'png' });

    await assert.rejects(() => validateStudioV2Cover(''), /MISSING_COVER/);
    await assert.rejects(() => validateStudioV2Cover(landscapePng), /COVER_NOT_9X16_PORTRAIT/);
    await assert.rejects(() => validateStudioV2Cover(wrongPortrait), /COVER_NOT_1080X1920/);
    await assert.rejects(() => validateStudioV2Cover(brokenFile), /COVER_DIMENSIONS_UNREADABLE/);

    const relaxed = await validateStudioV2Cover(wrongPortrait, { exactPortrait: false });
    assert.equal(relaxed.ok, true);
    // 即使正片是 16:9 横屏，封面依然强制要求精确 1080×1920 竖屏
    await assert.rejects(() => validateStudioV2Cover(landscapePng, { exactPortrait: true }), /COVER_NOT_9X16_PORTRAIT/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('resolveStudioV2Base and payload builder map categories, hooks, and guard landscape videos', () => {
  assert.equal(DEFAULT_DRIVE_FOLDER_ID, '1ltcdd4og1PctipggHrzv5RxlTThfjbzi');
  assert.equal(STUDIO_V2_DEFAULT_BASE, 'https://suishouji.wang');
  assert.equal(resolveStudioV2Base('https://solo-content-workspace.duibiao-ads.workers.dev'), 'https://suishouji.wang');
  assert.equal(resolveStudioV2Base('https://work.suishouji.wang'), 'https://suishouji.wang');
  assert.equal(resolveStudioV2Base('https://suishouji.wang/'), 'https://suishouji.wang');

  assert.equal(parseDurationSec('53.42s'), 53.42);
  assert.equal(parseDurationSec('01:12.5'), 72.5);
  assert.deepEqual(parseSpecDimensions('1080×1920 · 60fps'), { width: 1080, height: 1920 });

  assert.equal(inferContentCategory('', 'C轨3D奇幻寓言', '小猫骑士只想送信'), 'healing_anime');
  assert.equal(inferBatchTag('', 'healing_anime'), 'STORY');
  assert.equal(inferContentCategory('', 'B轨编辑部', '寄样签收十天还在翻表格'), 'tech_montage');
  assert.equal(inferBatchTag('', 'tech_montage'), 'V3');

  const hook = buildCommerceHook({
    actualCredits: 1252,
    sourceMode: 'FULL_VIDEO_FRAMES',
    douyinTitle: '把小猫拍成骑士',
    xhsTitle: '把小猫拍成骑士🐾',
    notes: 'hiCreator 筛池整理邮箱'
  });
  assert.match(hook, /hasHiCreatorAd=true/);
  assert.match(hook, /creditsSpent=1252/);
  assert.match(hook, /抖音：把小猫拍成骑士/);
  assert.match(hook, /小红书：把小猫拍成骑士🐾/);

  const payload = buildStudioV2Payload({
    title: '测试竖屏成片（#01 · hiCreator）',
    videoDriveId: 'vidDrive123',
    coverDriveId: 'covDrive456',
    category: 'tech_montage',
    durationSec: 51.02,
    width: 1080,
    height: 1920,
    actualCredits: 1334,
    notes: 'hiCreator 催稿工作台'
  });
  assert.equal(payload.mode, 'single');
  assert.equal(payload.batchTag, 'V3');
  assert.equal(payload.contentCategory, 'tech_montage');
  assert.equal(payload.coverDriveId, 'covDrive456');
  assert.equal(payload.clips.length, 1);
  assert.equal(payload.clips[0].streamUrl, '/api/media/gdrive-stream/vidDrive123');

  assert.throws(() => buildStudioV2Payload({
    title: '错误横屏',
    videoDriveId: 'vidWide',
    aspectRatio: '9:16',
    width: 1920,
    height: 1080
  }), /VIDEO_NOT_9X16_PORTRAIT/);
});

test('runStudioV2IngestOne deduplicates existing videoDriveId and verifies newly ingested items end-to-end', async () => {
  const png800x1422 = makeFakePng(800, 1422);
  const stateProjects = [
    {
      id: 'existing_proj_01',
      title: '已有成片',
      finalDriveId: 'existingVidId',
      coverDriveId: 'existingCovId',
      updatedAt: '2026-12-22T06:00:00.000Z'
    }
  ];

  const postedPayloads = [];
  const mockFetch = async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith('/api/studio-v2/state')) {
      return new Response(JSON.stringify({ ok: true, totalProjects: stateProjects.length, projects: stateProjects }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    if (u.endsWith('/api/studio-v2/upload-merge') && init.method === 'POST') {
      const body = JSON.parse(init.body);
      postedPayloads.push({ body, headers: init.headers });
      const created = {
        id: 'proj_new_test_01',
        title: body.title,
        batchTag: body.batchTag,
        contentCategory: body.contentCategory,
        aspectRatio: body.aspectRatio,
        finalDriveId: body.clips[0].driveId,
        coverDriveId: body.coverDriveId,
        finalVideoUrl: body.clips[0].streamUrl,
        coverUrl: `/api/media/gdrive-thumb/${body.coverDriveId}`,
        updatedAt: '2026-12-22T07:00:00.000Z'
      };
      stateProjects.push(created);
      return new Response(JSON.stringify({ ok: true, projectId: created.id, project: created }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    if (u.includes('/api/media/gdrive-thumb/')) {
      return new Response(png800x1422, {
        status: 200,
        headers: { 'content-type': 'image/png', 'content-length': String(png800x1422.length) }
      });
    }
    if (u.includes('/api/media/gdrive-stream/')) {
      return new Response(Buffer.alloc(16), {
        status: 206,
        headers: { 'content-type': 'video/mp4', 'content-range': 'bytes 0-15/1024', 'content-length': '16' }
      });
    }
    return new Response('not found', { status: 404 });
  };

  // 1) 防重拦截：已存在 existingVidId 时拒绝重复 POST
  await assert.rejects(() => runStudioV2IngestOne({
    base: 'https://suishouji.wang',
    token: 'test-token',
    videoDriveId: 'existingVidId',
    coverDriveId: 'existingCovId',
    title: '重复尝试'
  }, { fetchImpl: mockFetch }), /STUDIO_V2_DUPLICATE_VIDEO_DRIVE_ID/);
  assert.equal(postedPayloads.length, 0);

  // 2) 新条目入库 + 回读 /api/studio-v2/state + 封面200 + 视频流206 验真
  const res = await runStudioV2IngestOne({
    base: 'https://suishouji.wang',
    token: 'test-token',
    videoDriveId: 'newVidDrive999',
    coverDriveId: 'newCovDrive888',
    title: 'Wave2 新成片（#11 · hiCreator）',
    category: 'tech_montage',
    duration: '55.5s',
    spec: '1080×1920',
    actualCredits: 980,
    douyinTitle: '抖音测试标题',
    xhsTitle: '小红书测试标题',
    notes: 'hiCreator 自动筛选'
  }, { fetchImpl: mockFetch });

  assert.equal(res.ok, true);
  assert.equal(res.projectId, 'proj_new_test_01');
  assert.equal(res.totalProjects, 2);
  assert.equal(res.newestRank, 1);
  assert.equal(res.verification.coverCheck.status, 200);
  assert.deepEqual(res.verification.coverCheck.dims, { width: 800, height: 1422, format: 'png' });
  assert.equal(res.verification.videoCheck.status, 206);
  assert.equal(postedPayloads.length, 1);
  assert.equal(postedPayloads[0].headers['x-runner-token'], 'test-token');

  const cmds = buildVerificationCommands({
    base: 'https://suishouji.wang',
    projectId: res.projectId,
    videoDriveId: 'newVidDrive999',
    coverDriveId: 'newCovDrive888'
  });
  assert.match(cmds.stateCmd, /\/api\/studio-v2\/state/);
  assert.match(cmds.coverCmd, /\/api\/media\/gdrive-thumb\/newCovDrive888/);
  assert.match(cmds.videoCmd, /\/api\/media\/gdrive-stream\/newVidDrive999/);

  const verOnly = await verifyStudioV2Ingest({
    base: 'https://suishouji.wang',
    projectId: 'proj_new_test_01',
    fetchImpl: mockFetch
  });
  assert.equal(verOnly.ok, true);
  assert.equal(verOnly.newestRank, 1);
});
