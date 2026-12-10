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
  assert.equal(U.STEPS.length, 10);
  assert.deepEqual(Array.from(U.MANDATORY_STEP_KEYS), [
    'queued', 'deconstruct', 'script', 'image', 'video', 'voice', 'bgm', 'post', 'qa', 'done'
  ]);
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
      stage: 'voice',
      queueStatus: 'processing',
      currentStep: 'voice',
      queueOrder: 25,
      voiceSpec: 'MiniMax 沉稳男声 male-qn-jingying-jingpin'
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
  assert.equal(summary.activeItems[0].pct, 50);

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

  const voiceRes = U.resolveStepResource(items[5], 'voice');
  assert.equal(voiceRes.model, 'MiniMax speech-2.8-turbo');
  assert.equal(voiceRes.api, 'POST api.minimaxi.com/v1/t2a_v2');
  assert.equal(voiceRes.isConsuming, true);

  const bgmRes = U.resolveStepResource(items[5], 'bgm');
  assert.equal(bgmRes.model, '2000首免费轻音乐');
  assert.equal(bgmRes.api, 'GET /api/bgm/library');

  const postRes = U.resolveStepResource(items[5], 'post');
  assert.equal(postRes.model, 'FFmpeg -14.8 LUFS');
  assert.equal(postRes.api, 'local://ffmpeg-remotion');

  const qaRes = U.resolveStepResource(items[5], 'qa');
  assert.equal(qaRes.model, 'ROI + 盲审≥88');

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
  assert.ok(cmd.includes('[视频加工厂 · 1:1 双工厂流水线任务]'));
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
  assert.ok(css.includes('.pb-card-grid'));
  assert.ok(css.includes('.pc-overview-board'));
  assert.ok(css.includes('.pc-sys-card'));
  assert.ok(css.includes('@keyframes pc-flow-dash'));
  assert.ok(css.includes('@keyframes pc-pulse-ring'));

  const js = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/processing-center.js`), {})).text();
  assert.ok(js.includes('processing-backlog'));
  assert.ok(js.includes('script-factory'));
  assert.ok(js.includes('免费轻音乐库'));
  assert.ok(js.includes('全库素材总览'));
  assert.ok(js.includes('强相关过滤'));
  assert.ok(js.includes('放入剧本加工'));
  assert.ok(js.includes('放入视频加工'));
  assert.ok(js.includes('待加工库'));
  assert.ok(js.includes('剧本加工厂'));
  assert.ok(js.includes('视频加工厂'));
  assert.ok(js.includes('6板块 Excel 剧本工作台'));
  assert.ok(js.includes('支持拖拽排序'));
  assert.ok(js.includes('Google 套餐直出'));
  assert.ok(js.includes('renderWorkflowDetailDrawer'));
  assert.ok(js.includes('pc-ring-stadium'));
  assert.ok(js.includes('pc-ring-node'));
  assert.ok(js.includes('视频生产 7 步闭环'));
  assert.ok(js.includes('盲审&lt;88打回'));
  assert.ok(js.includes('FFmpeg -14.8 LUFS'));
  assert.ok(js.includes('pc-skills-used-row'));

  const html = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/index.html`), {})).text();
  const dataPos = html.indexOf('data-view="data"');
  const pbPos = html.indexOf('data-view="processing-backlog"');
  const sfPos = html.indexOf('data-view="script-factory"');
  const pcPos = html.indexOf('data-view="processing-center"');
  const vpPos = html.indexOf('data-view="video-preview"');
  assert.ok(dataPos !== -1 && pbPos !== -1 && sfPos !== -1 && pcPos !== -1 && vpPos !== -1);
  assert.ok(dataPos < pbPos && pbPos < sfPos && sfPos < pcPos && pcPos < vpPos, '爆款素材榜 -> 待加工库 -> 剧本加工厂 -> 视频加工厂 -> 样片审核');
  assert.ok(html.includes('爆款素材榜'));
  assert.ok(html.includes('待加工库'));
  assert.ok(html.includes('剧本加工厂'));
  assert.ok(html.includes('视频加工厂'));
  assert.ok(html.includes('id="processing-backlog"'));
  assert.ok(html.includes('id="script-factory"'));
  assert.ok(html.includes('id="processing-center"'));
});

test('ProcessingUtils handles backlog card parsing, visual fallback, Google Ultra detection, and workbench overview', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;

  // parseBacklogTitle
  const parsed = U.parseBacklogTitle('SCH-1210-PM · TP-004_2026美区TK美妆家居真实报价红黑榜（2026-12-10 晚场 19:00）');
  assert.equal(parsed.cleanTitle, 'TP-004_2026美区TK美妆家居真实报价红黑榜');
  assert.equal(parsed.slotLabel, '12-10 晚场 19:00');
  assert.equal(parsed.topicCode, 'TP-004');
  assert.equal(U.formatLikesCompact(143196), '14.3万');
  assert.equal(U.formatLikesCompact(8780), '8,780');
  assert.equal(U.formatLikesCompact(null), '');

  // resolveBacklogVisual: fallback from sourceUrl -> MatrixSamples -> MaterialFrameIds
  const sample = { id: '7713489318777605419', url: 'https://www.douyin.com/video/7713489318777605419', likes: 143196 };
  const visFallback = U.resolveBacklogVisual(
    { id: 'p1', sourceUrl: 'https://www.douyin.com/video/7713489318777605419?from=share' },
    {
      samplesByUrl: new Map([[sample.url, sample]]),
      sampleList: [sample],
      frameIds: new Set(['7713489318777605419']),
      videosById: new Map()
    }
  );
  assert.equal(visFallback.coverUrl, '/ip/frames/7713489318777605419.webp');
  assert.equal(visFallback.sourceLikes, 143196);

  // isGoogleUltraDirect
  assert.equal(U.isGoogleUltraDirect({ activeModel: 'Veo 3.1 Fast', activeApi: 'Google Flow' }), true);
  assert.equal(U.isGoogleUltraDirect({ groupName: '猫狗BD系列' }), true);
  assert.equal(U.isGoogleUltraDirect({ usageMetrics: { googleUltraIncluded: true } }), true);
  assert.equal(U.isGoogleUltraDirect({ activeModel: 'MiniMax speech-2.8-turbo', activeApi: 'Google Drive' }), false);

  // summarizeWorkbenchOverview (with API 核账 input/output & date filter)
  const overview = U.summarizeWorkbenchOverview(
    [
      {
        id: 'p1',
        workDate: '2026-12-08',
        stage: 'done',
        queueStatus: 'completed',
        linkedVideoId: 'v1',
        activeModel: 'Veo 3.1 Fast',
        usageMetrics: { tokensIn: 1000, tokensOut: 500, chanjingBeans: 80, googleUltraIncluded: true }
      },
      {
        id: 'p2',
        workDate: '2026-12-09',
        stage: 'queued',
        queueStatus: 'queued',
        usageMetrics: { tokensIn: 200, tokensOut: 100 }
      }
    ],
    [
      { id: 'v1', workDate: '2026-12-08', groupName: '猫狗BD系列', specText: 'Google Flow Veo 3.1 Fast' },
      { id: 'v2', workDate: '2026-12-09', groupName: '日更排期', specText: '蝉镜数字人' }
    ],
    {
      selectedDate: '2026-12-08',
      maxConcurrency: 3,
      resources: [
        {
          type: 'API 核账',
          report: {
            provider: 'DeepSeek',
            currency: 'CNY',
            asOf: '2026-12-08T12:00:00+08:00',
            models: [{ name: 'deepseek-chat', calls: 10, input: 4000, output: 1500, cost: 0.1 }]
          }
        }
      ],
      syncedUsage: { chanjingRemainingBeans: 1008, everyinfraBalanceUsd: 99.44 }
    }
  );
  assert.deepEqual(Array.from(overview.dates), ['2026-12-09', '2026-12-08']);
  assert.equal(overview.output.totalVideos, 1);
  assert.equal(overview.output.googleUltraVideos, 1);
  assert.equal(overview.tokens.projectTokensIn, 1000);
  assert.equal(overview.tokens.projectTokensOut, 500);
  assert.equal(overview.tokens.ledgerInputTokens, 4000);
  assert.equal(overview.tokens.ledgerOutputTokens, 1500);
  assert.equal(overview.tokens.totalTokens, 7000);
  assert.equal(overview.billing.chanjingBeans, 80);
});

test('local-media-accelerator validates safe paths, range headers, and macOS memory parsers', async () => {
  const mod = await import('../scripts/local-media-accelerator.mjs');
  assert.deepEqual(mod.parseRangeHeader('bytes=0-1023', 5000), { start: 0, end: 1023 });
  assert.deepEqual(mod.parseRangeHeader('bytes=4000-', 5000), { start: 4000, end: 4999 });
  assert.deepEqual(mod.parseRangeHeader('bytes=-500', 5000), { start: 4500, end: 4999 });
  assert.deepEqual(mod.parseRangeHeader('bytes=6000-7000', 5000), { invalid: true });

  await assert.rejects(() => mod.validateSafeMediaPath('/etc/passwd'), /UNSUPPORTED_EXTENSION|PATH_OUTSIDE_WHITELIST/);
  await assert.rejects(() => mod.validateSafeMediaPath('/Users/linzhihao/Desktop/视频生成/../../.ssh/id_rsa'), /UNSUPPORTED_EXTENSION|PATH_OUTSIDE_WHITELIST/);
  await assert.rejects(() => mod.validateSafeMediaPath('/tmp/evil.mp4'), /PATH_OUTSIDE_WHITELIST/);

  const vm = mod.parseVmStat('Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages active: 200000.\nPages wired down: 100000.\nPages occupied by compressor: 50000.');
  assert.equal(vm.pageSize, 16384);
  assert.equal(vm.active, 200000);
  assert.equal(vm.wired, 100000);
  assert.equal(vm.compressor, 50000);
  assert.equal(mod.parseSwapUsage('vm.swapusage: total = 1024.00M  used = 77.50M  free = 946.50M'), 77.5);
  assert.equal(mod.parseSwapUsage('vm.swapusage: total = 2.00G  used = 1.50G  free = 0.50G'), 1536);
});

test('worker supports excludeDrama filter, 5-stage benchmark enqueue, system catalog/logs, and markdown profile storage', async () => {
  const db = createSqliteD1();
  const kvStore = new Map();
  const env = {
    DB: db,
    STATE_KV: {
      async get(k) { return kvStore.get(k) ?? null; },
      async put(k, v) { kvStore.set(k, v); }
    }
  };

  const writeHeaders = {
    'content-type': 'application/json',
    origin: ORIGIN,
    'x-workspace-id': WORKSPACE_ID
  };

  // Seed 2 benchmarks: 1 AI drama (excluded by default) + 1 AI tool tutorial
  const seedRes = await worker.fetch(new Request(`${ORIGIN}/api/benchmarks/batch`, {
    method: 'POST',
    headers: writeHeaders,
    body: JSON.stringify({
      items: [
        {
          id: 'bm-drama-1',
          platform: 'douyin',
          title: 'AI短剧漫剧爆款分集测试',
          author: 'drama-lab',
          category: 'AI短剧与漫剧',
          likes: 50000,
          sourceUrl: 'https://www.douyin.com/video/111'
        },
        {
          id: 'bm-agent-1',
          platform: 'douyin',
          title: 'Claude Code 实操工作流复刻',
          author: 'ai-builder',
          category: 'AI Agent与工作流',
          likes: 12000,
          sourceUrl: 'https://www.douyin.com/video/222'
        }
      ]
    })
  }), env);
  assert.equal(seedRes.status, 200);

  // Default excludeDrama=1 hides short drama
  const defaultBm = await (await worker.fetch(new Request(`${ORIGIN}/api/benchmarks`), env)).json();
  assert.equal(defaultBm.excludeDrama, true);
  assert.equal(defaultBm.items.length, 1);
  assert.equal(defaultBm.items[0].id, 'bm-agent-1');

  // excludeDrama=0 shows both
  const allBm = await (await worker.fetch(new Request(`${ORIGIN}/api/benchmarks?excludeDrama=0`), env)).json();
  assert.equal(allBm.excludeDrama, false);
  assert.equal(allBm.items.length, 2);

  // Enqueue creates full 5-stage nodes (brief, script, image x2, clip, final)
  const enqRes = await (await worker.fetch(new Request(`${ORIGIN}/api/benchmarks/enqueue`, {
    method: 'POST',
    headers: writeHeaders,
    body: JSON.stringify({ ids: ['bm-agent-1'], queueStatus: 'queued' })
  }), env)).json();
  assert.equal(enqRes.ok, true);
  assert.equal(enqRes.enqueued, 1);
  assert.equal(enqRes.createdIds.length, 1);
  const canvasRes = await (await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    headers: { 'x-workspace-id': WORKSPACE_ID }
  }), env)).json();
  const createdProj = (canvasRes.projects || []).find(p => p.id === enqRes.createdIds[0]);
  assert.ok(createdProj, 'enqueued canvas project found');
  const kinds = createdProj.nodes.map(n => n.kind);
  assert.ok(kinds.includes('brief') && kinds.includes('script') && kinds.includes('image') && kinds.includes('clip') && kinds.includes('final'));
  assert.ok(Array.isArray(createdProj.scriptTable) && createdProj.scriptTable.length >= 2);

  // /api/system/catalog returns structured repos & content stores without secrets
  const cat = await (await worker.fetch(new Request(`${ORIGIN}/api/system/catalog`), env)).json();
  assert.equal(cat.ok, true);
  assert.ok(cat.codeRepos.some(r => r.id === 'solo-content-workspace'));
  assert.ok(cat.contentStores.some(s => s.endpoint === '/api/benchmarks'));
  assert.ok(cat.counts.benchmarksTotal >= 2);

  // /api/system/logs persists new logs via KV
  const logPost = await (await worker.fetch(new Request(`${ORIGIN}/api/system/logs`, {
    method: 'POST',
    headers: writeHeaders,
    body: JSON.stringify({ category: '版本发布', title: '测试日志写入', detail: '验证 KV 读写' })
  }), env)).json();
  assert.equal(logPost.ok, true);
  const logList = await (await worker.fetch(new Request(`${ORIGIN}/api/system/logs`), env)).json();
  assert.ok(logList.items.some(it => it.title === '测试日志写入'));

  // /api/profile persists preferences and .md documents
  const profPost = await (await worker.fetch(new Request(`${ORIGIN}/api/profile`, {
    method: 'POST',
    headers: writeHeaders,
    body: JSON.stringify({
      goal: '日更 AI 博主精品视频',
      preferences: ['工作台白绿浅色'],
      markdownDocs: [{ id: 'doc-1', title: '偏好规范', filename: 'prefs.md', content: '# Prefs' }]
    })
  }), env)).json();
  assert.equal(profPost.ok, true);
  const profGet = await (await worker.fetch(new Request(`${ORIGIN}/api/profile`), env)).json();
  assert.equal(profGet.profile.goal, '日更 AI 博主精品视频');
  assert.equal(profGet.profile.markdownDocs[0].filename, 'prefs.md');
});

