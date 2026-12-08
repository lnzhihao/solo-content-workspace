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

test('ProcessingUtils summarizes concurrency, model/API consumption, partitioning, and instructions', async () => {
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
    {
      id: 'p-act2',
      title: '并发二号',
      workDate: '2026-12-08',
      stage: 'video',
      queueStatus: 'processing',
      currentStep: 'video',
      queueOrder: 10,
      nodes: [{ kind: 'clip', modelSpec: 'Google Flow Frames to Video · Veo 3.1 Fast · 9:16' }]
    },
    {
      id: 'p-act3',
      title: '蝉镜口播三号',
      workDate: '2026-12-08',
      stage: 'video',
      queueStatus: 'processing',
      currentStep: 'video',
      queueOrder: 15,
      nodes: [{ kind: 'clip', modelSpec: '蝉镜定制形象 C-123' }]
    },
    {
      id: 'p-post',
      title: '后期配音四号',
      workDate: '2026-12-08',
      stage: 'post',
      queueStatus: 'processing',
      currentStep: 'post',
      queueOrder: 25,
      voiceSpec: 'MiniMax 克隆音色 xisha_ip_20261208'
    },
    { id: 'p-rev', title: '待定稿三号', workDate: '2026-12-08', stage: 'script', queueStatus: 'waiting_review', currentStep: 'script', queueOrder: 5 }
  ];

  const summary = U.summarizePipeline(items, 3);
  assert.equal(summary.maxConcurrency, 3);
  assert.equal(summary.activeConcurrency, 4);
  assert.equal(summary.availableSlots, 0);
  assert.equal(summary.isOverCapacity, true);
  assert.equal(summary.counts.total, 7);
  assert.equal(summary.counts.processing, 4);
  assert.equal(summary.counts.waitingReview, 1);
  assert.equal(summary.counts.queued, 1);
  assert.equal(summary.counts.completed, 1);
  assert.equal(summary.activeItems[0].id, 'p-act2');
  assert.equal(summary.activeItems[0].pct, 60);

  // resolveStepResource checks
  const imgRes = U.resolveStepResource(items[2], 'image');
  assert.equal(imgRes.model, 'Gemini 2.5 Flash Image');
  assert.equal(imgRes.isConsuming, true);

  const flowRes = U.resolveStepResource(items[3], 'video');
  assert.equal(flowRes.model, 'Veo 3.1 Fast');
  assert.equal(flowRes.api, 'POST labs.google/fx/tools/flow');
  assert.equal(flowRes.isConsuming, true);

  const cjRes = U.resolveStepResource(items[4], 'video');
  assert.equal(cjRes.model, '蝉镜数字人');
  assert.equal(cjRes.api, 'POST api.chanjing.cc/open/v1/create_video');
  assert.equal(cjRes.billingTag, '时长消耗');

  const postRes = U.resolveStepResource(items[5], 'post');
  assert.equal(postRes.model, 'MiniMax speech-2.8-turbo');
  assert.equal(postRes.api, 'POST api.minimaxi.com/v1/t2a_v2');
  assert.equal(postRes.isConsuming, true);

  const queuedRes = U.resolveStepResource(items[1], 'queued');
  assert.equal(queuedRes.isConsuming, false);
  assert.equal(queuedRes.api, '无消耗');

  // summarizeActiveConsumption checks
  const consumption = U.summarizeActiveConsumption(items);
  assert.equal(consumption.activeCount, 4);
  assert.equal(consumption.backlogCount, 1);
  assert.equal(consumption.completedCount, 1);
  assert.ok(consumption.activeModels.some(m => m.name === 'Veo 3.1 Fast' && m.count === 1));
  assert.ok(consumption.activeModels.some(m => m.name === '蝉镜数字人' && m.count === 1));
  assert.ok(consumption.activeModels.some(m => m.name === 'MiniMax speech-2.8-turbo' && m.count === 1));
  assert.ok(consumption.activeApis.some(a => a.api === 'POST labs.google/fx/tools/flow'));
  assert.ok(consumption.activeApis.some(a => a.api === 'POST api.chanjing.cc/open/v1/create_video'));
  assert.ok(consumption.activeApis.some(a => a.api === 'POST api.minimaxi.com/v1/t2a_v2'));

  // partitionProjects checks
  const parts = U.partitionProjects(items);
  assert.deepEqual(Array.from(parts.backlog.map(x => x.id)), ['p-q2']);
  assert.deepEqual(Array.from(parts.active.map(x => x.id)), ['p-act2', 'p-act3', 'p-act1', 'p-post', 'p-rev']);
  assert.deepEqual(Array.from(parts.completed.map(x => x.id)), ['p-done']);

  // summarizeUsageTotals checks
  const usageTotals = U.summarizeUsageTotals([
    { usageMetrics: { tokensIn: 1200, tokensOut: 400, chanjingBeans: 86, minimaxChars: 310, costUsd: 0.05, googleUltraIncluded: true } },
    { usageMetrics: { tokensIn: 800, tokensOut: 200, chanjingBeans: 74, costUsd: 0.02 } }
  ]);
  assert.equal(usageTotals.trackedProjects, 2);
  assert.equal(usageTotals.totalTokens, 2600);
  assert.equal(usageTotals.chanjingBeans, 160);
  assert.equal(usageTotals.minimaxChars, 310);
  assert.equal(usageTotals.ultraIncludedCount, 1);

  const cmd = U.buildQueueInstruction(items[2], 2, summary);
  assert.ok(cmd.includes('[加工中心 · 1:1 流水线任务]'));
  assert.ok(cmd.includes('模型：Gemini 2.5 Flash Image'));
  assert.ok(cmd.includes('此阶段不同步飞书'));
});

