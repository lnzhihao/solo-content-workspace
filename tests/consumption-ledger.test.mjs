import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  calculateVideoCost,
  summarizeConsumption,
  sliceDailySeries,
  sortResourcesByConsumption,
  formatTokensCn,
  VIDEO_COST_PROFILES
} from '../src/domain/consumption-ledger.mjs';
import { createApiHandler } from '../src/api.mjs';

test('calculateVideoCost computes anime-1to1-factory Lite credits, marginal cash, and amortized all-in cost', () => {
  const noTts = calculateVideoCost({
    profileId: 'anime_1to1_lite',
    shots: 9,
    includeTts: false,
    monthlyVideos: 60,
    usdToCny: 7.3
  });
  assert.equal(noTts.flowCredits, 45);
  assert.equal(noTts.deepseekCny, 0.06);
  assert.equal(noTts.ttsCny, 0);
  assert.equal(noTts.marginalCny, 0.06);
  assert.equal(noTts.batch3.flowCredits, 135);
  assert.equal(noTts.batch3.marginalCny, 0.18);
  assert.ok(noTts.allInCny > noTts.marginalCny);

  const withTts = calculateVideoCost({
    profileId: 'anime_1to1_lite',
    shots: 8,
    includeTts: true,
    monthlyVideos: 60,
    usdToCny: 7.3
  });
  assert.equal(withTts.flowCredits, 40);
  assert.equal(withTts.marginalCny, 0.36);

  const zeroFlow = calculateVideoCost({ profileId: 'code_remotion_zero', shots: 5, includeTts: true });
  assert.equal(zeroFlow.flowCredits, 0);
  assert.equal(zeroFlow.shots, 0);
  assert.equal(zeroFlow.marginalCny, 0.34);
  assert.ok(VIDEO_COST_PROFILES.length >= 4);
});

test('summarizeConsumption ranks resources strictly descending by recent consumption and drops stale Flow copy', () => {
  const summary = summarizeConsumption({
    snapshot: {
      format: 'ai-usage-snapshot-v1',
      generatedAt: '2026-12-22T06:30:00.000Z',
      source: 'local ~/.opentoken/cache + Flow credits_ledger.json',
      providers: [
        { match: 'antigravity', last3dTokens: 1301101688, last7dTokens: 2533239185, last30dTokens: 5490871379, sessions: 1237, models: ['gemini-4-neon'] },
        { match: 'chatgpt', last3dTokens: 1216992, last7dTokens: 9679494, last30dTokens: 13425401057, sessions: 199, models: ['gpt-6.2-sol'] }
      ],
      localAssets: {
        localVideoCount: 29,
        localVideoBytes: 515281029,
        deepseekConfigured: false,
        flowBatchLedger: {
          batchId: '20261222-suishouji-10-hicreator',
          status: 'running',
          initialBalance: 23714,
          creditsSpent: 5280,
          flowCreditsBalanceAfter: 18434
        }
      }
    },
    everyinfraBalanceUsd: 85.386375,
    aipiBalanceCny: 16.53,
    videosCount: 131
  });
  assert.equal(summary.tokens.antigravity30d, 5490871379);
  assert.equal(summary.tokens.codex30d, 13425401057);
  assert.equal(summary.flow.spent, 5280);
  assert.equal(summary.flow.remaining, 18434);
  assert.equal(summary.wallets.everyinfraUsd, 85.39);
  assert.equal(summary.wallets.aipiCny, 16.53);
  assert.equal(summary.wallets.deepseekCny, 362.67);
  assert.match(formatTokensCn(18541276140), /185\.41 亿/);

  // Strictly descending consumptionScore
  for (let i = 1; i < summary.resources.length; i++) {
    assert.ok(summary.resources[i - 1].consumptionScore >= summary.resources[i].consumptionScore);
  }
  // Top 2 must be Antigravity and Google Flow (highest recent burn)
  assert.deepEqual(summary.resources.slice(0, 2).map(r => r.id).sort(), ['res-antigravity', 'res-google-flow']);
  // No stale "待核 Flow" copy
  assert.equal(JSON.stringify(summary.resources).includes('待核 Flow'), false);

  const deepseekRes = summary.resources.find(r => r.id === 'res-deepseek');
  assert.equal(deepseekRes.status, 'action_needed');
});