test('benchmarks & creators support category/likes/scraped-time filtering and frontend null-DOM safety', async () => {
  const db = createSqliteD1();
  const env = { DB: db };
  const ORIGIN = 'https://work.suishouji.wang';
  const WORKSPACE_ID = 'a0000000-0000-4000-8000-000000000001';
  const writeHeaders = {
    'content-type': 'application/json',
    'x-workspace-id': WORKSPACE_ID,
    'origin': ORIGIN
  };

  const today = new Date().toISOString().slice(0, 10);
  await worker.fetch(new Request(`${ORIGIN}/api/benchmarks/batch`, {
    method: 'POST',
    headers: writeHeaders,
    body: JSON.stringify({
      items: [
        { id: 'bm-a1', platform: '抖音', author: '甲博主', title: 'Agent 工作流实战', likes: 80000, collects: 12000, category: 'Agent工作流', publishDate: '2026-12-01' },
        { id: 'bm-a2', platform: '抖音', author: '甲博主', title: 'Claude 自动化看板', likes: 25000, collects: 4000, category: 'AI效率工具', publishDate: today },
        { id: 'bm-b1', platform: '小红书', author: '乙博主', title: '一人公司出海变现', likes: 5000, collects: 900, category: '一人公司', publishDate: '2025-01-01' }
      ]
    })
  }), env);

  const scrapedBm = await (await worker.fetch(new Request(`${ORIGIN}/api/benchmarks?sort=scraped&days=30&author=${encodeURIComponent('甲博主')}`), env)).json();
  assert.equal(scrapedBm.ok, true);
  assert.equal(scrapedBm.total, 2);
  assert.ok(Array.isArray(scrapedBm.categories) && scrapedBm.categories.some(c => c.name === 'Agent工作流'));

  const creatorsRes = await (await worker.fetch(new Request(`${ORIGIN}/api/benchmarks/creators?sort=scraped&category=${encodeURIComponent('Agent工作流')}&minLikes=50000`), env)).json();
  assert.equal(creatorsRes.ok, true);
  assert.equal(creatorsRes.total, 1);
  assert.equal(creatorsRes.items[0].author, '甲博主');
  assert.equal(creatorsRes.items[0].topVideos.length, 2);
  assert.ok(creatorsRes.items[0].latestScrapedAt.length >= 10);
  assert.ok(creatorsRes.items[0].categories.includes('Agent工作流'));

  const dwSrc = await readFile(new URL('../suishouji-preview/ip/data-workbench.js', import.meta.url), 'utf8');
  assert.ok(dwSrc.includes("['accounts','对标账号库']"));
  assert.equal(dwSrc.includes('data-legacy-cat-details'), false);

  const vnSrc = await readFile(new URL('../suishouji-preview/ip/view-navigation.js', import.meta.url), 'utf8');
  assert.ok(vnSrc.includes('if (libEl) observer.observe'));
  const cdSrc = await readFile(new URL('../suishouji-preview/ip/content-desk.js', import.meta.url), 'utf8');
  assert.ok(cdSrc.includes('if (log)'));
});

test('ProcessingUtils resolves Google Flow/Gemini credits snapshot and estimates per-video credits', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;

  const snapLive = U.resolveGoogleCreditsSnapshot({
    googleMeta: {
      account: 'lnzhihao01@gmail.com',
      remaining: 24626,
      monthlyQuota: 25000,
      dailyRemaining: 0,
      dailyQuota: 50,
      refreshDate: 'Jan 8 at 8:25 PM'
    },
    googleActivity: [{ time: '2026-12-09 00:58:24', delta: '-10' }]
  });
  assert.equal(snapLive.remaining, 24626);
  assert.equal(snapLive.used, 374);
  assert.equal(snapLive.compactText, '24,626');
  assert.equal(snapLive.quotaText, '24,626 / 25,000');
  assert.equal(snapLive.activity.length, 1);

  const snapFallback = U.resolveGoogleCreditsSnapshot({ ultraCredits: '剩余 18,500 / 25,000' });
  assert.equal(snapFallback.remaining, 18500);
  assert.equal(snapFallback.monthlyQuota, 25000);

  const estRemotion = U.estimateVideoCredits({ route: 'remotion_code', shotCount: 5, remainingFlowCredits: 24626 });
  assert.equal(estRemotion.flowCredits, 0);
  assert.equal(estRemotion.remainingAfter, 24626);
  assert.equal(estRemotion.affordableVideos, null);
  assert.equal(estRemotion.requiresQuoteConfirmation, false);

  const estFast = U.estimateVideoCredits({ route: 'flow_fast', shotCount: 4, remainingFlowCredits: 24626 });
  assert.equal(estFast.flowCredits, 40);
  assert.equal(estFast.remainingAfter, 24586);
  assert.equal(estFast.affordableVideos, 615);

  const estQuality = U.estimateVideoCredits({ route: 'flow_quality', shotCount: 3, remainingFlowCredits: 24626 });
  assert.equal(estQuality.flowCredits, 72);

  const estCinema = U.estimateVideoCredits({ route: 'flow_cinema', shotCount: 2, remainingFlowCredits: 24626 });
  assert.equal(estCinema.flowCredits, 200);

  const estLibtv = U.estimateVideoCredits({ route: 'libtv_480p', shotCount: 4, remainingFlowCredits: 24626 });
  assert.equal(estLibtv.requiresQuoteConfirmation, true);

  const pcCode = await readFile(new URL('../suishouji-preview/ip/processing-center.js', import.meta.url), 'utf8');
  assert.equal(pcCode.includes('pc-credits-orb'), false);
  assert.equal(pcCode.includes('Google One 积分消耗监控'), false);
  assert.ok(pcCode.includes('pc-header-runners-widget'));
  assert.equal(pcCode.includes('pc-cost-orb'), false);
  assert.equal(pcCode.includes('其他平台余额与核账'), false);
});

test('relevant business filtering, BGM 2000 library, GitHub skills, leaderboard and architecture blueprint endpoints work', async () => {
  const db = createSqliteD1();
  const env = {
    DB: db,
    GDRIVE_FETCH_OVERRIDE: {
      bgm: {
        items: [
          { id: 'bgm-t1', title: 'Calm Piano Light', artist: 'Test', style: '治愈轻音乐钢琴', durationText: '02:10', audioUrl: 'https://archive.org/download/test/a.mp3' },
          { id: 'bgm-t2', title: 'Douyin Groove', artist: 'Test2', style: '抖音爆款节奏', durationText: '01:55', audioUrl: 'https://archive.org/download/test/b.mp3' }
        ]
      }
    }
  };
  const ORIGIN = 'https://work.suishouji.wang';
  const writeHeaders = {
    'content-type': 'application/json',
    'x-workspace-id': 'a0000000-0000-4000-8000-000000000001',
    'origin': ORIGIN
  };

  await worker.fetch(new Request(`${ORIGIN}/api/benchmarks/batch`, {
    method: 'POST',
    headers: writeHeaders,
    body: JSON.stringify({
      items: [
        { id: 'bm-kol-1', platform: '抖音', author: '出海观察', title: '海外达人 KOL 建联实操流程', likes: 42000, collects: 12000, category: 'AI出海与跨界应用' },
        { id: 'bm-tool-1', platform: '小红书', author: '工具箱', title: 'AI 工具教程：三步搞定自动化表格', likes: 30000, collects: 9000, category: 'AI工具与提效教程' },
        { id: 'bm-noise-1', platform: '抖音', author: '建鹏', title: '子弹要飞多久 才能变成和平的白鸽', likes: 15010000, collects: 800000, category: 'AI视频与短剧特效' }
      ]
    })
  }), env);

  const relRes = await (await worker.fetch(new Request(`${ORIGIN}/api/benchmarks`), env)).json();
  assert.equal(relRes.relevantOnly, true);
  assert.equal(relRes.items.length, 2);
  assert.equal(relRes.items.some(x => x.id === 'bm-noise-1'), false);
  assert.ok(relRes.items.some(x => x.businessCategory === '海外达人 / KOL 建联'));

  const insRes = await (await worker.fetch(new Request(`${ORIGIN}/api/benchmarks/insights`), env)).json();
  assert.equal(insRes.ok, true);
  assert.ok(insRes.tracks.some(t => t.id === 'kol' && t.name === '海外达人 / KOL 建联' && t.count >= 1));
  assert.ok(insRes.tracks.some(t => t.id === 'tools' && t.name === 'AI 工具教程与实操' && t.count >= 1));

  const bgmRes = await (await worker.fetch(new Request(`${ORIGIN}/api/bgm/library?style=${encodeURIComponent('抖音爆款节奏')}`), env)).json();
  assert.equal(bgmRes.ok, true);
  assert.equal(bgmRes.total, 2);
  assert.equal(bgmRes.items.length, 1);
  assert.equal(bgmRes.items[0].id, 'bgm-t2');

  const lbRes = await (await worker.fetch(new Request(`${ORIGIN}/api/skills/leaderboard`), env)).json();
  assert.equal(lbRes.ok, true);
  assert.ok(Array.isArray(lbRes.items));

  const enqRes = await (await worker.fetch(new Request(`${ORIGIN}/api/benchmarks/enqueue`, {
    method: 'POST',
    headers: writeHeaders,
    body: JSON.stringify({ ids: ['bm-kol-1'], queueStatus: 'processing' })
  }), env)).json();
  assert.equal(enqRes.ok, true);
  assert.equal(enqRes.enqueued, 1);

  const canvasRes = await (await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), env)).json();
  const enqueuedProj = canvasRes.projects.find(p => p.id === enqRes.createdIds[0]);
  assert.ok(enqueuedProj);
  assert.ok(enqueuedProj.bgmTrack && enqueuedProj.bgmTrack.title, 'enqueued processing item auto-attaches BGM');
  assert.equal(enqueuedProj.voiceTrack?.id, 'male-qn-jingying-jingpin');

  const catRes = await (await worker.fetch(new Request(`${ORIGIN}/api/system/catalog`), env)).json();
  assert.equal(catRes.ok, true);
  assert.equal(catRes.version, 'v2026.12.10.19');
  assert.ok(Array.isArray(catRes.architectureBlueprint?.layers) && catRes.architectureBlueprint.layers.length >= 4);
  assert.ok(Array.isArray(catRes.architectureBlueprint?.endToEndFlow) && catRes.architectureBlueprint.endToEndFlow.length >= 6);
  assert.ok(Array.isArray(catRes.architectureBlueprint?.storageZones) && catRes.architectureBlueprint.storageZones.length === 4);
});

