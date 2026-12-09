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
  assert.ok(dataPos < pbPos && pbPos < sfPos && sfPos < pcPos && pcPos < vpPos, '爆款素材榜 -> 待加工库 -> 剧本加工厂 -> 视频加工厂 -> 内容预览');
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
  assert.ok(pcCode.includes('pc-est-route'));
  assert.ok(pcCode.includes('Flow / Gemini'));
  assert.ok(pcCode.includes('Gemini &amp; Google Flow 实时积分'));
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
  assert.equal(catRes.version, 'v2026.12.09.27');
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

test('kvWriteJson falls back to single-row D1 kv_overlay_store on KV quota error and runner prevents 25s duplicate claims', async () => {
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

  // 1. First claim succeeds (1 KV write)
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
  assert.equal(kvPutCount, 1);

  // 2. Immediate second claim (25s tick) by SAME runner returns [] and triggers ZERO KV writes
  const claim2 = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/claim`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ runnerId: 'mac-mini-1', hostname: 'mac-mini', maxSlots: 3, leaseSec: 240 })
  }), env)).json();
  assert.equal(claim2.ok, true);
  assert.equal(claim2.claimed.length, 0);
  assert.equal(kvPutCount, 1);

  // 3. Even after lease expires, same runnerId at same claimedStep is NOT re-claimed (0 extra KV writes)
  const overlayBefore = JSON.parse(kvStore.get('v2db:canvas_overlay'));
  overlayBefore.upserts['cp-kv-test-1'].leaseExpiresAt = '2020-01-01T00:00:00.000Z';
  kvStore.set('v2db:canvas_overlay', JSON.stringify(overlayBefore));

  const claim3 = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/claim`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ runnerId: 'mac-mini-1', hostname: 'mac-mini', maxSlots: 3, leaseSec: 240 })
  }), env)).json();
  assert.equal(claim3.claimed.length, 0);
  assert.equal(kvPutCount, 1);

  // 4. Different runner CAN take over once lease expired
  const claimOther = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/claim`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ runnerId: 'mac-mini-2', hostname: 'mac-2', maxSlots: 3, leaseSec: 240 })
  }), env)).json();
  assert.equal(claimOther.claimed.length, 1);
  assert.equal(claimOther.claimed[0].claimedBy, 'mac-mini-2');
  assert.equal(kvPutCount, 2);

  // 5. Simulate KV daily write quota exhaustion -> writes degrade seamlessly to single-row D1 kv_overlay_store
  failKvPut = true;
  const repRes = await builtWorker.fetch(new Request(`${ORIGIN}/api/runner/report`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: 'cp-kv-test-1',
      currentStep: 'video',
      runnerState: 'running',
      lastLog: 'D1降级写入成功'
    })
  }), env);
  assert.equal(repRes.status, 200);
  const repJson = await repRes.json();
  assert.equal(repJson.project.currentStep, 'video');
  assert.equal(repJson.project.lastLog, 'D1降级写入成功');

  // Reads MUST see the newer D1 overlay instead of stale pre-quota KV data
  const listRes = await (await builtWorker.fetch(new Request(`${ORIGIN}/api/canvas/projects`), env)).json();
  const updatedProj = listRes.projects.find(p => p.id === 'cp-kv-test-1');
  assert.equal(updatedProj.currentStep, 'video');
  assert.equal(updatedProj.lastLog, 'D1降级写入成功');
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
