import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  calculateVideoCost,
  summarizeConsumption,
  sliceDailySeries,
  sortResourcesByConsumption,
  formatTokensCn,
  formatBeijingTime,
  ANTIGRAVITY_MONTHLY_USD,
  SUBSCRIPTION_MONTHLY_USD,
  RESOURCE_CATEGORIES,
  VIDEO_COST_PROFILES
} from '../src/domain/consumption-ledger.mjs';
import { createApiHandler } from '../src/api.mjs';

test('calculateVideoCost computes anime-1to1-factory Lite credits, marginal cash, and amortized all-in cost', () => {
  assert.equal(ANTIGRAVITY_MONTHLY_USD, 199.99);
  assert.equal(SUBSCRIPTION_MONTHLY_USD, 249.99);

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

test('summarizeConsumption defaults to 3d, unifies card & curve totals, uses Beijing time, dual bars, and 4 categories', () => {
  assert.equal(formatBeijingTime('2026-12-22T06:35:00.000Z'), '2026-12-22 14:35 +08:00');
  assert.deepEqual(RESOURCE_CATEGORIES.map(c => c.id), ['thinking', 'video', 'audio', 'image_agg']);

  const dailySeries = [
    { date: '2026-11-27', agTokens: 0, codexTokens: 14000000000, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-16', agTokens: 50560183, codexTokens: 0, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-17', agTokens: 160156840, codexTokens: 0, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-18', agTokens: 585423357, codexTokens: 352262, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-19', agTokens: 71172037, codexTokens: 0, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-20', agTokens: 193077093, codexTokens: 0, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-21', agTokens: 799494855, codexTokens: 1216992, flowCredits: 35, apiCashCny: 0 },
    { date: '2026-12-22', agTokens: 281094836, codexTokens: 0, flowCredits: 5280, apiCashCny: 0 }
  ];

  const snapshot = {
    format: 'ai-usage-snapshot-v1',
    generatedAt: '2026-12-22T06:35:00.000Z',
    source: 'local ~/.opentoken/cache + Flow credits_ledger.json',
    providers: [
      { match: 'antigravity', last3dTokens: 1301101688, last7dTokens: 2474925667, last30dTokens: 5499113234, sessions: 1245, models: ['gemini-4-neon'] },
      { match: 'chatgpt', last3dTokens: 1216992, last7dTokens: 9679494, last30dTokens: 13425401057, sessions: 199, models: ['gpt-6.2-sol'] }
    ],
    dailySeries,
    orcaReadings: [
      { key: 'local|antigravity|default|gemini-weekly', latestValue: 24 },
      { key: 'local|antigravity|default|gemini-5h', latestValue: 4 },
      { key: 'local|codex|default|weekly', latestValue: 2 }
    ],
    localAssets: {
      localVideoCount: 260,
      deepseekConfigured: false,
      flowBatchLedger: {
        batchId: '20261222-suishouji-10-hicreator',
        status: 'running',
        initialBalance: 23714,
        creditsSpent: 5280,
        flowCreditsBalanceAfter: 18434,
        creditsResetNote: 'Resets Jan 8 at 8:25 PM'
      }
    }
  };

  // Default 3d
  const s3 = summarizeConsumption({ snapshot, everyinfraBalanceUsd: 85.386375, aipiBalanceCny: 16.53, videosCount: 131 });
  assert.equal(s3.rangeDays, 3);
  assert.equal(s3.generatedAtBeijing, '2026-12-22 14:35 +08:00');
  assert.equal(s3.subscriptionsMonthlyUsd, 249.99);
  // Top & curve unified: 7d AG must be 2,140,979,201 (21.41 亿), NOT stale 24.75 亿
  assert.equal(s3.tokens.antigravity7d, 2140979201);
  assert.equal(formatTokensCn(s3.tokens.antigravity7d), '21.41 亿');
  assert.equal(s3.tokens.antigravity3d, 1273666784);
  assert.equal(formatTokensCn(s3.tokens.antigravity3d), '12.74 亿');

  // Verify Antigravity $199.99/月 & dual bar percentages
  const ag3 = s3.resources.find(r => r.id === 'res-antigravity');
  assert.equal(ag3.consumedText, '12.74 亿 Tok');
  assert.equal(ag3.consumedLabel, '近3天');
  assert.ok(ag3.remainingText.includes('$199.99/月'));
  assert.equal(ag3.usedPct, 24);
  assert.equal(ag3.remainingPct, 76);

  // Verify Google Flow dual bar (5,280 grey / 18,434 green / 23,714 total)
  const flowCard = s3.resources.find(r => r.id === 'res-google-flow');
  assert.equal(flowCard.categoryGroup, 'video');
  assert.equal(flowCard.usedPct, 22.3);
  assert.equal(flowCard.remainingPct, 77.7);
  assert.ok(flowCard.remainingText.includes('18,434'));
  assert.ok(flowCard.remainingText.includes('1月8日 20:25'));

  // Verify every card's dual bar sums to 100% and zero stale "$99.99" or "待核 Flow"
  for (const r of s3.resources) {
    assert.equal(Math.round((r.usedPct + r.remainingPct) * 10) / 10, 100);
  }
  assert.equal(JSON.stringify(s3.resources).includes('$99.99'), false);
  assert.equal(JSON.stringify(s3.resources).includes('待核 Flow'), false);

  // Verify 2 balanced 4+4 overview groups (eliminating 7+1 orphan row) AND 4 filter category groups
  assert.equal(s3.overviewGroups.length, 2);
  assert.equal(s3.overviewGroups[0].id, 'thinking');
  assert.equal(s3.overviewGroups[0].items.length, 4);
  assert.equal(s3.overviewGroups[1].id, 'multimodal');
  assert.equal(s3.overviewGroups[1].items.length, 4);
  const groupMap = Object.fromEntries(s3.categoryGroups.map(g => [g.id, g]));
  assert.deepEqual(groupMap.thinking.items.map(r => r.id), ['res-antigravity', 'res-chatgpt-codex', 'res-deepseek', 'res-supergrok']);
  assert.deepEqual(groupMap.video.items.map(r => r.id), ['res-google-flow', 'res-aipi']);
  assert.deepEqual(groupMap.audio.items.map(r => r.id), ['res-minimax']);
  assert.deepEqual(groupMap.image_agg.items.map(r => r.id), ['res-everyinfra']);

  // Verify 7d switches card numbers to 21.41 亿
  const s7 = summarizeConsumption({ snapshot, rangeDays: 7 });
  const ag7 = s7.resources.find(r => r.id === 'res-antigravity');
  assert.equal(ag7.consumedText, '21.41 亿 Tok');
  assert.equal(ag7.consumedLabel, '近7天');

  // Verify 90d re-orders ChatGPT/Codex above Antigravity inside thinking group
  const s90 = summarizeConsumption({ snapshot, rangeDays: 90 });
  const thinking90 = s90.categoryGroups.find(g => g.id === 'thinking');
  assert.equal(thinking90.items[0].id, 'res-chatgpt-codex');
  assert.equal(thinking90.items[1].id, 'res-antigravity');

  const deepseekRes = s3.resources.find(r => r.id === 'res-deepseek');
  assert.equal(deepseekRes.status, 'action_needed');
  assert.equal(deepseekRes.usedPct, 0);
  assert.equal(deepseekRes.remainingPct, 100);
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

test('built online worker bundles upgraded 接口消耗看板, /api/consumption/summary, and unified dailySeries', async () => {
  const workerSource = await readFile(new URL('../build/online-worker.mjs', import.meta.url), 'utf8');
  const mod = await import(`data:text/javascript;base64,${Buffer.from(workerSource).toString('base64')}`);
  const worker = mod.default;

  const res = await worker.fetch(new Request('https://work.suishouji.wang/api/consumption/summary?monthlyVideos=45'), {});
  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.rangeDays, 3);
  assert.equal(payload.subscriptionsMonthlyUsd, 249.99);
  assert.equal(payload.tokens.antigravity7d, 2140979201);
  assert.equal(payload.tokens.antigravity3d, 1273666784);
  assert.equal(payload.unitCosts.animeSilentOrEn.flowCredits, 45);
  assert.equal(payload.unitCosts.animeSilentOrEn.monthlyVideos, 45);
  assert.ok(Array.isArray(payload.resources) && payload.resources.length === 8);
  assert.ok(Array.isArray(payload.categoryGroups) && payload.categoryGroups.length === 4);
  assert.ok(Array.isArray(payload.dailySeries) && payload.dailySeries.length === 90);
  assert.equal(payload.flow.spent, 5280);
  assert.equal(payload.flow.remaining, 18434);

  const jsRes = await worker.fetch(new Request('https://work.suishouji.wang/ip/app-bundle.js'), {});
  assert.equal(jsRes.status, 200);
  const jsText = await jsRes.text();
  assert.ok(jsText.includes('ConsumptionDashboard'));
  assert.ok(jsText.includes('接口消耗看板'));
  assert.ok(jsText.includes('已使用（灰）'));
  assert.ok(jsText.includes('剩余（绿）'));
  assert.ok(jsText.includes('音频 / 声音'));
  assert.ok(jsText.includes('$199.99/月'));
  assert.ok(jsText.includes('已核实真实 ¥0.00'));
  assert.equal(jsText.includes('preserveAspectRatio="none"'), false);
  assert.equal(jsText.includes('待核 Flow'), false);
});