test('runner heartbeat stays 200 when STATE_KV put fails, skill leaderboard is first without research tab, and benchmark toolbar fixes layout', async () => {
  const builtWorker = (await import('../build/online-worker.mjs')).default;
  const kvErrorEnv = {
    STATE_KV: {
      async get() { return null; },
      async put() { throw new Error('KV daily write limit exceeded'); }
    },
    GDRIVE_FETCH_OVERRIDE: { videos: [], canvas: [], benchmarks: [], bgm: [] }
  };
  const hbRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/heartbeat`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: ORIGIN,
      'x-workspace-id': WORKSPACE_ID
    },
    body: JSON.stringify({ runnerId: 'test-mac', status: 'online' })
  }), kvErrorEnv);
  assert.equal(hbRes.status, 200);
  const hbJson = await hbRes.json();
  assert.equal(hbJson.ok, true);

  const assistantSrc = await readFile(new URL('../suishouji-preview/ip/assistant-pages.js', import.meta.url), 'utf8');
  const lbIdx = assistantSrc.indexOf('data-skill-pane="leaderboard"');
  const ghIdx = assistantSrc.indexOf('data-skill-pane="github"');
  assert.ok(lbIdx > 0 && ghIdx > lbIdx, 'Skill 调用榜单 must be the first tab');
  assert.equal(assistantSrc.includes('data-skill-pane="research"'), false, '生财方法 tab must be removed');
  assert.match(assistantSrc, /showSkills\('leaderboard'\)/);

  const pcCss = await readFile(new URL('../suishouji-preview/ip/processing-center.css', import.meta.url), 'utf8');
  assert.match(pcCss, /\.pb-compact-toolbar \.pb-toolbar-search\s*\{[^}]*width:\s*auto/);
  assert.match(pcCss, /\.pb-compact-toolbar \.pb-toolbar-search\s*\{[^}]*margin:\s*0/);
  assert.match(pcCss, /\.pc-runner-banner/);
});

test('two-stage workflow phase derivation, handoff instructions, canvas persistence, and UI hooks', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;

  assert.deepEqual(Array.from(U.STAGE1_STEP_KEYS), ['queued', 'deconstruct', 'script']);
  assert.deepEqual(Array.from(U.STAGE2_STEP_KEYS), ['image', 'video', 'voice', 'bgm', 'post', 'qa', 'done']);

  const pStage1 = { id: 'p-s1', title: '编导任务', workDate: '2026-12-09', stage: 'deconstruct', queueStatus: 'processing', currentStep: 'deconstruct', sourcePlatform: '抖音', sourceAuthor: '某博主', sourceUrl: 'https://www.douyin.com/video/1' };
  const pHandoff = { id: 'p-ho', title: '待生成任务', workDate: '2026-12-09', stage: 'script', queueStatus: 'waiting_review', currentStep: 'script', gates: { scriptApproved: true }, handoffJsonPath: '/tmp/handoff.json', directorBriefPath: '/tmp/director_brief.md', stage1ConvId: 'conv-s1' };
  const pStage2 = { id: 'p-s2', title: '生成中任务', workDate: '2026-12-09', stage: 'video', queueStatus: 'processing', currentStep: 'video', gates: { scriptApproved: true, imagesApproved: true } };
  const pDone = { id: 'p-dn', title: '已出片任务', workDate: '2026-12-09', stage: 'done', status: '已出片', queueStatus: 'completed', currentStep: 'done' };

  assert.equal(U.deriveWorkflowPhase(pStage1), 'stage1');
  assert.equal(U.deriveWorkflowPhase(pHandoff), 'handoff_ready');
  assert.equal(U.deriveWorkflowPhase(pStage2), 'stage2');
  assert.equal(U.deriveWorkflowPhase(pDone), 'completed');

  const summary = U.summarizePipeline([pStage1, pHandoff, pStage2, pDone], 3);
  assert.deepEqual(JSON.parse(JSON.stringify(summary.byPhase)), { stage1: 1, handoffReady: 1, stage2: 1, completed: 1 });

  const s1Cmd = U.buildStage1Instruction(pStage1);
  assert.ok(s1Cmd.includes('[对话1 · 剧本加工厂定稿'));
  assert.ok(s1Cmd.includes('director_brief.md'));
  assert.ok(s1Cmd.includes('handoff.json'));
  assert.ok(s1Cmd.includes('--phase handoff'));

  const s2Cmd = U.buildStage2Instruction(pHandoff);
  assert.ok(s2Cmd.includes('[对话2 · 视频加工厂出片'));
  assert.ok(s2Cmd.includes('/tmp/handoff.json'));
  assert.ok(s2Cmd.includes('来源对话1 ID：conv-s1'));

  const env = { DB: createSqliteD1() };
  const saveRes = await (await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      id: 'cp-20261209-two1',
      title: '两段式交接测试',
      workDate: '2026-12-09',
      stage: 'script',
      queueStatus: 'waiting_review',
      currentStep: 'script',
      gates: { scriptApproved: true },
      directorBriefPath: '/Users/linzhihao/Desktop/视频/test/director_brief.md',
      handoffJsonPath: '/Users/linzhihao/Desktop/视频/test/handoff.json',
      stage1ConvId: 'conv-stage1-abc',
      stage2ConvId: 'conv-stage2-def',
      directorApprovedAt: '2026-12-09T18:25:00Z',
      nodes: [{ id: 'n1', kind: 'script', title: '脚本', x: 10, y: 10 }],
      edges: []
    })
  }), env)).json();
  assert.equal(saveRes.ok, true);
  assert.equal(saveRes.project.directorBriefPath, '/Users/linzhihao/Desktop/视频/test/director_brief.md');
  assert.equal(saveRes.project.handoffJsonPath, '/Users/linzhihao/Desktop/视频/test/handoff.json');
  assert.equal(saveRes.project.stage1ConvId, 'conv-stage1-abc');
  assert.equal(saveRes.project.stage2ConvId, 'conv-stage2-def');
  assert.equal(saveRes.project.directorApprovedAt, '2026-12-09T18:25:00Z');

  const pcSrc = await readFile(new URL('../suishouji-preview/ip/processing-center.js', import.meta.url), 'utf8');
  for (const hook of ['pc-ring-handoff-gate', 'data-pc-finish-stage1', 'data-pc-start-stage2', 'data-pc-copy-stage1', 'data-pc-copy-stage2', '21:00']) {
    assert.ok(pcSrc.includes(hook), `processing-center.js includes ${hook}`);
  }
  // 校验视频加工厂已彻底剥离剧本阶段筛选与编辑表
  const renderCenterSrc = pcSrc.slice(pcSrc.indexOf('function renderCenter()'), pcSrc.indexOf('function bindCenterEvents('));
  assert.equal(renderCenterSrc.includes('① 编导定稿'), false, 'video factory must not contain Stage 1 script filter');
  assert.equal(renderCenterSrc.includes('✓ 编导已定稿·待生成'), false, 'video factory must not contain Stage 1 handoff filter');
  assert.ok(pcSrc.includes('6板块 Excel 剧本工作台'), 'script factory owns 6-part Excel editor');

  const vcSrc = await readFile(new URL('../suishouji-preview/ip/video-canvas.js', import.meta.url), 'utf8');
  assert.equal(vcSrc.includes('id="vc-script-bitable"'), false, 'video-canvas must not render editable script bitable');
  assert.ok(vcSrc.includes('vc-handoff-readonly'), 'video-canvas renders read-only handoff summary');

  // 校验 U.partitionFactories 互斥完备性与 /api/benchmarks/enqueue targetFactory 升级闭环
  const parts = U.partitionFactories([
    { id: 'f-q', queueStatus: 'queued', currentStep: 'queued', stage: 'queued' },
    { id: 'f-p', queueStatus: 'paused', currentStep: 'queued', stage: 'queued' },
    { id: 'f-s1', queueStatus: 'processing', currentStep: 'deconstruct', stage: 'deconstruct' },
    { id: 'f-ho', queueStatus: 'waiting_review', currentStep: 'script', stage: 'script', gates: { scriptApproved: true } },
    { id: 'f-s2', queueStatus: 'processing', currentStep: 'image', stage: 'image', gates: { scriptApproved: true } },
    { id: 'f-dn', queueStatus: 'completed', currentStep: 'done', stage: 'done' }
  ]);
  assert.deepEqual(Array.from(parts.backlog.map(x => x.id)), ['f-q', 'f-p']);
  assert.deepEqual(Array.from(parts.scriptFactory.map(x => x.id)), ['f-s1', 'f-ho']);
  assert.deepEqual(Array.from(parts.videoFactory.map(x => x.id)), ['f-s2', 'f-dn']);
  assert.equal(parts.backlog.length + parts.scriptFactory.length + parts.videoFactory.length, 6);

  const builtForEnq = (await import(`../build/online-worker.mjs?enq=${Date.now()}`)).default;
  const enqEnv = { DB: createSqliteD1() };
  await builtForEnq.fetch(new Request(`${ORIGIN}/api/benchmarks/batch`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-workspace-id': WORKSPACE_ID },
    body: JSON.stringify({
      items: [
        { id: 'bm-tf-1', platform: '抖音', title: 'Agent 待加工转剧本测试', author: 'test-a', category: 'AI Agent与工作流', likes: 9900, sourceUrl: 'https://www.douyin.com/video/9001' },
        { id: 'bm-tf-2', platform: '抖音', title: '直达视频加工测试', author: 'test-b', category: 'AI工具与提效教程', likes: 8800, sourceUrl: 'https://www.douyin.com/video/9002' }
      ]
    })
  }), enqEnv);

  const b1 = await (await builtForEnq.fetch(new Request(`${ORIGIN}/api/benchmarks/enqueue`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-workspace-id': WORKSPACE_ID },
    body: JSON.stringify({ ids: ['bm-tf-1'], targetFactory: 'backlog' })
  }), enqEnv)).json();
  assert.equal(b1.enqueued, 1);

  const up1 = await (await builtForEnq.fetch(new Request(`${ORIGIN}/api/benchmarks/enqueue`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-workspace-id': WORKSPACE_ID },
    body: JSON.stringify({ ids: ['bm-tf-1'], targetFactory: 'script' })
  }), enqEnv)).json();
  assert.equal(up1.upgraded, 1);
  assert.equal(up1.enqueued, 0);

  const v2 = await (await builtForEnq.fetch(new Request(`${ORIGIN}/api/benchmarks/enqueue`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-workspace-id': WORKSPACE_ID },
    body: JSON.stringify({ ids: ['bm-tf-2'], targetFactory: 'video' })
  }), enqEnv)).json();
  assert.equal(v2.enqueued, 1);

  const listAfter = await (await builtForEnq.fetch(new Request(`${ORIGIN}/api/canvas/projects`), enqEnv)).json();
  const p1After = listAfter.projects.find(p => p.id === b1.createdIds[0]);
  const p2After = listAfter.projects.find(p => p.id === v2.createdIds[0]);
  assert.equal(p1After.currentStep, 'deconstruct');
  assert.equal(p1After.queueStatus, 'processing');
  assert.equal(p2After.currentStep, 'image');
  assert.equal(p2After.gates.scriptApproved, true);
});

test('kvWriteJson writes D1-first strongly consistently when DB exists, falls back to STATE_KV when !DB, and runner prevents 25s duplicate claims', async () => {
  const builtWorker = (await import('../build/online-worker.mjs')).default;
  const db = createSqliteD1();
  const kvStore = new Map();
  let failKvPut = false;
  let kvPutCount = 0;

  const kvBinding = {
    async get(k, type) {
      if (!kvStore.has(k)) return null;
      const raw = kvStore.get(k);
      return type === 'json' ? JSON.parse(raw) : raw;
    },
    async put(k, v) {
      if (failKvPut) throw new Error('KV daily write limit exceeded');
      kvPutCount += 1;
      kvStore.set(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  };

  const env = {
    DB: db,
    STATE_KV: kvBinding,
    GDRIVE_FETCH_OVERRIDE: {
      videos: { videos: [] },
      canvas: {
        projects: [
          {
            id: 'cp-kv-test-1',
            title: 'KV防打满与防重复认领测试',
            workDate: '2026-12-09',
            stage: 'image',
            status: '进行中',
            queueStatus: 'processing',
            currentStep: 'image',
            queueOrder: 1,
            nodes: [],
            edges: []
          }
        ]
      },
      benchmarks: { items: [] },
      conversations: { items: [] }
    }
  };

  const headers = { 'content-type': 'application/json', origin: ORIGIN, 'x-workspace-id': WORKSPACE_ID };

  // 1. First claim succeeds via D1 kv_overlay_store (0 KV writes, avoiding KV eventual consistency rollback)
  const claim1 = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/claim`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ runnerId: 'mac-mini-1', hostname: 'mac-mini', maxSlots: 3, leaseSec: 240 })
  }), env)).json();
  assert.equal(claim1.ok, true);
  assert.equal(claim1.claimed.length, 1);
  assert.equal(claim1.claimed[0].claimedBy, 'mac-mini-1');
  assert.equal(claim1.claimed[0].runnerState, 'claimed');
  assert.equal(claim1.claimed[0].claimedStep, 'image');
  assert.equal(kvPutCount, 0);

  // 2. Immediate second claim (25s tick) by SAME runner returns []
  const claim2 = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/claim`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ runnerId: 'mac-mini-1', hostname: 'mac-mini', maxSlots: 3, leaseSec: 240 })
  }), env)).json();
  assert.equal(claim2.ok, true);
  assert.equal(claim2.claimed.length, 0);
  assert.equal(kvPutCount, 0);

  // 3. Even after lease expires in D1 canvas_overlay_rows, same runnerId at same claimedStep is NOT re-claimed
  const rowBefore = await db.prepare('SELECT payload_json FROM canvas_overlay_rows WHERE project_id=?').bind('cp-kv-test-1').first();
  const projBefore = JSON.parse(rowBefore.payload_json);
  projBefore.leaseExpiresAt = '2020-01-01T00:00:00.000Z';
  await db.prepare("UPDATE canvas_overlay_rows SET payload_json=?, updated_at='manual-expired-test' WHERE project_id=?").bind(JSON.stringify(projBefore), 'cp-kv-test-1').run();
  await db.prepare("UPDATE kv_overlay_store SET v_json=?, updated_at='manual-expired-test' WHERE k=?").bind(JSON.stringify({ rev: 'manual-expired-test' }), 'v2db:canvas_overlay_rows_rev').run();

  const claim3 = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/claim`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ runnerId: 'mac-mini-1', hostname: 'mac-mini', maxSlots: 3, leaseSec: 240 })
  }), env)).json();
  assert.equal(claim3.claimed.length, 0);

  // 4. Different runner CAN take over once lease expired
  const claimOther = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/claim`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ runnerId: 'mac-mini-2', hostname: 'mac-2', maxSlots: 3, leaseSec: 240 })
  }), env)).json();
  assert.equal(claimOther.claimed.length, 1);
  assert.equal(claimOther.claimed[0].claimedBy, 'mac-mini-2');

  // 5. Report succeeds strongly consistently even when KV puts fail
  failKvPut = true;
  const repRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/report`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'cp-kv-test-1',
      currentStep: 'video',
      runnerState: 'running',
      lastLog: 'D1强一致写入成功'
    })
  }), env);
  assert.equal(repRes.status, 200);
  const repJson = await repRes.json();
  assert.equal(repJson.project.currentStep, 'video');
  assert.equal(repJson.project.lastLog, 'D1强一致写入成功');

  // Reads MUST see the newer D1 overlay immediately
  const listRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), env)).json();
  const updatedProj = listRes.projects.find(p => p.id === 'cp-kv-test-1');
  assert.equal(updatedProj.currentStep, 'video');
  assert.equal(updatedProj.lastLog, 'D1强一致写入成功');

  // 6. When DB is omitted, kvWriteJson falls back cleanly to STATE_KV
  failKvPut = false;
  const kvOnlyEnv = { STATE_KV: kvBinding, GDRIVE_FETCH_OVERRIDE: env.GDRIVE_FETCH_OVERRIDE };
  const kvClaim = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/claim`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ runnerId: 'mac-kv-only', hostname: 'mac-kv', maxSlots: 3, leaseSec: 240 })
  }), kvOnlyEnv)).json();
  assert.equal(kvClaim.claimed.length, 1);
  assert.ok(kvPutCount >= 1);
  assert.ok(kvStore.has('v2db:canvas_overlay'));
});

test('ProcessingUtils adaptive slice rules, 6-part Excel CSV export, and canvas script framework persistence', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;

  assert.equal(U.SCRIPT_FRAMEWORK_COLUMNS.length, 6);
  assert.equal(U.computeSliceRule(15).sliceSec, 3);
  assert.equal(U.computeSliceRule(30).sliceSec, 5);
  assert.equal(U.computeSliceRule(60).sliceSec, 5);
  assert.equal(U.computeSliceRule(90).sliceSec, 10);
  assert.equal(U.computeSliceRule(90).maxSliceSec, 15);

  const rows30 = U.buildAutoSlicedScriptTable(30, { castMode: 'dual', bgmTitle: 'bright_piano_light_bgm.mp3' });
  assert.equal(rows30.length, 6);
  assert.equal(rows30[0].duration, '0-5s');
  assert.equal(rows30[5].duration, '25-30s');
  assert.ok(rows30[0].speakerRole.includes('角色A'));

  const csv = U.exportScriptTableCsv({
    id: 'cp-csv-test',
    title: '30秒切片测试',
    sliceSpec: { totalDurationSec: 30 },
    scriptTable: rows30
  });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('1.画面比例与时间裁剪'));
  assert.ok(csv.includes('2.画面截图(每3秒)'));
  assert.ok(csv.includes('3.画面文字描述'));
  assert.ok(csv.includes('4.口播内容与人物嘴型'));
  assert.ok(csv.includes('5.音乐与音效'));
  assert.ok(csv.includes('6.UI与由上及下动效'));

  const builtWorker = (await import(`../build/online-worker.mjs?fw=${Date.now()}`)).default;
  const env = { DB: createSqliteD1() };
  const saveRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      id: 'cp-20261209-fw1',
      title: '6板块剧本框架持久化测试',
      workDate: '2026-12-09',
      characterSpec: { mode: 'single', castCount: 1, lipSyncRule: '单人旁白限定嘴型' },
      sliceSpec: { totalDurationSec: 30, sliceSec: 5, sampleSec: 3, maxSliceSec: 15 },
      audioTrackMode: 'continuous_full_track',
      scriptTable: rows30,
      nodes: [{ id: 'n1', kind: 'script', title: '剧本', x: 10, y: 10 }],
      edges: []
    })
  }), env)).json();
  assert.equal(saveRes.ok, true);
  assert.equal(saveRes.project.characterSpec.mode, 'single');
  assert.equal(saveRes.project.sliceSpec.sliceSec, 5);
  assert.equal(saveRes.project.audioTrackMode, 'continuous_full_track');
  assert.equal(saveRes.project.scriptTable.length, 6);

  assert.ok(U.SCRIPT_FRAMEWORK_COLUMNS.some(c => /hiCreator/i.test(c.hint)));
  assert.ok(rows30.some(r => /Hi Creator/i.test(r.line) && /筛选|建联|ROI/.test(r.line)));
  assert.ok(/hiCreator/i.test(U.buildStage1Instruction({ id: 'cp-hc-1', title: '测试' })));
  assert.ok(/hiCreator/i.test(U.buildStage2Instruction({ id: 'cp-hc-1', title: '测试' })));
  assert.ok(/hiCreator/i.test(U.buildQueueInstruction({ id: 'cp-hc-1', title: '测试' }, 1)));
});

test('ProcessingUtils & ScriptLayersStudio separate background/motion layers, boost dual priorities, extract copywriting keywords, and auto-fill carousel', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const studioCode = await readFile(new URL('../suishouji-preview/ip/script-layers-studio.js', import.meta.url), 'utf8');
  let fetchCalledUrl = '';
  const sandbox = {
    globalThis: {},
    fetch: async (url, init) => {
      fetchCalledUrl = String(url);
      const body = init?.body ? JSON.parse(init.body) : {};
      return {
        ok: true,
        async json() {
          return {
            ok: true,
            queryKeywords: ['海外达人', '邮件', '自动化'],
            items: [
              { id: 'img-cloud-1', title: '海外达人自动化工作流看板', imageUrl: 'https://cdn.example.com/bg-cloud-1.jpg', source: 'benchmarks_pool', sourceLabel: '对标素材库', score: 18, keywordsMatched: ['海外达人', '工作流'] },
              { id: 'img-cloud-2', title: '批量发邮件统计仪表盘', imageUrl: 'https://cdn.example.com/bg-cloud-2.jpg', source: 'everyinfra_web', sourceLabel: '全网图搜', score: 15, keywordsMatched: ['邮件', '自动化'] }
            ],
            slotMatches: [{ shotNo: body?.lines?.[0]?.shotNo || 'S01', imageUrl: 'https://cdn.example.com/bg-cloud-1.jpg' }]
          };
        }
      };
    }
  };
  runInNewContext(utilsCode, sandbox);
  runInNewContext(studioCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;
  const S = sandbox.globalThis.ScriptLayersStudio;
  assert.ok(U && S);

  assert.equal(U.DEFAULT_LAYER_PRIORITY_SPEC.separateBackgroundAndMotion, true);
  assert.equal(U.DEFAULT_LAYER_PRIORITY_SPEC.motionPriority, 'P0');
  assert.equal(U.DEFAULT_LAYER_PRIORITY_SPEC.bgCarouselPriority, 'P0');
  assert.ok(U.DEFAULT_LAYER_PRIORITY_SPEC.carouselIntervalSec <= 4.5);
  assert.equal(U.SCRIPT_EXTENDED_SECTIONS.length, 5);
  assert.equal(U.SCRIPT_EXTENDED_SECTIONS[0].key, 'motionDeconstruction');
  assert.equal(U.SCRIPT_EXTENDED_SECTIONS[1].key, 'backgroundCore');

  const kws = U.extractCopyKeywords('AI自动化工作流：用10分钟给海外达人批量发邮件跟进ROI转化');
  assert.ok(kws.length >= 3);
  assert.ok(kws.some(k => /工作流|自动化|海外达人|邮件|ROI/i.test(k)));

  const localRes = U.searchLocalMaterialImages('海外达人 邮件 自动化', {
    sampleList: [
      { id: 's1', title: '海外达人邀约截图', coverUrl: 'https://cdn.example.com/local-1.jpg', tags: ['海外达人', '邀约'] },
      { id: 's2', title: '纯风景无关联图', coverUrl: 'https://cdn.example.com/local-2.jpg', tags: ['风景'] },
      { id: 's3', title: '邮件自动化看板', coverUrl: 'https://cdn.example.com/local-3.jpg', tags: ['邮件', '自动化'] }
    ]
  });
  assert.ok(localRes.items.length >= 2);
  assert.equal(localRes.items[0].keywordsMatched.length >= 1, true);

  const table = U.buildAutoSlicedScriptTable(20, {
    title: 'AI工作流自动化海外达人邮件批处理',
    castMode: 'single',
    refFrameUrl: 'https://cdn.example.com/cover.jpg'
  });
  assert.equal(table.length, 4);
  assert.equal(table[0].motionPriority, 'P0');
  assert.ok(table[0].backgroundLayer && table[0].motionLayer);
  assert.ok(table[0].bgCarouselSec <= 4.5);

  const filled = U.autoFillBackgroundCarousel(table, [
    { imageUrl: 'https://cdn.example.com/bg1.jpg', title: '图1', source: 'benchmarks_pool', keywordsMatched: ['自动化'] },
    { imageUrl: 'https://cdn.example.com/bg2.jpg', title: '图2', source: 'benchmarks_pool', keywordsMatched: ['海外达人'] },
    { imageUrl: 'https://cdn.example.com/bg3.jpg', title: '图3', source: 'media_videos', keywordsMatched: ['邮件'] }
  ], { carouselIntervalSec: 3.5, overwriteExisting: true, title: 'AI工作流自动化' });
  assert.equal(filled.filledCount, 4);
  assert.equal(filled.distinctImageCount, 3);
  assert.notEqual(filled.scriptTable[0].bgImageUrl, filled.scriptTable[1].bgImageUrl);
  assert.notEqual(filled.scriptTable[1].bgImageUrl, filled.scriptTable[2].bgImageUrl);
  assert.notEqual(filled.scriptTable[2].bgImageUrl, filled.scriptTable[3].bgImageUrl);

  const motionSpec = U.buildMotionDeconstructionSpec({ title: 'AI博主拆解' }, filled.scriptTable);
  const bgSpec = U.buildBackgroundCoreSpec({ title: 'AI博主拆解' }, filled.scriptTable, filled.candidateGallery);
  assert.equal(motionSpec.motionPriority, 'P0');
  assert.ok(motionSpec.layers.length >= 2);
  assert.equal(bgSpec.carouselPriority, 'P0');
  assert.equal(bgSpec.slots.length, 4);

  const csv = U.exportScriptTableCsv({ id: 'cp-sep-1', title: '双层分离CSV', scriptTable: filled.scriptTable });
  assert.ok(csv.includes('6.UI与由上及下动效'));
  assert.ok(csv.includes('7.背景层(纯背景与轮播参数)'));
  assert.ok(csv.includes('8.文案关键词与填充背景图'));
  assert.ok(csv.includes('9.动效层拆解(P0优先级/层级/节奏)'));

  const s1Prompt = U.buildStage1Instruction({ id: 'cp-sep-1', title: '测试双板块' });
  const s2Prompt = U.buildStage2Instruction({ id: 'cp-sep-1', title: '测试双板块' });
  assert.ok(s1Prompt.includes('对标画面理解与动效拆解') && s1Prompt.includes('背景图核心工程与填充'));
  assert.ok(s2Prompt.includes('背景图核心工程') && s2Prompt.includes('对标画面理解与动效拆解') && s2Prompt.includes('轮播'));

  const proj = { id: 'cp-studio-1', title: '海外达人自动化发邮件工作流', scriptTable: filled.scriptTable };
  S.ensureProjectLayerFields(proj);
  const html = S.renderStudioHtml(proj);
  assert.ok(html.includes('对标画面理解与动效拆解') && html.includes('背景图核心工程与填充'));
  const compact = S.renderCompactSummary(proj);
  assert.ok(compact.includes('背景/动效双层分离') && compact.includes('动效 P0 优先'));

  const searched = await S.searchMaterialImagesForProject(proj, '海外达人 邮件 自动化');
  assert.equal(fetchCalledUrl, '/api/materials/search-images');
  assert.ok(searched.candidates.some(c => c.imageUrl === 'https://cdn.example.com/bg-cloud-1.jpg'));
  assert.ok(searched.candidates.some(c => c.imageUrl === 'https://cdn.example.com/bg-cloud-2.jpg'));
});

test('Worker separates background/motion layers across /api/materials/search-images, canvas, benchmark enqueue, and bundles ScriptLayersStudio', async () => {
  const builtWorker = (await import(`../build/online-worker.mjs?sep=${Date.now()}`)).default;
  const htmlRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/index.html`), {});
  assert.equal(htmlRes.status, 200);
  const indexHtml = await htmlRes.text();
  assert.ok(indexHtml.includes('script-layers-studio.css') && indexHtml.includes('script-layers-studio.js'));

  const studioJsRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/script-layers-studio.js`), {});
  const studioCssRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/script-layers-studio.css`), {});
  assert.equal(studioJsRes.status, 200);
  assert.equal(studioCssRes.status, 200);

  const db = createSqliteD1();
  const envD1 = { DB: db };
  const h = { 'content-type': 'application/json', 'x-workspace-id': WORKSPACE_ID, origin: ORIGIN };

  // Initialize tables via /api/canvas/projects GET then seed ai_benchmark_pool via /api/benchmarks/batch & /enqueue
  await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), envD1);
  const batchRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/benchmarks/batch`, {
    method: 'POST',
    headers: h,
    body: JSON.stringify({
      items: [{
        id: 'bm-d1-sep-1',
        title: 'AI工作流海外达人自动化发邮件实操教程',
        sourceUrl: 'https://www.douyin.com/video/9988776655',
        coverUrl: 'https://cdn.example.com/d1-bench-cover.jpg',
        platform: '抖音',
        author: 'AI工具侠',
        likes: 3200,
        category: 'AI博主',
        keyword: '海外达人 邮件 自动化'
      }]
    })
  }), envD1)).json();
  assert.equal(batchRes.ok, true);

  const enqueueRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/benchmarks/enqueue`, {
    method: 'POST',
    headers: h,
    body: JSON.stringify({ ids: ['bm-d1-sep-1'], workDate: '2026-12-09' })
  }), envD1)).json();
  assert.equal(enqueueRes.ok, true);
  assert.equal(enqueueRes.enqueued, 1);

  const projectsAfterEnqueue = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), envD1)).json();
  const enqueuedProj = projectsAfterEnqueue.projects.find(p => p.id === enqueueRes.createdIds[0]);
  assert.ok(enqueuedProj);
  assert.equal(enqueuedProj.layerPrioritySpec?.separateBackgroundAndMotion, true);
  assert.equal(enqueuedProj.layerPrioritySpec?.motionPriority, 'P0');
  assert.equal(enqueuedProj.layerPrioritySpec?.bgCarouselPriority, 'P0');
  assert.ok(enqueuedProj.motionDeconstruction && enqueuedProj.backgroundCore);

  const searchPost = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/materials/search-images`, {
    method: 'POST',
    headers: h,
    body: JSON.stringify({
      q: '海外达人 邮件 自动化',
      lines: [
        { shotNo: 'S01', duration: '0-5s', line: '给海外达人批量发邮件自动化工作流' },
        { shotNo: 'S02', duration: '5-10s', line: '实测回复率翻倍的数据看板' }
      ],
      carouselIntervalSec: 3.2,
      limit: 12
    })
  }), envD1)).json();
  assert.equal(searchPost.ok, true);
  assert.ok(searchPost.items.length >= 1);
  assert.ok(searchPost.items.some(i => i.imageUrl === 'https://cdn.example.com/d1-bench-cover.jpg'));
  assert.equal(searchPost.slotMatches.length, 2);
  assert.equal(searchPost.slotMatches[0].carouselSec, 3.2);

  const searchGet = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/materials/search-images?q=${encodeURIComponent('海外达人 邮件')}`), envD1)).json();
  assert.equal(searchGet.ok, true);
  assert.ok(searchGet.items.length >= 1);

  // Verify GDrive fallback search + canvas persistence of separated layers
  const kvStore = new Map();
  const envGdrive = {
    STATE_KV: {
      async get(k, type) { return kvStore.has(k) ? (type === 'json' ? JSON.parse(kvStore.get(k)) : kvStore.get(k)) : null; },
      async put(k, v) { kvStore.set(k, typeof v === 'string' ? v : JSON.stringify(v)); }
    },
    GDRIVE_FETCH_OVERRIDE: {
      videos: { videos: [{ id: 'vid-gd-1', title: '自动化邮件回复数据大盘', coverUrl: 'https://cdn.example.com/gd-vid.jpg', channel: 'AI实战' }] },
      canvas: { projects: [] },
      benchmarks: { items: [{ id: 'bm-gd-1', title: '海外达人邮件自动化模板', coverUrl: 'https://cdn.example.com/gd-bm.jpg', tags: ['海外达人', '邮件'] }] }
    }
  };
  const gdSearch = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/materials/search-images`, {
    method: 'POST',
    headers: h,
    body: JSON.stringify({ q: '海外达人 邮件 自动化', lines: [{ shotNo: 'S01', duration: '0-5s', line: '海外达人邮件自动化' }] })
  }), envGdrive)).json();
  assert.equal(gdSearch.ok, true);
  assert.ok(gdSearch.items.some(i => i.imageUrl === 'https://cdn.example.com/gd-bm.jpg'));

  // Persist separated layers via POST /api/canvas/projects
  const canvasSave = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: h,
    body: JSON.stringify({
      id: 'cp-20261209-sep-layers',
      title: '背景动效双分离与核心工程持久化验证',
      workDate: '2026-12-09',
      layerPrioritySpec: {
        separateBackgroundAndMotion: true,
        motionPriority: 'P0',
        bgCarouselPriority: 'P0',
        carouselIntervalSec: 3.5,
        maxStaticBgHoldSec: 4.5
      },
      motionDeconstruction: {
        motionPriority: 'P0',
        benchmarkVisualLogic: 'UI卡片由上及下弹性错峰进入，严格与背景切换解耦',
        targetTransitionSec: 0.16,
        layers: [{ layerName: '进度HUD', priority: 'P0', animationSpec: '顶部进度条平稳推进', easingOrSpring: 'linear' }]
      },
      backgroundCore: {
        carouselPriority: 'P0',
        carouselIntervalSec: 3.5,
        maxHoldSec: 4.5,
        extractedKeywords: ['工作流', '邮件', '数据看板'],
        slots: [{ shotNo: 'S01', keywords: ['工作流'], imageUrl: 'https://cdn.example.com/d1-bench-cover.jpg', carouselSec: 3.5 }]
      },
      scriptTable: [
        {
          shotNo: 'S01',
          duration: '0-5s',
          bgDesc: '纯背景：海外达人工作流概览',
          bgKeywords: ['工作流', '海外达人'],
          bgImageUrl: 'https://cdn.example.com/d1-bench-cover.jpg',
          bgCarouselSec: 3.5,
          motionPriority: 'P0',
          motionHierarchy: '顶层HUD → 卡片弹簧',
          uiMotionDesc: '顶部标题由上及下弹簧落位',
          line: '给海外达人自动发邮件'
        }
      ],
      nodes: [{ id: 'n1', kind: 'script', title: '剧本', x: 10, y: 10 }],
      edges: []
    })
  }), envD1)).json();
  assert.equal(canvasSave.ok, true);
  assert.equal(canvasSave.project.layerPrioritySpec.separateBackgroundAndMotion, true);
  assert.equal(canvasSave.project.layerPrioritySpec.motionPriority, 'P0');
  assert.equal(canvasSave.project.layerPrioritySpec.bgCarouselPriority, 'P0');
  assert.equal(canvasSave.project.motionDeconstruction.motionPriority, 'P0');
  assert.ok(canvasSave.project.motionDeconstruction.benchmarkVisualLogic.includes('弹性'));
  assert.deepEqual(Array.from(canvasSave.project.backgroundCore.extractedKeywords), ['工作流', '邮件', '数据看板']);
  assert.equal(canvasSave.project.scriptTable[0].backgroundLayer.imageUrl, 'https://cdn.example.com/d1-bench-cover.jpg');
  assert.equal(canvasSave.project.scriptTable[0].motionLayer.priority, 'P0');

  const canvasList = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), envD1)).json();
  const reloaded = canvasList.projects.find(p => p.id === 'cp-20261209-sep-layers');
  assert.ok(reloaded);
  assert.equal(reloaded.layerPrioritySpec.bgCarouselPriority, 'P0');
  assert.equal(reloaded.scriptTable[0].bgCarouselSec, 3.5);
  assert.equal(reloaded.scriptTable[0].motionPriority, 'P0');
});

test('hiCreator embed toggle, reconstruct confirm dialog, complete script package, and one-click viewer', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;

  const baseProj = {
    id: 'cp-hc-pkg-1',
    title: '@极物君 · Codex 零基础保姆级教程',
    sourceAuthor: '极物君',
    sourcePlatform: '抖音',
    sliceSpec: { totalDurationSec: 30, sliceSec: 5 },
    bgmTrack: { title: 'Plukx - Anyone can play guitar' }
  };

  const pkgWithHc = U.buildCompleteScriptPackage(baseProj, { embedHiCreator: true });
  assert.equal(pkgWithHc.embedHiCreator, true);
  assert.equal(pkgWithHc.scriptTable.length, 6);
  assert.ok(pkgWithHc.scriptPlan.fullVoiceover.includes('Hi Creator'), 'embedded script uses Hi Creator pronunciation');
  assert.ok(pkgWithHc.scriptPlan.publishCopy.tags.includes('#hiCreator'));
  assert.ok(pkgWithHc.scriptPlan.publishCopy.pinnedComment.includes('hiCreator'));

  const pkgClean = U.buildCompleteScriptPackage(baseProj, { embedHiCreator: false });
  assert.equal(pkgClean.embedHiCreator, false);
  assert.equal(pkgClean.scriptTable.length, 6);
  const cleanSurface = [
    pkgClean.scriptPlan.fullVoiceover,
    pkgClean.scriptPlan.coverSpec.headline,
    pkgClean.scriptPlan.coverSpec.subline,
    pkgClean.scriptPlan.publishCopy.douyinTitle,
    pkgClean.scriptPlan.publishCopy.xhsTitle,
    pkgClean.scriptPlan.publishCopy.pinnedComment,
    pkgClean.scriptPlan.publishCopy.tags.join(' '),
    ...pkgClean.scriptTable.map(r => r.line),
    ...pkgClean.scriptTable.map(r => r.sceneDesc),
    ...pkgClean.scriptTable.map(r => r.bgDesc),
    ...pkgClean.scriptTable.map(r => r.backgroundLayer?.desc || ''),
    ...pkgClean.scriptTable.map(r => (r.bgKeywords || []).join(' ')),
    ...pkgClean.scriptTable.map(r => r.motionLayer?.desc || '')
  ].join('\n');
  assert.equal(/hicreator|hi creator/i.test(cleanSurface), false, 'clean script must have zero hiCreator mentions');

  const md = U.buildScriptPlanMarkdown({ ...baseProj, ...pkgWithHc });
  assert.ok(md.includes('完整剧本方案'));
  assert.ok(md.includes('一、完整连贯口播定稿'));
  assert.ok(md.includes('二、6 板块分镜拆解表'));
  assert.ok(md.includes('五、9:16 封面与双端发布配套'));

  const builtWorker = (await import(`../build/online-worker.mjs?hc=${Date.now()}`)).default;
  const env = { DB: createSqliteD1() };
  const postRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      id: 'cp-20261209-hc1',
      title: '嵌入开关与完整剧本持久化测试',
      workDate: '2026-12-09',
      stage: 'script',
      queueStatus: 'processing',
      currentStep: 'script',
      embedHiCreator: false,
      scriptTable: pkgClean.scriptTable,
      scriptPlan: pkgClean.scriptPlan,
      nodes: [{ id: 'n1', kind: 'script', title: '剧本', x: 10, y: 10 }],
      edges: []
    })
  }), env)).json();
  assert.equal(postRes.ok, true);
  assert.equal(postRes.project.embedHiCreator, false);
  assert.equal(postRes.project.scriptPlan?.theme, 'Codex 零基础保姆级教程');
  assert.ok(postRes.project.scriptPlan?.fullVoiceover);
  const persistedTableSurface = (postRes.project.scriptTable || [])
    .map(r => [r.line, r.sceneDesc, r.bgDesc, r.backgroundLayer?.desc, (r.bgKeywords || []).join(' '), r.motionLayer?.desc].join(' '))
    .join('\n');
  assert.equal(/hicreator|hi creator/i.test(persistedTableSurface), false, 'persisted server scriptTable must stay 0-brand when embedHiCreator=false');

  await builtWorker.fetch(new Request(`${ORIGIN}/api/benchmarks/batch`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({
      items: [{
        id: 'bm-hc-check-1',
        platform: '抖音',
        author: '测试博主',
        title: '一键工作流对比实测',
        sourceUrl: 'https://www.douyin.com/video/7666798588350099999',
        likes: 8800,
        category: 'AI工具'
      }]
    })
  }), env);

  const enqHc = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/benchmarks/enqueue`, {
    method: 'POST',
    headers: { 'x-workspace-id': WORKSPACE_ID, 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ ids: ['bm-hc-check-1'], targetFactory: 'backlog', embedHiCreator: true })
  }), env)).json();
  assert.equal(enqHc.ok, true);
  assert.equal(enqHc.enqueued, 1);

  const listAfter = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), env)).json();
  const enqItem = listAfter.projects.find(p => p.id === enqHc.createdIds[0]);
  assert.equal(enqItem?.embedHiCreator, true);

  const pcSrc = await readFile(new URL('../suishouji-preview/ip/processing-center.js', import.meta.url), 'utf8');
  assert.ok(pcSrc.includes('pb-hc-default-toggle'));
  assert.ok(pcSrc.includes('pc-bm-pv-hc-toggle'));
  assert.ok(pcSrc.includes('pc-in-hc-toggle'));
  assert.ok(pcSrc.includes('pb-reconstruct-all-btn'));
  assert.ok(pcSrc.includes('pc-reconstruct-confirm-dialog'));
  assert.ok(pcSrc.includes('pc-script-viewer-dialog'));
  assert.ok(pcSrc.includes('data-sf-view-script'));
  assert.ok(pcSrc.includes('openScriptViewer: openScriptPlanViewerDialog'));
});

