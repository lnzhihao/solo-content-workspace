import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { DatabaseSync } from 'node:sqlite';

const workerSource = (await readFile(new URL('../src/server/worker-template.mjs', import.meta.url), 'utf8')).replace('__ASSET_MAP__', '{}');
const worker = (await import(`data:text/javascript;base64,${Buffer.from(workerSource).toString('base64')}`)).default;

function createSqliteD1() {
  const db = new DatabaseSync(':memory:');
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

test('ProcessingUtils summarizes concurrency, step distribution, queue ordering, and instructions', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;
  assert.ok(U, 'ProcessingUtils exported');
  assert.equal(U.STEPS.length, 6);
  assert.equal(U.clampConcurrency(null, 3), 3);
  assert.equal(U.clampConcurrency(undefined, 3), 3);
  assert.equal(U.clampConcurrency('', 3), 3);

  const items = [
    { id: 'p-done', title: '已交付视频', workDate: '2026-12-08', stage: 'done', status: '已出片', queueStatus: 'completed', currentStep: 'done', queueOrder: 10 },
    { id: 'p-q2', title: '排队二号', workDate: '2026-12-08', stage: 'queued', queueStatus: 'queued', currentStep: 'queued', queueOrder: 30 },
    { id: 'p-act1', title: '并发一号', workDate: '2026-12-08', stage: 'image', queueStatus: 'processing', currentStep: 'image', queueOrder: 20, stepNote: '首帧叠图通过' },
    { id: 'p-act2', title: '并发二号', workDate: '2026-12-08', stage: 'video', queueStatus: 'processing', currentStep: 'video', queueOrder: 10, stepNote: 'Veo 渲染中' },
    { id: 'p-rev', title: '待定稿三号', workDate: '2026-12-08', stage: 'script', queueStatus: 'waiting_review', currentStep: 'script', queueOrder: 5 }
  ];

  const summary = U.summarizePipeline(items, 3);
  assert.equal(summary.maxConcurrency, 3);
  assert.equal(summary.activeConcurrency, 2);
  assert.equal(summary.availableSlots, 1);
  assert.equal(summary.isOverCapacity, false);
  assert.equal(summary.counts.total, 5);
  assert.equal(summary.counts.processing, 2);
  assert.equal(summary.counts.waitingReview, 1);
  assert.equal(summary.counts.queued, 1);
  assert.equal(summary.counts.completed, 1);
  assert.equal(summary.byStep.image, 1);
  assert.equal(summary.byStep.video, 1);
  assert.equal(summary.byStep.script, 1);
  assert.equal(summary.byStep.queued, 1);
  assert.equal(summary.byStep.done, 1);
  assert.equal(summary.activeItems[0].id, 'p-act2');
  assert.equal(summary.activeItems[0].pct, 60);

  const sorted = U.sortQueue(items);
  assert.deepEqual(Array.from(sorted.map(x => x.id)), ['p-act2', 'p-act1', 'p-rev', 'p-q2', 'p-done']);
  assert.equal(U.nextStepOf('image').key, 'video');

  const cmd = U.buildQueueInstruction(items[2], 2, summary);
  assert.ok(cmd.includes('[加工中心 · 1:1 流水线任务]'));
  assert.ok(cmd.includes('当前并发槽位：2/3'));
  assert.ok(cmd.includes('② Gemini 1:1 生图'));
  assert.ok(cmd.includes('此阶段不同步飞书'));
});

test('canvas API persists queueStatus, queueOrder, currentStep, stepNote, and source metadata', async () => {
  const env = { DB: createSqliteD1() };
  const postRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      id: 'cp-20261208-queue1',
      title: '竞品对标入队测试',
      workDate: '2026-12-08',
      stage: 'queued',
      queueStatus: 'queued',
      queueOrder: 25,
      currentStep: 'queued',
      stepNote: '等待 0 积分拉片',
      sourceUrl: 'https://www.douyin.com/video/7400000000000000001',
      sourcePlatform: '抖音',
      sourceAuthor: '对标作者A',
      nodes: [],
      edges: []
    })
  }), env);
  assert.equal(postRes.status, 200);
  const saved = await postRes.json();
  assert.equal(saved.project.stage, 'queued');
  assert.equal(saved.project.queueStatus, 'queued');
  assert.equal(saved.project.queueOrder, 25);
  assert.equal(saved.project.currentStep, 'queued');
  assert.equal(saved.project.stepNote, '等待 0 积分拉片');
  assert.equal(saved.project.sourcePlatform, '抖音');
  assert.equal(saved.project.sourceAuthor, '对标作者A');
  assert.equal(saved.project.sourceUrl, 'https://www.douyin.com/video/7400000000000000001');

  // Verify unsafe javascript: sourceUrl is stripped on save
  const postUnsafe = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      id: 'cp-20261208-queue2',
      title: '后期合成阶段测试',
      workDate: '2026-12-08',
      stage: 'post',
      queueStatus: 'processing',
      currentStep: 'post',
      sourceUrl: 'javascript:alert(1)',
      gates: { scriptApproved: true, imagesApproved: true, videoReady: true },
      nodes: [],
      edges: []
    })
  }), env);
  assert.equal(postUnsafe.status, 200);
  const unsafeData = await postUnsafe.json();
  assert.equal(unsafeData.project.stage, 'post');
  assert.equal(unsafeData.project.sourceUrl, '');
});

test('built online worker bundles processing-center assets and places navigation between data and video-preview', async () => {
  const { default: builtWorker } = await import(`../build/online-worker.mjs?pc=${Date.now()}`);

  for (const path of ['/ip/processing-utils.js', '/ip/processing-center.js', '/ip/processing-center.css']) {
    const res = await builtWorker.fetch(new Request(`${ORIGIN}${path}`), {});
    assert.equal(res.status, 200, `${path} bundled`);
  }

  const html = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/index.html`), {})).text();
  const dataPos = html.indexOf('data-view="data"');
  const pcPos = html.indexOf('data-view="processing-center"');
  const vpPos = html.indexOf('data-view="video-preview"');
  assert.ok(dataPos !== -1 && pcPos !== -1 && vpPos !== -1);
  assert.ok(dataPos < pcPos && pcPos < vpPos, '加工中心位于抓取看板与内容预览中间');
  assert.ok(html.includes('id="processing-center"'));
  assert.ok(html.includes('processing-utils.js'));
  assert.ok(html.includes('processing-center.js'));
});