test('sliceDailySeries slices real 3d / 7d / 90d ranges without fabricating history', () => {
  const raw = [
    { date: '2026-12-16', agTokens: 0, codexTokens: 0, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-17', agTokens: 100, codexTokens: 50, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-18', agTokens: 200, codexTokens: 0, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-19', agTokens: 0, codexTokens: 0, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-20', agTokens: 300, codexTokens: 0, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-21', agTokens: 400, codexTokens: 100, flowCredits: 35, apiCashCny: 0 },
    { date: '2026-12-22', agTokens: 500, codexTokens: 0, flowCredits: 5280, apiCashCny: 0 }
  ];
  const s3 = sliceDailySeries(raw, 3);
  assert.equal(s3.points.length, 3);
  assert.equal(s3.totals.agTokens, 1200);
  assert.equal(s3.totals.codexTokens, 100);
  assert.equal(s3.totals.flowCredits, 5315);
  assert.equal(s3.dataStartDate, '2026-12-17');

  const s7 = sliceDailySeries(raw, 7);
  assert.equal(s7.points.length, 7);
  assert.equal(s7.totals.totalTokens, 1650);

  const sorted = sortResourcesByConsumption([
    { name: 'Low', consumptionScore: 1 },
    { name: 'High', consumptionScore: 99 },
    { name: 'Mid', consumptionScore: 10 }
  ]);
  assert.deepEqual(sorted.map(x => x.name), ['High', 'Mid', 'Low']);
});

test('createApiHandler serves GET /api/consumption/summary only when authenticated', async () => {
  const unauthApi = createApiHandler({ env: { DEEPSEEK_API_KEY: 'secret-ds' } });
  const r401 = await unauthApi(new Request('http://localhost/api/consumption/summary'));
  assert.equal(r401.status, 401);

  const authApi = createApiHandler({
    authenticate: async () => true,
    env: { DEEPSEEK_API_KEY: 'secret-ds' },
    getUsageSnapshot: async () => ({
      format: 'ai-usage-snapshot-v1',
      providers: [{ match: 'antigravity', last7dTokens: 1000, last30dTokens: 2000, sessions: 2 }]
    })
  });
  const res = await authApi(new Request('http://localhost/api/consumption/summary?monthlyVideos=30'));
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.equal(text.includes('secret-ds'), false);
  const data = JSON.parse(text);
  assert.equal(data.ok, true);
  assert.equal(data.deepseekConfigured, true);
  assert.equal(data.tokens.antigravity30d, 2000);
  assert.equal(data.unitCosts.animeSilentOrEn.monthlyVideos, 30);
});

test('built online worker bundles minimalist 接口消耗看板, /api/consumption/summary, and real dailySeries', async () => {
  const workerSource = await readFile(new URL('../build/online-worker.mjs', import.meta.url), 'utf8');
  const mod = await import(`data:text/javascript;base64,${Buffer.from(workerSource).toString('base64')}`);
  const worker = mod.default;

  const res = await worker.fetch(new Request('https://work.suishouji.wang/api/consumption/summary?monthlyVideos=45'), {});
  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.unitCosts.animeSilentOrEn.flowCredits, 45);
  assert.equal(payload.unitCosts.animeSilentOrEn.monthlyVideos, 45);
  assert.ok(Array.isArray(payload.resources) && payload.resources.length >= 6);
  assert.ok(Array.isArray(payload.dailySeries) && payload.dailySeries.length === 90);
  assert.equal(payload.flow.spent, 5280);
  assert.equal(payload.flow.remaining, 18434);

  const jsRes = await worker.fetch(new Request('https://work.suishouji.wang/ip/app-bundle.js'), {});
  assert.equal(jsRes.status, 200);
  const jsText = await jsRes.text();
  assert.ok(jsText.includes('ConsumptionDashboard'));
  assert.ok(jsText.includes('接口消耗看板'));
  assert.ok(jsText.includes('近 90 天'));
  assert.equal(jsText.includes('待核 Flow'), false);
});