test('missing material covers are resolved across ProcessingUtils, cover-proxy allowlist, and GDrive canvas API', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;

  // 1. Known user-sent & Taolu URL/ID fallback in resolveBacklogVisual
  const aczcVis = U.resolveBacklogVisual({ id: 'cp-20261209-aczc', sourceUrl: 'https://v.douyin.com/uRIXQ1efrpU/' }, {});
  assert.equal(aczcVis.coverUrl, '/ip/frames/feishulaomao01.webp');

  const iq0zVis = U.resolveBacklogVisual({ id: 'cp-20261209-iq0z', sourceUrl: 'https://www.douyin.com/video/7716212854219083362' }, {});
  assert.equal(iq0zVis.coverUrl, '/ip/frames/feishubigao02.webp');

  const taoluVis = U.resolveBacklogVisual({ id: 'taolu-anime-20261209', sourceUrl: 'https://v.douyin.com/gQIUkn7c0wM/' }, {});
  assert.equal(taoluVis.coverUrl, '/ip/frames/feishutaolu07.webp');

  const bmVis = U.resolveBacklogVisual(
    { id: 'cp-from-bm', sourceUrl: 'https://www.douyin.com/video/12345' },
    { benchmarksByUrl: new Map([['https://www.douyin.com/video/12345', { coverUrl: 'https://p3-sign.douyinpic.com/cover.jpg' }]]) }
  );
  assert.ok(bmVis.coverUrl.includes('/api/media/cover-proxy?url='));

  // 2. Built worker bundles feishutaolu07.webp, allows rednotecdn.com proxy, and enriches + preserves canvas sourceCoverUrl
  const builtWorker = (await import(`../build/online-worker.mjs?cov=${Date.now()}`)).default;
  const frameIndexRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/frame-index.js`));
  assert.equal(frameIndexRes.status, 200);
  const frameIndexText = await frameIndexRes.text();
  assert.ok(frameIndexText.includes('feishutaolu07'));

  const frameImgRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/frames/feishutaolu07.webp`));
  assert.equal(frameImgRes.status, 200);

  // rednotecdn.com is allowed in cover-proxy (HEAD request returns 200 or 302 wsrv fallback, never 403)
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 200, headers: { 'content-type': 'image/webp' } });
  try {
    const rednoteProxyRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/media/cover-proxy?url=${encodeURIComponent('https://sns-i14-ae.rednotecdn.com/spectrum/test.webp')}`, { method: 'HEAD' }));
    assert.equal(rednoteProxyRes.status, 200);
  } finally {
    globalThis.fetch = origFetch;
  }

  const kvStore = new Map();
  const env = {
    DB: createSqliteD1(),
    STATE_KV: {
      async get(k, type) {
        if (!kvStore.has(k)) return null;
        const raw = kvStore.get(k);
        return type === 'json' ? JSON.parse(raw) : raw;
      },
      async put(k, v) {
        kvStore.set(k, typeof v === 'string' ? v : JSON.stringify(v));
      }
    },
    GDRIVE_FETCH_OVERRIDE: {
      videos: {
        videos: [
          {
            id: 'vid-20261209-ruby-kol-doraemon',
            title: '海外达人运营',
            videoUrl: 'https://drive.google.com/file/d/1234567890abcdefg/preview',
            coverUrl: 'https://drive.google.com/thumbnail?id=1kynMnJ8lzNPMkDRpkOfqG4wdtoiuODK-&sz=w800'
          }
        ]
      },
      canvas: {
        projects: [
          { id: 'cp-20261209-aczc', title: '双猫', sourceUrl: 'https://v.douyin.com/uRIXQ1efrpU/', sourceCoverUrl: '', nodes: [], edges: [] },
          { id: 'cp-20261209-iq0z', title: '比高', sourceUrl: 'https://www.douyin.com/video/7716212854219083362', sourceCoverUrl: '', nodes: [], edges: [] },
          { id: 'taolu-anime-20261209', title: '套路', sourceUrl: 'https://v.douyin.com/gQIUkn7c0wM/', sourceCoverUrl: '', nodes: [], edges: [] },
          { id: 'remake-omt-187c8631970fdce5-v2', title: '大雄', sourceUrl: '', sourceCoverUrl: '', nodes: [], edges: [] }
        ]
      },
      benchmarks: { items: [] },
      conversations: { items: [] }
    }
  };

  const listJson = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), env)).json();
  assert.equal(listJson.projects.find(p => p.id === 'cp-20261209-aczc').sourceCoverUrl, '/ip/frames/feishulaomao01.webp');
  assert.equal(listJson.projects.find(p => p.id === 'cp-20261209-iq0z').sourceCoverUrl, '/ip/frames/feishubigao02.webp');
  assert.equal(listJson.projects.find(p => p.id === 'taolu-anime-20261209').sourceCoverUrl, '/ip/frames/feishutaolu07.webp');
  assert.equal(
    listJson.projects.find(p => p.id === 'remake-omt-187c8631970fdce5-v2').sourceCoverUrl,
    'https://drive.google.com/thumbnail?id=1kynMnJ8lzNPMkDRpkOfqG4wdtoiuODK-&sz=w800'
  );

  // POST update without sourceCoverUrl preserves previously stored cover
  const headers = { 'content-type': 'application/json', origin: ORIGIN, 'x-workspace-id': WORKSPACE_ID };
  await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'cp-preserve-cover-1',
      title: '保留封面测试',
      sourceCoverUrl: 'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQr&sz=w800',
      linkedVideoId: 'vid-20261209-ruby-kol-doraemon',
      nodes: [],
      edges: []
    })
  }), env);

  const updRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'cp-preserve-cover-1',
      title: '保留封面测试-更新阶段',
      stage: 'video',
      nodes: [],
      edges: []
    })
  }), env)).json();
  assert.equal(updRes.project.sourceCoverUrl, 'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQr&sz=w800');
  assert.equal(updRes.project.linkedVideoId, 'vid-20261209-ruby-kol-doraemon');
});

test('Jianying A-F Roll multi-track, 1fps token budget, beat sync engine, open video skills, 1s timeline, and 4-level benchmark difficulty work end-to-end', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const studioCode = await readFile(new URL('../suishouji-preview/ip/script-layers-studio.js', import.meta.url), 'utf8');
  const indexHtml = await readFile(new URL('../online/index.html', import.meta.url), 'utf8');
  const shellJs = await readFile(new URL('../online/workspace-shell.js', import.meta.url), 'utf8');
  assert.ok(indexHtml.includes('v2026.12.10.19') && !indexHtml.includes('v2026.12.09.11'));
  assert.ok(shellJs.includes('v2026.12.10.19') && !shellJs.includes('v2026.12.09.11'));

  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  runInNewContext(studioCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;
  const S = sandbox.globalThis.ScriptLayersStudio;

  assert.equal(U.ROLL_TRACK_DEFINITIONS.length, 10);
  assert.ok(U.ROLL_TRACK_DEFINITIONS.some(t => t.code === 'R-Roll'));
  assert.ok(U.BEAT_SYNC_GITHUB_REPOS.some(r => r.repo === 'librosa/librosa'));
  assert.ok(U.OPEN_VIDEO_SKILLS_REGISTRY.some(r => r.name === 'remotion-dev/skills'));
  assert.ok(U.OPEN_VIDEO_SKILLS_REGISTRY.some(r => r.name === 'vidmoat/skills'));

  const budget = U.estimatePerSecondTokenCost(30);
  assert.equal(budget.contactSheetCount, 2);
  assert.ok(budget.savedPercent >= 70);

  // embedHiCreator = false must be 100% pure across secondTimeline & rollArchitecture
  const purePkg = U.buildCompleteScriptPackage({ id: 'cp-pure', title: 'Excel 看板 3 步出图', embedHiCreator: false }, { embedHiCreator: false, totalDurationSec: 15 });
  assert.equal(purePkg.secondTimeline.length, 15);
  assert.ok(purePkg.beatSyncSpec.downbeats.length >= 2);
  const pureBlob = JSON.stringify({ secondTimeline: purePkg.secondTimeline, rollArchitecture: purePkg.rollArchitecture });
  assert.equal(/hicreator|hi creator/i.test(pureBlob), false);

  // embedHiCreator = true injects Hi Creator in closing seconds
  const embedPkg = U.buildCompleteScriptPackage({ id: 'cp-hc', title: '海外达人建联效率对比', embedHiCreator: true }, { embedHiCreator: true, totalDurationSec: 20 });
  assert.equal(embedPkg.secondTimeline.length, 20);
  assert.ok(embedPkg.secondTimeline.some(t => /hi creator/i.test(t.visualElements + t.aRoll)));
  assert.ok(embedPkg.secondTimeline.every(t => t.frameComposition && t.animationSpec && t.motionSpec && t.rRoll));

  const secCsv = U.exportPerSecondTimelineCsv({ id: 'cp-hc', title: '逐秒测试', secondTimeline: embedPkg.secondTimeline });
  assert.ok(secCsv.includes('秒数区间(1s精度)') && secCsv.includes('鼓点与节奏卡点') && secCsv.includes('画面组成') && secCsv.includes('动画(') && secCsv.includes('动效(') && secCsv.includes('A-Roll') && secCsv.includes('R-Roll') && secCsv.includes('SFX音效轨'));

  const fullCsv = U.exportScriptTableCsv({ id: 'cp-hc', title: '12列测试', scriptTable: embedPkg.scriptTable, secondTimeline: embedPkg.secondTimeline });
  assert.ok(fullCsv.includes('10.A-F Roll多轨分层') && fullCsv.includes('11.音频3轨') && fullCsv.includes('12.逐秒动作与动效明细'));

  const md = U.buildScriptPlanMarkdown({ id: 'cp-hc', title: '海外达人建联', embedHiCreator: true });
  assert.ok(md.includes('剪映多轨 A-F + R-Roll') && md.includes('逐秒颗粒度时间轴脚本') && md.includes('动画(镜头/主体)') && md.includes('BPM'));

  const studioProj = { id: 'cp-studio-v32', title: '节奏卡点渲染测试', scriptTable: embedPkg.scriptTable };
  S.ensureProjectLayerFields(studioProj);
  const studioHtml = S.renderStudioHtml(studioProj);
  assert.ok(studioHtml.includes('板块 ③ · 剪映工程级多轨拆解'));
  assert.ok(studioHtml.includes('板块 ④ · 音乐与画面节奏鼓点卡点'));
  assert.ok(studioHtml.includes('板块 ⑤ · 逐秒颗粒度时间轴脚本'));
  assert.ok(studioHtml.includes('动画 (镜头/主体/口型)'));
  assert.ok(studioHtml.includes('动效 (C-Roll 进出 / D-Roll / B-Roll)'));
  assert.ok(studioHtml.includes('A-F+R Roll 10轨'));
  assert.ok(S.renderCompactSummary(studioProj).includes('剪映 A-F+R Roll 10轨'));
  assert.ok(studioHtml.includes('导出逐秒多轨 CSV'));

  // 4-level replication difficulty classifier
  assert.equal(U.classifyReplicationDifficulty({ title: 'PPT 排版极简模板合集', mediaType: '图文' }).level, 'easy');
  assert.equal(U.classifyReplicationDifficulty({ title: 'AI Agent 海外达人自动化工作流实操' }).level, 'standard');
  assert.equal(U.classifyReplicationDifficulty({ title: 'Blender 3D 电影级渲染动画教程' }).level, 'hard');
  assert.equal(U.classifyReplicationDifficulty({ title: '街头随机采访 AI 创业者实拍 vlog' }).level, 'extreme');

  // Worker persistence + 4-level benchmark API
  const builtWorker = (await import(`../build/online-worker.mjs?v32=${Date.now()}`)).default;
  const env = {
    STATE_KV: { async get() { return null; }, async put() {} },
    GDRIVE_FETCH_OVERRIDE: {
      videos: [],
      canvas: [],
      benchmarks: {
        items: [
          { id: 'bm-e1', platform: '小红书', author: 'A', title: 'Excel 模板清单图文合集', sourceUrl: 'https://www.xiaohongshu.com/note/1', likes: 5000, collects: 2000, category: 'AI工具' },
          { id: 'bm-s1', platform: '抖音', author: 'B', title: 'AI Agent 海外达人工作流实操教程', sourceUrl: 'https://www.douyin.com/video/2', likes: 12000, collects: 4000, category: 'AI工作流' },
          { id: 'bm-h1', platform: '抖音', author: 'C', title: 'UE5 3D Blender 电影感长视频测评', sourceUrl: 'https://www.douyin.com/video/3', likes: 8000, collects: 1200, category: 'AI特效' },
          { id: 'bm-x1', platform: '抖音', author: 'D', title: 'AI博主户外街采实拍探店访谈', sourceUrl: 'https://www.douyin.com/video/4', likes: 4000, collects: 500, category: 'AI博主' }
        ]
      },
      bgm: []
    }
  };
  const insRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/benchmarks/insights?excludeDrama=0&relevantOnly=0`), env)).json();
  assert.equal(insRes.ok, true);
  assert.equal(insRes.difficultyStats.easy, 1);
  assert.equal(insRes.difficultyStats.standard, 1);
  assert.equal(insRes.difficultyStats.hard, 1);
  assert.equal(insRes.difficultyStats.extreme, 1);

  const easyRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/benchmarks?difficulty=easy&relevantOnly=0`), env)).json();
  assert.equal(easyRes.items.length, 1);
  assert.equal(easyRes.items[0].replicationDifficulty, 'easy');
  assert.equal(easyRes.items[0].replicationDifficultyLabel, '简单复刻');

  const postRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-workspace-id': WORKSPACE_ID },
    body: JSON.stringify({
      id: 'cp-v32-persist',
      title: '多轨与逐秒持久化验证',
      rollArchitecture: embedPkg.rollArchitecture,
      beatSyncSpec: embedPkg.beatSyncSpec,
      secondTimeline: embedPkg.secondTimeline,
      scriptTable: embedPkg.scriptTable,
      nodes: [],
      edges: []
    })
  }), env)).json();
  assert.equal(postRes.ok, true);
  assert.equal(postRes.project.secondTimeline.length, 20);
  assert.equal(postRes.project.rollArchitecture.tracks.length, 10);
  assert.ok(postRes.project.secondTimeline[0].frameComposition && postRes.project.secondTimeline[0].animationSpec && postRes.project.secondTimeline[0].motionSpec && postRes.project.secondTimeline[0].rRoll);
  assert.equal(postRes.project.beatSyncSpec.bpm, 120);
});

test('Ruby电脑 alias, /api/credits/live calibrate/deduct + report hook, runningSlots stats, and UI health strip work end-to-end', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const pcCode = await readFile(new URL('../suishouji-preview/ip/processing-center.js', import.meta.url), 'utf8');
  assert.ok(pcCode.includes('视频分身 3 号 · Ruby 电脑'));
  assert.ok(pcCode.includes('data-pc-pin-all-mbp'));
  assert.ok(pcCode.includes('pc-health-strip'));

  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;

  const cap = U.summarizeClusterCapacity(
    [
      { runnerId: 'linzhihaodeMacBook-Air.local', online: true, paused: true, maxConcurrency: 3, activeCount: 0 },
      { runnerId: 'macdeMacBook-Pro.local', online: true, paused: false, maxConcurrency: 3, activeCount: 2 }
    ],
    [
      { id: 'p1', queueStatus: 'processing', claimedBy: 'macdeMacBook-Pro.local', leaseExpiresAt: '2099-01-01T00:00:00Z' },
      { id: 'p2', queueStatus: 'processing', claimedBy: 'macdeMacBook-Pro.local', leaseExpiresAt: '2099-01-01T00:00:00Z' },
      { id: 'p3', queueStatus: 'processing', claimedBy: '' },
      { id: 'p4', queueStatus: 'processing', claimedBy: '' }
    ],
    3
  );
  assert.equal(cap.runningSlots, 2);
  assert.equal(cap.waitingClaimCount, 2);
  assert.equal(cap.isOverCapacity, false);

  const crSnap = U.resolveGoogleCreditsSnapshot({
    flowBurnToday: 30,
    geminiCallsToday: 4,
    googleMeta: { remaining: 24600, monthlyQuota: 25000, syncedAt: new Date().toISOString() }
  });
  assert.equal(crSnap.flowBurnToday, 30);
  assert.equal(crSnap.geminiCallsToday, 4);
  assert.equal(crSnap.isStale, false);

  const builtWorker = (await import(`../build/online-worker.mjs?v33=${Date.now()}`)).default;
  const kvStore = new Map();
  const env = {
    STATE_KV: {
      async get(k, type) {
        const val = kvStore.get(k);
        if (!val) return null;
        return type === 'json' ? JSON.parse(val) : val;
      },
      async put(k, v) { kvStore.set(k, String(v)); }
    },
    GDRIVE_FETCH_OVERRIDE: {
      videos: { videos: [] },
      conversations: { items: [], credits: { googleMeta: { remaining: 25000, monthlyQuota: 25000 } } },
      canvas: {
        projects: [
          { id: 'cp-ruby-test-1', title: '测试任务1', queueStatus: 'processing', currentStep: 'script', claimedBy: 'macdeMacBook-Pro.local', leaseEpoch: 1, leaseExpiresAt: '2099-01-01T00:00:00Z', nodes: [], edges: [] }
        ]
      },
      benchmarks: { items: [] },
      bgm: { items: [] }
    }
  };
  const headers = { 'content-type': 'application/json', origin: ORIGIN, 'x-workspace-id': WORKSPACE_ID };

  // Legacy alias auto-migrated to Ruby 电脑 in /api/runner/status
  await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/heartbeat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ runnerId: 'mac-home-2.local', hostname: 'mac-home-2.local', displayName: '视频分身 3 号 · 家里 Mac #2', paused: true })
  }), env);
  const statusRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/status`), env)).json();
  const rubyNode = statusRes.runners.find(r => r.runnerId === 'mac-home-2.local');
  assert.equal(rubyNode.displayName, '视频分身 3 号 · Ruby 电脑');
  assert.equal(statusRes.cluster.runningSlots, 1);

  // Calibrate & deduct via /api/credits/live + automatic deduct via /api/runner/report
  const calRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/credits/live`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ mode: 'calibrate', remaining: 24626, monthlyQuota: 25000, detail: '初始校准' })
  }), env)).json();
  assert.equal(calRes.ok, true);
  assert.equal(calRes.credits.googleMeta.remaining, 24626);

  const dedRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/credits/live`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ mode: 'deduct', source: 'Google Flow credits', delta: -20, geminiCalls: 2, detail: 'Flow 2镜' })
  }), env)).json();
  assert.equal(dedRes.credits.googleMeta.remaining, 24606);
  assert.equal(dedRes.credits.flowBurnToday, 20);
  assert.equal(dedRes.credits.geminiCallsToday, 2);

  const repRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/report`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ id: 'cp-ruby-test-1', runnerId: 'macdeMacBook-Pro.local', leaseEpoch: 1, currentStep: 'video', flowCreditsUsed: 10, geminiCalls: 1 })
  }), env)).json();
  assert.equal(repRes.ok, true);
  assert.equal(repRes.credits.googleMeta.remaining, 24596);
  assert.equal(repRes.credits.flowBurnToday, 30);
  assert.equal(repRes.credits.geminiCallsToday, 3);
});

test('v2026.12.09.35 / v2026.12.10.13: topbar 1/2/3 runners, billing HUD removal, daily spend summary & backend credits API', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const pcCode = await readFile(new URL('../suishouji-preview/ip/processing-center.js', import.meta.url), 'utf8');
  const apiQuotaCode = await readFile(new URL('../suishouji-preview/ip/api-quota.js', import.meta.url), 'utf8');

  assert.ok(pcCode.includes('pc-header-runners-widget'));
  assert.ok(pcCode.includes('pc-header-runners-bar'));
  assert.equal(pcCode.includes('pc-credits-orb'), false);
  assert.equal(pcCode.includes('data-pc-log-video-credits'), false);
  assert.equal(pcCode.includes('renderCostOrbInner'), false);
  assert.equal(pcCode.includes('pc-cost-orb'), false);
  assert.equal(pcCode.includes('其他平台余额与核账'), false);
  assert.equal(apiQuotaCode.includes('api-ledger-details'), false);
  assert.equal(apiQuotaCode.includes('/api/credits/live'), false);
  assert.equal(apiQuotaCode.includes('Google One 积分消耗'), false);
  assert.ok(apiQuotaCode.includes('每日花费简报'));

  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;

  // resolveGoogleCreditsSnapshot summarizes today's googleActivity burn automatically
  const shToday = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const autoSnap = U.resolveGoogleCreditsSnapshot({
    flowBurnToday: 0,
    googleMeta: { remaining: 24626, monthlyQuota: 25000 },
    googleActivity: [
      { time: `${shToday} 01:00:00`, source: 'Google Flow credits', delta: '-24', detail: 'Flow 镜头' },
      { time: `${shToday} 01:05:00`, source: 'Google Flow credits', delta: '-10', detail: 'Flow 镜头' },
      { time: `${shToday} 01:10:00`, source: '余额校准', delta: '-100', detail: '校准忽略' }
    ]
  });
  assert.equal(autoSnap.used, 374);
  assert.equal(autoSnap.flowBurnToday, 34);

  // resolveProjectCreditInfo distinguishes confirmed actual usage vs shot-based estimation
  const actualInfo = U.resolveProjectCreditInfo({
    id: 'cp-act-1',
    title: '实耗确认视频',
    usageMetrics: { flowCredits: 24, geminiCalls: 2, creditsConfirmed: true, creditsNote: '实耗 24 分' }
  }, autoSnap);
  assert.equal(actualInfo.mode, 'actual');
  assert.equal(actualInfo.credits, 24);
  assert.equal(actualInfo.label, '实耗 24 分');

  const estInfo = U.resolveProjectCreditInfo({
    id: 'cp-est-1',
    title: '待估算视频',
    scriptTable: [{ shotNo: 'S1' }, { shotNo: 'S2' }, { shotNo: 'S3' }]
  }, autoSnap);
  assert.equal(estInfo.mode, 'estimated');
  assert.equal(estInfo.shotCount, 3);
  assert.equal(estInfo.credits, 30);

  // Backend: mergeCreditsWithLive today burn + perVideoCredits + project/video sync across GDrive & D1
  const builtWorker = (await import(`../build/online-worker.mjs?v35=${Date.now()}`)).default;
  const kvStore = new Map();
  const gdEnv = {
    STATE_KV: {
      async get(k, type) {
        const val = kvStore.get(k);
        if (!val) return null;
        return type === 'json' ? JSON.parse(val) : val;
      },
      async put(k, v) { kvStore.set(k, String(v)); }
    },
    GDRIVE_FETCH_OVERRIDE: {
      videos: { videos: [] },
      conversations: {
        items: [],
        credits: {
          googleMeta: { remaining: 24626, monthlyQuota: 25000 },
          googleActivity: [
            { time: `${shToday} 00:58:24`, source: 'Google Flow credits', delta: '-10', detail: 'Flow 生成扣分' },
            { time: `${shToday} 00:55:13`, source: 'Google Flow credits', delta: '-24', detail: 'Flow 生成扣分' }
          ]
        }
      },
      canvas: {
        projects: [
          {
            id: 'cp-v35-gd-1',
            title: 'GDrive 单视频积分实耗测试',
            queueStatus: 'processing',
            currentStep: 'video',
            claimedBy: 'macdeMacBook-Pro.local',
            leaseEpoch: 1,
            leaseExpiresAt: '2099-01-01T00:00:00Z',
            nodes: [],
            edges: []
          }
        ]
      },
      benchmarks: { items: [] },
      bgm: { items: [] }
    }
  };
  const headers = { 'content-type': 'application/json', origin: ORIGIN, 'x-workspace-id': WORKSPACE_ID };

  const liveGet = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/credits/live`), gdEnv)).json();
  assert.equal(liveGet.ok, true);
  assert.equal(liveGet.credits.monthlyUsed, 374);
  assert.equal(liveGet.credits.flowBurnToday, 34);
  assert.ok(Array.isArray(liveGet.credits.perVideoCredits));

  // Deduct linked to projectId updates Google One ledger + project usageMetrics.flowCredits
  const dedProj = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/credits/live`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      mode: 'deduct',
      source: 'Google Flow credits',
      delta: -20,
      geminiCalls: 1,
      projectId: 'cp-v35-gd-1',
      videoTitle: 'GDrive 单视频积分实耗测试',
      detail: 'Flow 2镜实耗'
    })
  }), gdEnv)).json();
  assert.equal(dedProj.ok, true);
  assert.equal(dedProj.credits.googleMeta.remaining, 24606);
  assert.equal(dedProj.credits.monthlyUsed, 394);
  assert.ok(dedProj.credits.perVideoCredits.some(x => x.projectId === 'cp-v35-gd-1' && x.credits === 20));

  const gdCanvasAfterDed = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), gdEnv)).json();
  const gdProj1 = gdCanvasAfterDed.projects.find(p => p.id === 'cp-v35-gd-1');
  assert.equal(gdProj1.usageMetrics.flowCredits, 20);
  assert.equal(gdProj1.usageMetrics.creditsConfirmed, true);

  // Runner report accumulates flowCreditsUsed onto project usageMetrics without double counting
  const repGd = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/report`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'cp-v35-gd-1',
      runnerId: 'macdeMacBook-Pro.local',
      leaseEpoch: 1,
      currentStep: 'voice',
      flowCreditsUsed: 10,
      geminiCalls: 1
    })
  }), gdEnv)).json();
  assert.equal(repGd.ok, true);
  assert.equal(repGd.project.usageMetrics.flowCredits, 30);
  assert.equal(repGd.project.usageMetrics.geminiCalls, 2);
  assert.equal(repGd.project.usageMetrics.creditsConfirmed, true);
  assert.ok(repGd.credits.perVideoCredits.some(x => x.projectId === 'cp-v35-gd-1' && x.credits === 30));
});

