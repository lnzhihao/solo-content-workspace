import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';

const source = (await readFile(new URL('../src/server/worker-template.mjs', import.meta.url), 'utf8')).replace('__ASSET_MAP__', '{}');
const worker = (await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)).default;

function createSqliteD1(seedLegacySchema = false) {
  const db = new DatabaseSync(':memory:');
  if (seedLegacySchema) {
    db.exec(`
      CREATE TABLE media_files(id TEXT PRIMARY KEY,mime_type TEXT NOT NULL,filename TEXT NOT NULL,size_bytes INTEGER NOT NULL,chunk_size INTEGER NOT NULL,chunk_count INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE media_chunks(file_id TEXT NOT NULL,chunk_index INTEGER NOT NULL,data_b64 TEXT NOT NULL,PRIMARY KEY(file_id,chunk_index));
      CREATE TABLE media_videos(id TEXT PRIMARY KEY,title TEXT NOT NULL,group_name TEXT NOT NULL DEFAULT '成片',status TEXT NOT NULL DEFAULT '待审片',video_file_id TEXT NOT NULL,cover_file_id TEXT NOT NULL DEFAULT '',duration_text TEXT NOT NULL DEFAULT '',spec_text TEXT NOT NULL DEFAULT '',douyin_title TEXT NOT NULL DEFAULT '',douyin_body TEXT NOT NULL DEFAULT '',douyin_tags TEXT NOT NULL DEFAULT '',xhs_title TEXT NOT NULL DEFAULT '',xhs_body TEXT NOT NULL DEFAULT '',xhs_tags TEXT NOT NULL DEFAULT '',notes TEXT NOT NULL DEFAULT '',source_path TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    `);
  }
  return {
    prepare(sql) {
      let values = [];
      return {
        bind(...parameters) { values = parameters; return this; },
        async first() { return db.prepare(sql).get(...values) || null; },
        async all() { return { results: db.prepare(sql).all(...values) }; },
        async run() { return { meta: { changes: db.prepare(sql).run(...values).changes } }; }
      };
    },
    async batch(statements) {
      db.exec('BEGIN');
      try {
        const res = [];
        for (const s of statements) res.push(await s.run());
        db.exec('COMMIT');
        return res;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }
  };
}

const WORKSPACE_ID = '12345678-1234-4123-8123-123456789abc';
const ORIGIN = 'https://preview.example';

test('media chunked upload, byte-range playback, review update, and cascade delete', async () => {
  const env = { DB: createSqliteD1() };

  // Create deterministic 700 KB payload (spans 3 chunks of 307,200 bytes)
  const payload = new Uint8Array(700 * 1024);
  for (let i = 0; i < payload.length; i++) payload[i] = (i * 31 + 7) & 0xff;
  // Add recognizable MP4 header prefix
  payload.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70], 0);

  const cover = new Uint8Array(4096);
  cover.fill(0xab);

  // Reject unauthorized writes
  const unauth = await worker.fetch(new Request(`${ORIGIN}/api/media/upload/init`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ filename: 'demo.mp4', mimeType: 'video/mp4', sizeBytes: payload.length })
  }), env);
  assert.equal(unauth.status, 401);

  const evilOrigin = await worker.fetch(new Request(`${ORIGIN}/api/media/upload/init`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: 'https://evil.example' },
    body: JSON.stringify({ filename: 'demo.mp4', mimeType: 'video/mp4', sizeBytes: payload.length })
  }), env);
  assert.equal(evilOrigin.status, 401);

  async function uploadBuffer(bytes, filename, mimeType, fileId) {
    const initRes = await worker.fetch(new Request(`${ORIGIN}/api/media/upload/init`, {
      method: 'POST',
      headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ fileId, filename, mimeType, sizeBytes: bytes.length })
    }), env);
    assert.equal(initRes.status, 200);
    const init = await initRes.json();
    assert.equal(init.ok, true);
    for (let i = 0; i < init.chunkCount; i++) {
      const slice = bytes.subarray(i * init.chunkSize, Math.min(bytes.length, (i + 1) * init.chunkSize));
      const chunkRes = await worker.fetch(new Request(`${ORIGIN}/api/media/upload/chunk`, {
        method: 'POST',
        headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
        body: JSON.stringify({
          fileId: init.fileId,
          chunkIndex: i,
          dataB64: Buffer.from(slice).toString('base64')
        })
      }), env);
      assert.equal(chunkRes.status, 200);
    }
    return init.fileId;
  }

  const videoFileId = await uploadBuffer(payload, 'demo.mp4', 'video/mp4', 'mf-test-video');
  const coverFileId = await uploadBuffer(cover, 'cover.webp', 'image/webp', 'mf-test-cover');

  const createRes = await worker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      id: 'vid-20261022-01',
      title: '测试成片 01',
      groupName: '独立复刻',
      status: '待审片',
      videoFileId,
      coverFileId,
      durationText: '0:31',
      specText: '1080×1920 · 30fps',
      douyinTitle: '抖音测试标题',
      xhsTitle: '小红书测试标题'
    })
  }), env);
  assert.equal(createRes.status, 200);
  const created = await createRes.json();
  assert.equal(created.video.videoUrl, '/api/media/file/mf-test-video');
  assert.equal(created.video.workDate, '2026-10-22');
  assert.equal(created.video.videoSizeBytes, payload.length);

  // Public GET /api/media/videos works without x-workspace-id
  const listRes = await worker.fetch(new Request(`${ORIGIN}/api/media/videos`), env);
  assert.equal(listRes.status, 200);
  const list = await listRes.json();
  assert.equal(list.videos.length, 1);
  assert.equal(list.videos[0].workDate, '2026-10-22');
  assert.equal(list.videos[0].videoSizeBytes, payload.length);
  assert.equal(list.totalBytes, payload.length + cover.length);

  // HEAD request
  const headRes = await worker.fetch(new Request(`${ORIGIN}/api/media/file/mf-test-video`, { method: 'HEAD' }), env);
  assert.equal(headRes.status, 200);
  assert.equal(headRes.headers.get('content-length'), String(payload.length));
  assert.equal(headRes.headers.get('accept-ranges'), 'bytes');

  // Cross-chunk Range request (spanning chunk 0 -> chunk 1 boundary at 307200)
  const rangeRes = await worker.fetch(new Request(`${ORIGIN}/api/media/file/mf-test-video`, {
    headers: { range: 'bytes=307180-307240' }
  }), env);
  assert.equal(rangeRes.status, 206);
  assert.equal(rangeRes.headers.get('content-range'), `bytes 307180-307240/${payload.length}`);
  const sliceBuf = new Uint8Array(await rangeRes.arrayBuffer());
  assert.deepEqual(sliceBuf, payload.subarray(307180, 307241));

  // Full stream download matches byte-for-byte
  const fullRes = await worker.fetch(new Request(`${ORIGIN}/api/media/file/mf-test-video`), env);
  assert.equal(fullRes.status, 200);
  const fullBuf = new Uint8Array(await fullRes.arrayBuffer());
  assert.deepEqual(fullBuf, payload);

  // PATCH review status, notes & workDate (plus invalid date guard)
  const badDateRes = await worker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-20261022-01`, {
    method: 'PATCH',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ workDate: '2026/10/22' })
  }), env);
  assert.equal(badDateRes.status, 400);

  const patchRes = await worker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-20261022-01`, {
    method: 'PATCH',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ status: '已通过', notes: '音画同步通过', workDate: '2026-12-08' })
  }), env);
  assert.equal(patchRes.status, 200);
  const patched = await patchRes.json();
  assert.equal(patched.video.status, '已通过');
  assert.equal(patched.video.notes, '音画同步通过');
  assert.equal(patched.video.workDate, '2026-12-08');

  // DELETE cascades cleanup of media_files and media_chunks
  const delRes = await worker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-20261022-01`, {
    method: 'DELETE',
    headers: { 'x-workspace-id': WORKSPACE_ID, origin: ORIGIN }
  }), env);
  assert.equal(delRes.status, 200);
  assert.equal((await worker.fetch(new Request(`${ORIGIN}/api/media/file/mf-test-video`), env)).status, 404);
  assert.equal((await worker.fetch(new Request(`${ORIGIN}/api/media/file/mf-test-cover`), env)).status, 404);
});

test('legacy media_videos table without work_date migrates cleanly and derives dates', async () => {
  const env = { DB: createSqliteD1(true) };
  const initRes = await worker.fetch(new Request(`${ORIGIN}/api/media/upload/init`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ fileId: 'mf-legacy-v', filename: 'a.mp4', mimeType: 'video/mp4', sizeBytes: 16 })
  }), env);
  assert.equal(initRes.status, 200);
  await worker.fetch(new Request(`${ORIGIN}/api/media/upload/chunk`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ fileId: 'mf-legacy-v', chunkIndex: 0, dataB64: Buffer.alloc(16).toString('base64') })
  }), env);
  const postRes = await worker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ id: 'vid-20261208-99', title: '旧库迁移片', workDate: '2026-12-07', videoFileId: 'mf-legacy-v' })
  }), env);
  assert.equal(postRes.status, 200);
  const body = await postRes.json();
  assert.equal(body.video.workDate, '2026-12-07');
});

test('google drive migration cleans up old D1 chunks and orphan cleanup zeroes d1Bytes', async () => {
  const env = { DB: createSqliteD1(true) };
  await worker.fetch(new Request(`${ORIGIN}/api/media/upload/init`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ fileId: 'mf-old-d1', filename: 'old.mp4', mimeType: 'video/mp4', sizeBytes: 32 })
  }), env);
  await worker.fetch(new Request(`${ORIGIN}/api/media/upload/chunk`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ fileId: 'mf-old-d1', chunkIndex: 0, dataB64: Buffer.alloc(32).toString('base64') })
  }), env);
  await worker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ id: 'vid-20261208-01', title: '迁移前片', videoFileId: 'mf-old-d1' })
  }), env);

  // Overwrite same id with Google Drive storageProvider -> old D1 file should be auto-deleted
  const migRes = await worker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      id: 'vid-20261208-01',
      title: '迁移后片',
      storageProvider: 'gdrive',
      videoFileId: '',
      coverFileId: '',
      externalVideoUrl: 'https://drive.google.com/file/d/1ABCdefGHIjklMNO/preview',
      externalCoverUrl: 'https://drive.google.com/thumbnail?id=1COVERid123456/sz=w800',
      externalDownloadUrl: 'https://drive.google.com/uc?export=download&id=1ABCdefGHIjklMNO',
      fileSizeBytes: 6323858
    })
  }), env);
  assert.equal(migRes.status, 200);
  const migData = await migRes.json();
  assert.equal(migData.video.storageProvider, 'gdrive');
  assert.equal((await worker.fetch(new Request(`${ORIGIN}/api/media/file/mf-old-d1`), env)).status, 404);

  // Add an orphan D1 file and verify cleanup-orphans removes it
  await worker.fetch(new Request(`${ORIGIN}/api/media/upload/init`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ fileId: 'mf-orphan-1', filename: 'orphan.mp4', mimeType: 'video/mp4', sizeBytes: 64 })
  }), env);
  const cleanRes = await worker.fetch(new Request(`${ORIGIN}/api/media/cleanup-orphans`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: '{}'
  }), env);
  assert.equal(cleanRes.status, 200);
  const cleanData = await cleanRes.json();
  assert.equal(cleanData.deletedFiles, 1);
  assert.equal(cleanData.d1Bytes, 0);

  const list = await (await worker.fetch(new Request(`${ORIGIN}/api/media/videos`), env)).json();
  assert.equal(list.storage, 'gdrive');
  assert.equal(list.d1Bytes, 0);
  assert.equal(list.totalBytes, 6323858);
});

test('built online worker bundles video-preview assets and navigation', async () => {
  const { default: builtWorker } = await import(`../build/online-worker.mjs?v=${Date.now()}`);
  const jsRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/video-preview.js`), {});
  assert.equal(jsRes.status, 200);
  const jsText = await jsRes.text();
  assert.ok(jsText.includes('复制改片词'));
  assert.ok(jsText.includes('已淘汰'));
  assert.ok(jsText.includes('+ 插入当前时间码'));
  assert.ok(jsText.includes('vp-date-strip'));
  assert.ok(jsText.includes('vp-gdrive-el'));
  assert.ok(jsText.includes('vp-index-badge'));
  assert.ok(jsText.includes('vp-card-no'));
  assert.ok(jsText.includes('vp-req-pill'));
  assert.equal(jsText.includes('vp-card-credits'), false);
  assert.equal(jsText.includes('vp-save-actual-credits'), false);
  assert.equal(jsText.includes('Google One：'), false);
  assert.ok(jsText.includes('vp-card-time-row'));
  assert.equal(jsText.includes('data-vp-copy-rev'), false);
  assert.equal(jsText.includes('data-vp-open-canvas'), false);
  assert.ok(jsText.includes('pa-video-preview-swr-v1'));
  assert.ok(jsText.includes('/api/media/gdrive-stream/'));
  assert.ok(jsText.includes('/api/media/gdrive-thumb/'));
  assert.ok(jsText.includes('云端直连'));
  assert.ok(jsText.includes('Google 套餐直出'));
  assert.ok(jsText.includes('下一条 [J]'));
  const cssRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/video-preview.css`), {});
  assert.equal(cssRes.status, 200);
  const cssText = await cssRes.text();
  assert.ok(cssText.includes('.vp-index-badge'));
  assert.ok(cssText.includes('.vp-accel-pill'));
  const memberRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/ai-memberships-utils.js`), {});
  assert.equal(memberRes.status, 200);
  const memberText = await memberRes.text();
  assert.ok(memberText.includes('Veo 3.1 / Omni 1.2 视频直出'));
  const updatesRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/assistant-pages.js`), {});
  assert.equal(updatesRes.status, 200);
  const updatesText = await updatesRes.text();
  assert.ok(updatesText.includes('/api/system/logs'));
  assert.ok(updatesText.includes('/api/profile'));
  const html = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/index.html`), {})).text();
  assert.ok(html.includes('data-view="video-preview"'));
  assert.ok(html.includes('id="video-preview"'));
  const shell = await (await builtWorker.fetch(new Request(`${ORIGIN}/workspace-shell.js`), {})).text();
  assert.ok(shell.includes("'data', '爆款素材榜'"));
  assert.ok(shell.includes("'processing-backlog', '待加工库'"));
  assert.ok(shell.includes("'script-factory', '剧本加工厂'"));
  assert.ok(shell.includes("'processing-center', '视频加工厂'"));
  assert.ok(shell.includes("'video-preview', '样片审核'"));
  assert.ok(shell.includes("'sample-review', '成片待发布'"));
  assert.ok(shell.includes("'publish-schedule', '排期发布'"));
  assert.ok(shell.includes("'materials', '手机操控'"));
  assert.ok(shell.includes('pa-nav-section'));
  assert.ok(shell.includes('v2026.12.10.16'));

  const coverSkillRes = await builtWorker.fetch(new Request(`${ORIGIN}/skills/xhs-viral-cover-lab/SKILL.md`), {});
  assert.equal(coverSkillRes.status, 200);
  const coverSkillText = await coverSkillRes.text();
  assert.ok(coverSkillText.includes('xhs-viral-cover-lab'));

  const coverStylesRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/cover-styles.js`), {});
  assert.equal(coverStylesRes.status, 200);
  const coverStylesText = await coverStylesRes.text();
  assert.ok(coverStylesText.includes('ViralCoverStyles'));

  const libRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/prompt-skill-library.js`), {});
  assert.equal(libRes.status, 200);
  const libText = await libRes.text();
  assert.ok(libText.includes('parseIterationMeta'));
  assert.ok(libText.includes('MASTER_PROMPT_NANA_V6'));
  assert.ok(libText.includes('MASTER_PROMPT_BIGAO_V3'));
  assert.ok(libText.includes('MASTER_PROMPT_VERTICAL_9X16_V3'));
  assert.ok(libText.includes('MASTER_PROMPTS'));
  assert.ok(libText.includes('render_60fps_engine.mjs'));
  assert.ok(libText.includes('build_qa_pack.py'));

  assert.ok(jsText.includes('vp-open-knowledge'));
  assert.ok(jsText.includes('vp-group-select'));
  assert.ok(jsText.includes('vp-knowledge-dialog'));
  assert.ok(jsText.includes('vp-iter-summary-bar'));
  assert.ok(jsText.includes('data-vp-copy-master'));
  assert.ok(jsText.includes('vp-prompt-details'));
  assert.ok(cssText.includes('.vp-iter-pill'));
  assert.ok(cssText.includes('.vp-knowledge-dialog'));
  assert.ok(cssText.includes('.vp-prompt-details'));

  const sidebarCssRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/sidebar.css`), {});
  assert.equal(sidebarCssRes.status, 200);
  const sidebarCss = await sidebarCssRes.text();
  assert.match(sidebarCss, /\.pa-nav-title::before\s*\{\s*display:\s*none;/);
  assert.match(sidebarCss, /\.pa-nav-section\s*\{[^}]*border:\s*0;/);

  const badStream = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/gdrive-stream/bad`), {});
  assert.equal(badStream.status, 400);
  const badThumb = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/gdrive-thumb/bad`), {});
  assert.equal(badThumb.status, 400);

  const pcJsRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/processing-center.js`), {});
  assert.equal(pcJsRes.status, 200);
  const pcJs = await pcJsRes.text();
  assert.match(pcJs, /\/api\/conversations\/progress/);
  assert.match(pcJs, /\/api\/bgm\/library/);
  assert.ok(pcJs.includes('openBgmPicker'));
  assert.ok(pcJs.includes('openVoicePicker'));
  assert.ok(pcJs.includes('未选音乐（点击选曲）'));
  assert.equal(pcJs.includes('pc-conv-trigger'), false);
  assert.equal(pcJs.includes('fetch(`${ACCEL_BASE}/system`'), false);

  const voiceCatRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/voice-catalog.js`), {});
  assert.equal(voiceCatRes.status, 200);
  const voiceCatText = await voiceCatRes.text();
  assert.ok(voiceCatText.includes('PinnedVoices'));
  assert.ok(voiceCatText.includes('male-qn-jingying-jingpin'));
  assert.ok(voiceCatText.includes('#64标杆认可'));

  assert.ok(jsText.includes('vp-pick-bgm'));
  assert.ok(jsText.includes('vp-pick-voice'));
  assert.ok(jsText.includes('vp-pinned-voice-chips'));
  assert.ok(jsText.includes('vp-auto-bgm'));
  assert.ok(jsText.includes('vp-clear-bgm'));
  assert.ok(jsText.includes('vp-bgm-bar'));
  assert.ok(jsText.includes('data-vp-nobgm'));
  assert.ok(jsText.includes('data-vp-novoice'));
  assert.ok(cssText.includes('.vp-bgm-bar'));
  assert.ok(cssText.includes('.vp-voice-bar'));

  const db = createSqliteD1();
  const payload = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);
  const initRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/upload/init`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ fileId: 'mf-bgm-vid', filename: 'bgm.mp4', mimeType: 'video/mp4', sizeBytes: payload.length })
  }), { DB: db });
  const init = await initRes.json();
  await builtWorker.fetch(new Request(`${ORIGIN}/api/media/upload/chunk`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ fileId: init.fileId, chunkIndex: 0, dataB64: Buffer.from(payload).toString('base64') })
  }), { DB: db });
  const createBgmRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      id: 'vid-20261209-bgm1',
      title: 'BGM 选曲测试',
      videoFileId: init.fileId,
      bgmTrack: { id: 'bgm-0001', title: 'April Showers', style: 'Lo-Fi 轻松律动', audioUrl: 'https://archive.org/download/DWK123/a.mp3' },
      voiceTrack: { id: 'male-qn-jingying-jingpin', name: '精英青年音色-beta', lang: '中文', gender: '男声', pinned: true, speed: 1.14 }
    })
  }), { DB: db });
  assert.equal(createBgmRes.status, 200);
  const createdBgm = await createBgmRes.json();
  assert.equal(createdBgm.video.bgmTrack.title, 'April Showers');
  assert.equal(createdBgm.video.voiceTrack.id, 'male-qn-jingying-jingpin');
  assert.equal(createdBgm.video.voiceTrack.pinned, true);

  const patchBgmRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-20261209-bgm1`, {
    method: 'PATCH',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      bgmTrack: { id: 'bgm-0002', title: '600 Light Years', style: '温暖电影氛围', audioUrl: 'https://archive.org/download/Macroform2011/b.mp3' },
      voiceTrack: { id: 'Chinese (Mandarin)_Reliable_Executive', name: '沉稳高管', lang: '中文', gender: '男声', pinned: true, speed: 1.12 }
    })
  }), { DB: db });
  assert.equal(patchBgmRes.status, 200);
  const patchedBgm = await patchBgmRes.json();
  assert.equal(patchedBgm.video.bgmTrack.id, 'bgm-0002');
  assert.equal(patchedBgm.video.bgmTrack.title, '600 Light Years');
  assert.equal(patchedBgm.video.voiceTrack.id, 'Chinese (Mandarin)_Reliable_Executive');

  const clearBgmRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-20261209-bgm1`, {
    method: 'PATCH',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ bgmTrack: null })
  }), { DB: db });
  assert.equal(clearBgmRes.status, 200);
  const clearedBgm = await clearBgmRes.json();
  assert.equal(clearedBgm.video.bgmTrack, null);
  assert.equal(clearedBgm.video.voiceTrack.id, 'Chinese (Mandarin)_Reliable_Executive');
});