test('canvas API persists queueStatus, queueOrder, currentStep, activeModel, activeApi, and source metadata', async () => {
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
      stepNote: '待加工库排队',
      activeModel: 'Veo 3.1 Fast',
      activeApi: 'POST labs.google/fx/tools/flow',
      sourceUrl: 'https://www.douyin.com/video/7400000000000000001',
      sourceCoverUrl: '/ip/frames/sample1.webp',
      sourceLikes: 12345,
      sourcePlatform: '抖音',
      sourceAuthor: '对标作者A',
      usageMetrics: { chanjingBeans: 86, minimaxChars: 240, googleUltraIncluded: true },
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
  assert.equal(saved.project.activeModel, 'Veo 3.1 Fast');
  assert.equal(saved.project.activeApi, 'POST labs.google/fx/tools/flow');
  assert.equal(saved.project.sourcePlatform, '抖音');
  assert.equal(saved.project.sourceAuthor, '对标作者A');
  assert.equal(saved.project.sourceUrl, 'https://www.douyin.com/video/7400000000000000001');
  assert.equal(saved.project.sourceCoverUrl, '/ip/frames/sample1.webp');
  assert.equal(saved.project.sourceLikes, 12345);
  assert.equal(saved.project.usageMetrics.chanjingBeans, 86);
  assert.equal(saved.project.usageMetrics.googleUltraIncluded, true);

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

test('built online worker bundles animated flowchart, backlog view, and updated navigation order', async () => {
  const { default: builtWorker } = await import(`../build/online-worker.mjs?pc=${Date.now()}`);

  for (const path of ['/ip/processing-utils.js', '/ip/processing-center.js', '/ip/processing-center.css']) {
    const res = await builtWorker.fetch(new Request(`${ORIGIN}${path}`), {});
    assert.equal(res.status, 200, `${path} bundled`);
  }

  const css = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/processing-center.css`), {})).text();
  assert.ok(css.includes('.pc-flow'));
  assert.ok(css.includes('@keyframes pc-flow-dash'));
  assert.ok(css.includes('@keyframes pc-pulse-ring'));

  const js = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/processing-center.js`), {})).text();
  assert.ok(js.includes('processing-backlog'));
  assert.ok(js.includes('消耗中 API'));
  assert.ok(js.includes('运行模型'));

  const html = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/index.html`), {})).text();
  const dataPos = html.indexOf('data-view="data"');
  const pbPos = html.indexOf('data-view="processing-backlog"');
  const pcPos = html.indexOf('data-view="processing-center"');
  const vpPos = html.indexOf('data-view="video-preview"');
  assert.ok(dataPos !== -1 && pbPos !== -1 && pcPos !== -1 && vpPos !== -1);
  assert.ok(dataPos < pbPos && pbPos < pcPos && pcPos < vpPos, '爆款素材榜 -> 待加工库 -> 加工中心 -> 内容预览');
  assert.ok(html.includes('爆款素材榜'));
  assert.ok(html.includes('待加工库'));
  assert.ok(html.includes('id="processing-backlog"'));
  assert.ok(html.includes('id="processing-center"'));
});