test('v2026.12.10.01: all-pages UI polish removes redundant controls/copy while keeping core hooks', async () => {
  const pcCode = await readFile(new URL('../suishouji-preview/ip/processing-center.js', import.meta.url), 'utf8');
  const vpCode = await readFile(new URL('../suishouji-preview/ip/video-preview.js', import.meta.url), 'utf8');
  const phCode = await readFile(new URL('../suishouji-preview/ip/phone-control.js', import.meta.url), 'utf8');
  const buildScript = await readFile(new URL('../scripts/build-online.mjs', import.meta.url), 'utf8');
  const builtWorker = (await import(`../build/online-worker.mjs?v10=${Date.now()}`)).default;

  assert.equal(buildScript.includes('存储说明'), false, 'build-online must not inject storage-info');
  assert.equal(pcCode.includes('pb-queue-note'), false, 'backlog redundant flow banner removed');
  assert.equal(pcCode.includes('pb-goto-benchmarks'), false, 'backlog duplicate nav removed');
  assert.equal(pcCode.includes('sf-goto-backlog'), false, 'script-factory duplicate nav removed');
  assert.equal(pcCode.includes('pc-goto-backlog'), false, 'processing-center duplicate nav removed');
  assert.equal(vpCode.includes('vp-goto-processing'), false, 'video-preview duplicate nav removed');
  assert.equal(phCode.includes('ph-legacy-notes'), false, 'phone-control legacy 50-notes block removed');
  assert.ok(pcCode.includes('data-pc-toggle-cluster'), 'cluster panel supports compact toggle');

  const htmlRes = await builtWorker.fetch(new Request(`${ORIGIN}/ip/index.html`), {});
  const html = await htmlRes.text();
  assert.equal(html.includes('storage-info'), false, 'built /ip/index.html omits storage-info');
  const catRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/system/catalog`), {
    DB: createSqliteD1()
  })).json();
  assert.equal(catRes.version, 'v2026.12.10.19');
});

test('9/15-grid storyboard generator, R-Roll audio/visual conflict validator, and female test voice persistence work end-to-end', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const studioCode = await readFile(new URL('../suishouji-preview/ip/script-layers-studio.js', import.meta.url), 'utf8');
  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  runInNewContext(studioCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;
  const S = sandbox.globalThis.ScriptLayersStudio;

  // 1) 180s (3 min) video builds 12 x 15-grid groups (or 20 groups for 300s)
  const grid15 = U.buildStoryboardGridPlan({ id: 'cp-grid-180', title: '比高TK避坑' }, { gridMode: '15grid', totalDurationSec: 180 });
  assert.equal(grid15.cols, 5);
  assert.equal(grid15.rows, 3);
  assert.equal(grid15.cellsPerGrid, 15);
  assert.equal(grid15.groupCount, 12);
  assert.equal(grid15.groups[0].cells.length, 15);
  assert.ok(grid15.groups[0].cells[0].primaryRoll);

  const grid9 = U.buildStoryboardGridPlan({ id: 'cp-grid-27', title: '九宫格测试' }, { gridMode: '9grid', totalDurationSec: 27 });
  assert.equal(grid9.cols, 3);
  assert.equal(grid9.cellsPerGrid, 9);
  assert.equal(grid9.groupCount, 3);

  // 2) Detect and auto-fix R-Roll/VO/SFX conflicts
  const brokenProj = {
    id: 'cp-broken-roll',
    title: '冲突测试',
    secondTimeline: [
      { sec: 0, audioVO: '双声道同时朗读', bRoll: '全屏静态图', rRoll: '全屏弹幕', audioSFX: 'whoosh + pop + impact', audioBGM: '' }
    ]
  };
  const badCheck = U.validateMultiTrackLogic(brokenProj);
  assert.equal(badCheck.ok, false);
  assert.ok(badCheck.p0Count >= 2);
  const fixed = U.autoFixMultiTrackLogic(brokenProj);
  assert.equal(fixed.validation.ok, true);
  assert.equal(fixed.validation.p0Count, 0);

  // 3) Studio HTML renders 9/15 grid module & female test voices exist
  const studioHtml = S.renderStudioHtml({ id: 'cp-sls-grid', title: '宫格渲染测试' });
  assert.ok(studioHtml.includes('九宫格 / 十五宫格分镜图生成'));
  assert.ok(studioHtml.includes('sls-storyboard-grid'));
  const voices = U.getAvailableTestVoices();
  assert.equal(voices.defaultMale.id, 'male-qn-jingying-jingpin');
  assert.ok(voices.femaleTests.some(v => v.id === 'female-shaonv-jingpin' && v.speed === 1.22));

  // 4) Worker persists storyboardGrid in both D1 and GDrive modes
  const builtWorker = (await import(`../build/online-worker.mjs?grid=${Date.now()}`)).default;
  const headers = { 'Content-Type': 'application/json', 'X-Workspace-Id': 'a0000000-0000-4000-8000-000000000001', Origin: ORIGIN };
  const d1Env = { DB: createSqliteD1() };
  const saveRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'cp-grid-persist-1',
      title: '十五宫格持久化测试',
      voiceTrack: voices.femaleTests[0],
      storyboardGrid: grid15,
      nodes: [],
      edges: []
    })
  }), d1Env)).json();
  assert.equal(saveRes.ok, true);
  assert.equal(saveRes.project.storyboardGrid.gridMode, '15grid');
  assert.equal(saveRes.project.storyboardGrid.groupCount, 12);
  assert.equal(saveRes.project.voiceTrack.id, 'female-shaonv-jingpin');

  const dispatchRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects/cp-grid-persist-1/dispatch`), d1Env)).json();
  assert.equal(dispatchRes.ok, true);
  assert.equal(dispatchRes.envelope.storyboardGrid.cellsPerGrid, 15);
  assert.equal(dispatchRes.envelope.voiceTrack.id, 'female-shaonv-jingpin');
});