test('preview cover gate rejects missing or landscape covers and preview UI prevents landscape cropping', async () => {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const {
    parseImageDimensionsBuffer,
    resolveSiblingCover,
    validatePreviewCover
  } = await import('../scripts/upload-preview-gdrive.mjs');

  function makeFakePng(w, h) {
    const buf = Buffer.alloc(24);
    buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    buf.writeUInt32BE(w, 16);
    buf.writeUInt32BE(h, 20);
    return buf;
  }

  assert.deepEqual(parseImageDimensionsBuffer(makeFakePng(1080, 1920)), { width: 1080, height: 1920, format: 'png' });
  assert.deepEqual(parseImageDimensionsBuffer(makeFakePng(1920, 1080)), { width: 1920, height: 1080, format: 'png' });

  const dir = await mkdtemp(join(tmpdir(), 'vp-cover-test-'));
  try {
    const vidPath = join(dir, 'demo.mp4');
    const portraitCover = join(dir, 'demo-封面.png');
    const landscapeCover = join(dir, 'wide-封面.png');
    await writeFile(vidPath, 'mp4');
    await writeFile(portraitCover, makeFakePng(1080, 1920));
    await writeFile(landscapeCover, makeFakePng(1920, 1080));

    assert.equal(await resolveSiblingCover(vidPath), portraitCover);
    const ok = await validatePreviewCover(portraitCover);
    assert.equal(ok.ok, true);
    assert.equal(ok.dims.height, 1920);

    await assert.rejects(() => validatePreviewCover(''), /MISSING_COVER/);
    await assert.rejects(() => validatePreviewCover(landscapeCover), /COVER_NOT_9X16_PORTRAIT/);

    const allowedWide = await validatePreviewCover(landscapeCover, { allowLandscapeCover: true });
    assert.equal(allowedWide.ok, true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }

  const vpJs = await readFile(new URL('../suishouji-preview/ip/video-preview.js', import.meta.url), 'utf8');
  const vpCss = await readFile(new URL('../suishouji-preview/ip/video-preview.css', import.meta.url), 'utf8');
  assert.ok(vpJs.includes('is-landscape'));
  assert.ok(vpJs.includes('vp-nocover-badge'));
  assert.ok(vpJs.includes('featuredOnly'));
  assert.ok(vpJs.includes('vp-toggle-featured'));
  assert.ok(vpCss.includes('.vp-thumb img.is-landscape'));
  assert.ok(vpCss.includes('.vp-featured-badge'));
});

test('media videos API persists featured and priorityLabel in D1 and GDrive modes', async () => {
  const { default: builtWorker } = await import(`../build/online-worker.mjs?feat=${Date.now()}`);
  const db = createSqliteD1();
  const headers = { 'content-type': 'application/json', 'x-workspace-id': WORKSPACE_ID, origin: ORIGIN };

  const postD1 = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'vid-20261209-feat-d1',
      title: '重点切片对比测试 D1',
      storageProvider: 'gdrive',
      externalVideoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview',
      featured: true,
      priorityLabel: '重点对比测试'
    })
  }), { DB: db });
  assert.equal(postD1.status, 200);
  const d1Saved = await postD1.json();
  assert.equal(d1Saved.video.featured, true);
  assert.equal(d1Saved.video.priorityLabel, '重点对比测试');

  const patchD1 = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-20261209-feat-d1`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ featured: false, priorityLabel: '' })
  }), { DB: db });
  assert.equal(patchD1.status, 200);
  const d1Patched = await patchD1.json();
  assert.equal(d1Patched.video.featured, false);
  assert.equal(d1Patched.video.priorityLabel, '');

  const kvStore = new Map();
  const gdEnv = {
    GDRIVE_DB_FOLDER_ID: '1fakeFolderId1234567890',
    STATE_KV: {
      async get(k, type) { return kvStore.has(k) ? (type === 'json' ? JSON.parse(kvStore.get(k)) : kvStore.get(k)) : null; },
      async put(k, v) { kvStore.set(k, typeof v === 'string' ? v : JSON.stringify(v)); }
    }
  };
  kvStore.set('v2db:media_overlay', JSON.stringify({ upserts: {}, deletes: [] }));
  const postGd = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'vid-20261209-feat-gd',
      title: '重点切片对比测试 GDrive',
      externalVideoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview',
      featured: true,
      priorityLabel: '重点查看'
    })
  }), gdEnv);
  assert.equal(postGd.status, 200);
  const gdSaved = await postGd.json();
  assert.equal(gdSaved.video.featured, true);
  assert.equal(gdSaved.video.priorityLabel, '重点查看');
});

test('media videos API normalizes requester (xisha default, preserve ruby/pp), estimatedCredits, and productionTime', async () => {
  const { default: builtWorker } = await import(`../build/online-worker.mjs?req=${Date.now()}`);
  const db = createSqliteD1();
  const headers = { 'content-type': 'application/json', 'x-workspace-id': WORKSPACE_ID, origin: ORIGIN };

  const rubyRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'vid-20261209-ruby-case',
      title: '海外达人运营测试',
      groupName: '团队派单 · Ruby',
      storageProvider: 'gdrive',
      externalVideoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview',
      durationText: '03:02'
    })
  }), { DB: db });
  assert.equal(rubyRes.status, 200);
  const rubyVideo = (await rubyRes.json()).video;
  assert.equal(rubyVideo.requester, 'ruby');
  assert.equal(rubyVideo.estimatedCredits, 0);
  assert.match(rubyVideo.productionTime, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);

  const ppRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'vid-20261209-pp-case',
      title: 'Flow 漫剧测试',
      groupName: '猫狗BD系列',
      requester: 'PP',
      storageProvider: 'gdrive',
      externalVideoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview',
      durationText: '0:16',
      specText: '1080×1920 · Google Flow Veo 3.1 Fast'
    })
  }), { DB: db });
  assert.equal(ppRes.status, 200);
  const ppVideo = (await ppRes.json()).video;
  assert.equal(ppVideo.requester, 'pp');
  assert.equal(ppVideo.estimatedCredits, 20);

  const otherRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'vid-20261209-other-case',
      title: '普通任务测试',
      requester: 'someone-else',
      storageProvider: 'gdrive',
      externalVideoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview',
      estimatedCredits: 35,
      productionTime: '2026-12-09 19:39'
    })
  }), { DB: db });
  assert.equal(otherRes.status, 200);
  const otherVideo = (await otherRes.json()).video;
  assert.equal(otherVideo.requester, 'xisha');
  assert.equal(otherVideo.estimatedCredits, 35);
  assert.equal(otherVideo.productionTime, '2026-12-09 19:39');

  const patchRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-20261209-other-case`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ requester: 'ruby', estimatedCredits: 12 })
  }), { DB: db });
  assert.equal(patchRes.status, 200);
  const patched = (await patchRes.json()).video;
  assert.equal(patched.requester, 'ruby');
  assert.equal(patched.estimatedCredits, 12);

  // Confirm actualCredits + syncGoogleOneLedger on D1
  const actualD1Res = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-20261209-other-case`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ actualCredits: 24, creditsSource: 'actual' })
  }), { DB: db });
  assert.equal(actualD1Res.status, 200);
  const actualD1 = (await actualD1Res.json()).video;
  assert.equal(actualD1.actualCredits, 24);
  assert.equal(actualD1.creditsSource, 'actual');
  assert.equal(actualD1.estimatedCredits, 24);

  // Verify GDrive UTC->Beijing (+8h) conversion, already-Beijing legacy guard, and notes false-positive isolation
  const kvStore = new Map();
  const gdEnv = {
    GDRIVE_DB_FOLDER_ID: '1fakeFolderId1234567890',
    GDRIVE_FETCH_OVERRIDE: {
      conversations: {},
      videos: {
        videos: [
          {
            id: 'vid-20261209-utc-check',
            title: '比高 1:1 暗黑科技 [v6] Remotion版',
            notes: '盲审建议：后续可考虑补充 Google Flow 3D 素材',
            externalVideoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview',
            createdAt: '2026-12-09 12:39:15',
            updatedAt: '2026-12-09 12:39:15'
          },
          {
            id: 'vid-20261209-local-legacy',
            title: '本地北京时间遗留记录',
            externalVideoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview',
            createdAt: '2026-12-09 19:39:00',
            updatedAt: '2026-12-09 12:27:03'
          }
        ]
      }
    },
    STATE_KV: {
      async get(k, type) { return kvStore.has(k) ? (type === 'json' ? JSON.parse(kvStore.get(k)) : kvStore.get(k)) : null; },
      async put(k, v) { kvStore.set(k, typeof v === 'string' ? v : JSON.stringify(v)); }
    }
  };
  kvStore.set('v2db:media_overlay', JSON.stringify({ upserts: {}, deletes: [] }));
  const gdList = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`), gdEnv)).json();
  const utcVid = gdList.videos.find(v => v.id === 'vid-20261209-utc-check');
  const localVid = gdList.videos.find(v => v.id === 'vid-20261209-local-legacy');
  assert.equal(utcVid.productionTime, '2026-12-09 20:39');
  assert.equal(utcVid.estimatedCredits, 0);
  assert.equal(localVid.productionTime, '2026-12-09 19:39');

  // Verify GDrive PATCH actualCredits + syncGoogleOneLedger updates /api/credits/live
  const gdPatchRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-20261209-utc-check`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ actualCredits: 18, creditsSource: 'actual', syncGoogleOneLedger: true })
  }), gdEnv);
  assert.equal(gdPatchRes.status, 200);
  const gdPatched = await gdPatchRes.json();
  assert.equal(gdPatched.video.actualCredits, 18);
  assert.equal(gdPatched.video.creditsSource, 'actual');
  assert.equal(gdPatched.credits?.googleMeta?.remaining, 24982);
  assert.ok(gdPatched.credits?.perVideoCredits?.some(x => x.videoId === 'vid-20261209-utc-check' && x.credits === 18));
});

test('sample-review and publish-schedule assets load cleanly and persist human-review & publish-schedule metadata in both D1 and GDrive modes', async () => {
  const { default: builtWorker } = await import(`../build/online-worker.mjs?sr_ps=${Date.now()}`);
  for (const asset of ['/ip/sample-review.js', '/ip/publish-schedule.js', '/ip/sample-review.css']) {
    const res = await builtWorker.fetch(new Request(`${ORIGIN}${asset}`), {});
    assert.equal(res.status, 200, `${asset} served cleanly`);
  }
  const srJs = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/sample-review.js`), {})).text();
  assert.ok(srJs.includes('sr-score-badge'), 'sample-review renders score badge');
  assert.ok(srJs.includes('自评'), 'sample-review displays self-eval score');
  const html = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/index.html`), {})).text();
  assert.ok(html.includes('data-view="sample-review"'));
  assert.ok(html.includes('data-view="publish-schedule"'));
  assert.ok(html.includes('id="sample-review"'));
  assert.ok(html.includes('id="publish-schedule"'));
  assert.ok(html.indexOf('data-view="video-preview"') < html.indexOf('data-view="sample-review"'));
  assert.ok(html.indexOf('data-view="sample-review"') < html.indexOf('data-view="publish-schedule"'));
  assert.ok(html.indexOf('data-view="publish-schedule"') < html.indexOf('data-view="materials"'));

  const headers = {
    'content-type': 'application/json',
    origin: ORIGIN,
    'x-workspace-id': '12345678-1234-4123-8123-123456789abc'
  };
  const db = createSqliteD1();
  const postRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'vid-sample-review-01',
      title: '人工智能反向操作样片',
      status: '待审片',
      storageProvider: 'gdrive',
      externalVideoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview',
      qaSummary: 'PASS · 1080x1920 60fps · -14.8 LUFS'
    })
  }), { DB: db });
  assert.equal(postRes.status, 200);

  // Human approves sample -> moves cleanly to publish schedule
  const approveRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-sample-review-01`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      status: '审核通过',
      approvedBy: '我',
      reviewFeedback: '开头3秒很炸，音画对齐到位'
    })
  }), { DB: db });
  assert.equal(approveRes.status, 200);
  const approvedVid = (await approveRes.json()).video;
  assert.equal(approvedVid.status, '审核通过');
  assert.equal(approvedVid.approvedBy, '我');
  assert.ok(approvedVid.approvedAt);
  assert.equal(approvedVid.qaSummary, 'PASS · 1080x1920 60fps · -14.8 LUFS');

  // Schedule then publish
  const schedRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-sample-review-01`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      status: '已排期',
      publishPlatform: '抖音',
      publishScheduleAt: '2026-12-10T19:00',
      publishAccount: '视频分身 1 号 · home-publish'
    })
  }), { DB: db });
  assert.equal(schedRes.status, 200);
  const schedVid = (await schedRes.json()).video;
  assert.equal(schedVid.status, '已排期');
  assert.equal(schedVid.publishPlatform, '抖音');
  assert.equal(schedVid.publishScheduleAt, '2026-12-10T19:00');
});

test('sample-review revision requeues linked canvas project to 1.3 video, media_overlay uses atomic D1 CAS, and gdrive-stream falls back to OAuth', async () => {
  const { default: builtWorker } = await import(`../build/online-worker.mjs?sr_requeue=${Date.now()}`);
  const db = createSqliteD1();
  const kvStore = new Map();
  const env = {
    DB: db,
    GDRIVE_FETCH_OVERRIDE: {
      videos: [],
      canvas: [],
      benchmarks: [],
      conversations: [],
      bgm: []
    },
    STATE_KV: {
      async get(k, type) { return kvStore.has(k) ? (type === 'json' ? JSON.parse(kvStore.get(k)) : kvStore.get(k)) : null; },
      async put(k, v) { kvStore.set(k, typeof v === 'string' ? v : JSON.stringify(v)); }
    }
  };
  const headers = {
    'content-type': 'application/json',
    origin: ORIGIN,
    'x-workspace-id': '12345678-1234-4123-8123-123456789abc'
  };

  // Seed linked video + completed canvas project
  await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'vid-rev-link-1',
      title: '退回返工测试视频',
      status: '待审片',
      storageProvider: 'gdrive',
      externalVideoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview'
    })
  }), env);

  await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'cp-rev-link-1',
      title: '退回返工画布',
      queueStatus: 'completed',
      stage: 'done',
      currentStep: 'done',
      linkedVideoId: 'vid-rev-link-1',
      nodes: [],
      edges: []
    })
  }), env);

  // Concurrent video creates preserve both in D1 media_overlay
  await Promise.all([
    builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: 'vid-cas-a',
        title: '并发视频A',
        status: '待审片',
        storageProvider: 'gdrive',
        externalVideoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYa/preview'
      })
    }), env),
    builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: 'vid-cas-b',
        title: '并发视频B',
        status: '待审片',
        storageProvider: 'gdrive',
        externalVideoUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYb/preview'
      })
    }), env)
  ]);
  const listAfterCas = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos`), env)).json();
  assert.ok(listAfterCas.videos.some(v => v.id === 'vid-cas-a'));
  assert.ok(listAfterCas.videos.some(v => v.id === 'vid-cas-b'));

  // PATCH video to 需修改 -> automatically requeues linked canvas project
  const revRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/videos/vid-rev-link-1`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      status: '需修改',
      reviewFeedback: '00:12 BGM压过人声，需重新混音'
    })
  }), env);
  assert.equal(revRes.status, 200);
  const revData = await revRes.json();
  assert.deepEqual(revData.requeuedProjectIds, ['cp-rev-link-1']);

  const canvasAfterRev = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), env)).json();
  const requeuedProj = canvasAfterRev.projects.find(p => p.id === 'cp-rev-link-1');
  assert.equal(requeuedProj.queueStatus, 'processing');
  assert.equal(requeuedProj.stage, 'video');
  assert.equal(requeuedProj.currentStep, 'video');
  assert.equal(requeuedProj.runnerState, 'revision_requested');
  assert.equal(requeuedProj.dispatchMode, 'auto');
  assert.equal(requeuedProj.claimedBy, '');

  // gdrive-stream falls back to OAuth when anonymous endpoint fails / returns HTML
  const oauthEnv = {
    RUNNER_DRIVE_TOKEN: 'drv-tok',
    GDRIVE_OAUTH_CLIENT_ID: 'cid',
    GDRIVE_OAUTH_CLIENT_SECRET: 'csec',
    GDRIVE_OAUTH_REFRESH_TOKEN: 'rtok',
    DRIVE_FETCH: async (url) => {
      if (String(url).includes('oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'oauth-acc-123', expires_in: 3600 }), { status: 200 });
      }
      if (String(url).includes('googleapis.com/drive/v3/files/')) {
        return new Response('mp4-bytes', { status: 200, headers: { 'content-type': 'video/mp4' } });
      }
      return new Response('not found', { status: 404 });
    }
  };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('drive.usercontent.google.com')) {
      return new Response('<html>quota warning</html>', { status: 200, headers: { 'content-type': 'text/html' } });
    }
    return origFetch(url, opts);
  };
  try {
    const streamRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/gdrive-stream/1AbCdEfGhIjKlMnOpQrStUvWxYz`), oauthEnv);
    assert.equal(streamRes.status, 200);
    assert.equal(await streamRes.text(), 'mp4-bytes');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('studio status alias works and video-preview jumps to Google Drive while sample-review keeps inline + iframe fallback', async () => {
  const { readFile } = await import('node:fs/promises');
  const { default: builtWorker } = await import('../build/online-worker.mjs');
  const statusNoStoreRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/studio/status`), { EVERYINFRA_API_KEY: 'k1', GEMINI_API_KEY: 'k2' });
  assert.equal(statusNoStoreRes.status, 200);
  const statusNoStore = await statusNoStoreRes.json();
  assert.equal(statusNoStore.everyinfra, true);
  assert.equal(statusNoStore.bailian, true);
  assert.equal(statusNoStore.storage, false);

  const statusRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/studio/status`), {
    EVERYINFRA_API_KEY: 'k1',
    GEMINI_API_KEY: 'k2',
    STATE_KV: { get: async () => null }
  });
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();
  assert.equal(statusJson.storage, true);

  const vpJs = await readFile(new URL('../suishouji-preview/ip/video-preview.js', import.meta.url), 'utf8');
  assert.ok(vpJs.includes('https://drive.google.com/file/d/${driveId}/view'));
  assert.ok(vpJs.includes('data-vp-review'));

  const srJs = await readFile(new URL('../suishouji-preview/ip/sample-review.js', import.meta.url), 'utf8');
  assert.ok(srJs.includes('sr-dlg-gdrive'));
  assert.ok(srJs.includes('https://drive.google.com/file/d/${driveId}/preview'));
});