test('backlog Top 20 progressive schedule, script factory max-5 concurrency, and multi-grid prompt canvas integration', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const studioCode = await readFile(new URL('../suishouji-preview/ip/script-layers-studio.js', import.meta.url), 'utf8');
  const pcCode = await readFile(new URL('../suishouji-preview/ip/processing-center.js', import.meta.url), 'utf8');
  const vcCode = await readFile(new URL('../suishouji-preview/ip/video-canvas.js', import.meta.url), 'utf8');

  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  runInNewContext(studioCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;
  const S = sandbox.globalThis.ScriptLayersStudio;

  // 1) Backlog Top 20 progressive schedule window + reserve pool (#21+)
  const mixed = [];
  for (let i = 1; i <= 25; i++) {
    mixed.push({
      id: `cp-b-${String(i).padStart(2, '0')}`,
      title: `待加工素材 #${i}`,
      queueStatus: 'queued',
      currentStep: 'queued',
      queueOrder: i * 10
    });
  }
  const sched = U.partitionBacklogSchedule(mixed, 20);
  assert.equal(sched.limit, 20);
  assert.equal(sched.scheduledCount, 20);
  assert.equal(sched.reserveCount, 5);
  assert.equal(sched.activeWindow[0].id, 'cp-b-01');
  assert.equal(sched.activeWindow[19].id, 'cp-b-20');
  assert.equal(sched.reservePool[0].id, 'cp-b-21');

  // When item #01 enters script processing, #21 progresses into Top 20 (#20)
  mixed[0].queueStatus = 'processing';
  mixed[0].currentStep = 'script';
  const schedAfter = U.partitionBacklogSchedule(mixed, 20);
  assert.equal(schedAfter.scheduledCount, 20);
  assert.equal(schedAfter.reserveCount, 4);
  assert.equal(schedAfter.activeWindow[19].id, 'cp-b-21');

  // 2) Script factory independent concurrency capped at 5
  assert.equal(U.clampScriptConcurrency(9), 5);
  assert.equal(U.clampScriptConcurrency(0), 1);
  assert.equal(U.clampScriptConcurrency(null, 5), 5);
  const scriptPool = [
    ...mixed,
    { id: 'cp-s-2', queueStatus: 'processing', currentStep: 'deconstruct' },
    { id: 'cp-s-3', queueStatus: 'processing', currentStep: 'script' },
    { id: 'cp-v-1', queueStatus: 'processing', currentStep: 'video' }
  ];
  const sfCap = U.summarizeScriptFactoryConcurrency(scriptPool, 8);
  assert.equal(sfCap.maxConcurrency, 5);
  assert.equal(sfCap.activeCount, 3);
  assert.equal(sfCap.availableSlots, 2);
  assert.equal(sfCap.isOverCapacity, false);

  // 3) Multi-grid prompt builder + interactive canvas hooks in both ScriptLayersStudio & VideoCanvas
  const proj = { id: 'cp-grid-prompt', title: '比高 TK 15宫格测试', aspect: '9:16' };
  const promptText = U.buildStoryboardGridPrompt(proj, 0);
  assert.ok(promptText.includes('5x3 (15-panel)'));
  assert.ok(promptText.includes('Panel #01'));
  assert.ok(promptText.includes('Panel #15'));

  const canvasHtml = S.renderStoryboardCanvasHtml(proj);
  assert.ok(canvasHtml.includes('data-sls-copy-grid-prompt="1"'));
  assert.ok(canvasHtml.includes('data-sls-grid-img-url'));
  assert.ok(canvasHtml.includes('data-sls-cell-prompt="1"'));
  assert.ok(pcCode.includes('推送已立项 S/A 剧本'));
  assert.ok(pcCode.includes('sf-conc-inc'));
  assert.ok(vcCode.includes('vc-grid-canvas-host'));
});

test('content development completeness, preserved-script vault, curated S/A selectionBrief, and worker persistence', async () => {
  const utilsCode = await readFile(new URL('../suishouji-preview/ip/processing-utils.js', import.meta.url), 'utf8');
  const pcCode = await readFile(new URL('../suishouji-preview/ip/processing-center.js', import.meta.url), 'utf8');
  const sandbox = { globalThis: {} };
  runInNewContext(utilsCode, sandbox);
  const U = sandbox.globalThis.ProcessingUtils;

  // 1) Preserved-script detection & partitioning
  const rawPaused = { id: 'cp-raw-paused', title: '未做剧本暂停', queueStatus: 'paused', status: '已关停·待精细化选片', currentStep: 'deconstruct' };
  const preservedByGate = {
    id: 'cp-feishu-20261210-series2-real2anime',
    title: '系列2发布样片 · 真人对话转动漫',
    queueStatus: 'paused',
    status: '已暂停·剧本已保留',
    currentStep: 'script',
    gates: { scriptApproved: true, imagesApproved: false, videoReady: false },
    scriptTable: new Array(6).fill({ shotNo: 'S01', line: '测试' }),
    embedHiCreator: true,
    selectionBrief: { tier: 'A', series: 'series2_anime', hookAngle: '前3秒反转', decision: 'preserve_script' }
  };
  const completedItem = {
    id: 'cp-bm-dy-7663365091283153893',
    title: '@牟牟刘啊 · 鱼竿',
    queueStatus: 'completed',
    status: '待审片',
    currentStep: 'done',
    linkedVideoId: 'vid-cp-bm-dy-7663365091283153893',
    gates: { scriptApproved: true, imagesApproved: true, videoReady: true },
    embedHiCreator: true,
    selectionBrief: { tier: 'S', series: 'series4_workflow', decision: 'approved_video' }
  };

  assert.equal(U.isPreservedScriptProject(rawPaused), false);
  assert.equal(U.isPreservedScriptProject(preservedByGate), true);
  assert.equal(U.deriveWorkflowPhase(preservedByGate), 'script_preserved');

  const part = U.partitionFactories([rawPaused, preservedByGate, completedItem]);
  assert.deepEqual(Array.from(part.backlog.map(x => x.id)), ['cp-raw-paused']);
  assert.deepEqual(Array.from(part.preservedScripts.map(x => x.id)), ['cp-feishu-20261210-series2-real2anime']);
  assert.deepEqual(Array.from(part.scriptFactory.map(x => x.id)), ['cp-feishu-20261210-series2-real2anime']);
  assert.deepEqual(Array.from(part.completed.map(x => x.id)), ['cp-bm-dy-7663365091283153893']);

  // 2) Completeness & 7-stage lifecycle summary
  const mediaVideos = [
    { id: 'vid-cp-bm-dy-7663365091283153893', status: '待审片' },
    { id: 'vid-approved-1', status: '审核通过' },
    { id: 'vid-sched-1', status: '已排期' }
  ];
  const videosById = new Map(mediaVideos.map(v => [v.id, v]));
  const c1 = U.evaluateContentCompleteness(preservedByGate, videosById);
  assert.equal(c1.doneCount, 2); // selection + script
  assert.equal(c1.pct, 40);
  const c2 = U.evaluateContentCompleteness(completedItem, videosById);
  assert.equal(c2.gates.selection, true);
  assert.equal(c2.gates.sample, true);
  assert.equal(c2.gates.publish, false);

  const lc = U.summarizeContentLifecycle([rawPaused, preservedByGate, completedItem], mediaVideos);
  assert.equal(lc.backlogTotal, 1);
  assert.equal(lc.scriptPreserved, 1);
  assert.equal(lc.videoCompleted, 1);
  assert.equal(lc.samplePending, 1);
  assert.equal(lc.sampleApproved, 1);
  assert.equal(lc.publishScheduled, 1);

  assert.ok(pcCode.includes('renderContentLifecycleBarHtml'));
  assert.ok(pcCode.includes('openSelectionBriefDialog'));
  assert.ok(pcCode.includes('script_preserved'));

  // 3) Worker persistence for selectionBrief and runner /report linkedVideoId
  const env = { DB: createSqliteD1() };
  const createRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-workspace-id': WORKSPACE_ID },
    body: JSON.stringify({
      id: 'cp-curated-test-01',
      title: '系列3 · 精细化选片持久测试',
      queueStatus: 'paused',
      status: '已暂停·剧本已保留',
      currentStep: 'script',
      gates: { scriptApproved: true },
      nodes: [],
      edges: [],
      selectionBrief: {
        tier: 'S',
        series: 'series3_ip',
        hookAngle: '前3秒痛点对比',
        targetAudience: '出海卖家',
        selectionNote: '保留剧本待精做',
        decision: 'preserve_script'
      }
    })
  }), env);
  assert.equal(createRes.status, 200);
  const created = await createRes.json();
  assert.equal(created.project.selectionBrief.tier, 'S');
  assert.equal(created.project.selectionBrief.series, 'series3_ip');
  assert.equal(created.project.selectionBrief.decision, 'preserve_script');

  const reportRes = await worker.fetch(new Request(`${ORIGIN}/api/runner/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-workspace-id': WORKSPACE_ID },
    body: JSON.stringify({
      id: 'cp-curated-test-01',
      boardOverride: true,
      linkedVideoId: 'vid-curated-test-01',
      selectionBrief: {
        tier: 'A',
        series: 'series3_ip',
        decision: 'approved_video'
      }
    })
  }), env);
  assert.equal(reportRes.status, 200);
  const reported = await reportRes.json();
  assert.equal(reported.project.linkedVideoId, 'vid-curated-test-01');
  assert.equal(reported.project.selectionBrief.tier, 'A');
  assert.equal(reported.project.selectionBrief.decision, 'approved_video');

  const listRes = await worker.fetch(new Request(`${ORIGIN}/api/canvas/projects`, {
    headers: { 'x-workspace-id': WORKSPACE_ID }
  }), env);
  assert.equal(listRes.status, 200);
  const listData = await listRes.json();
  const listed = (listData.projects || []).find(p => p.id === 'cp-curated-test-01');
  assert.ok(listed, 'project returned by GET /api/canvas/projects');
  assert.equal(listed.linkedVideoId, 'vid-curated-test-01');
  assert.equal(listed.selectionBrief.tier, 'A');
  assert.equal(listed.selectionBrief.decision, 'approved_video');

  // 4) Simplified 3-step workflow, state recovery/modification & context BGM/motion matching
  assert.equal(U.SIMPLE_FLOW_STEPS.length, 3);
  assert.equal(U.SIMPLE_FLOW_STEPS[0].title, '① 开始接单');
  assert.equal(U.SIMPLE_FLOW_STEPS[1].title, '② 开始拆解');
  assert.equal(U.SIMPLE_FLOW_STEPS[2].title, '③ 开始制作视频');
  assert.equal(U.deriveSimpleTaskState({ queueStatus: 'queued' }).label, '已接单');
  const recPatch = U.buildSimpleStateRecoveryPatch('accepted', { id: 'p1', gates: { scriptApproved: true } });
  assert.equal(recPatch.queueStatus, 'queued');
  assert.equal(recPatch.status, '已接单');
  assert.equal(recPatch.claimedBy, '');
  const ctxMatch = U.matchContextBgmAndMotion({ title: '海外达人 TikTok 建联实战' });
  assert.equal(ctxMatch.bgmStyle, 'Lo-Fi 轻松律动');
  assert.ok(pcCode.includes('changeProjectSimpleState'));
  assert.ok(pcCode.includes('data-pc-simple-state'));
});
