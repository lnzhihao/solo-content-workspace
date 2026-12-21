import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  calculateVideoCost,
  summarizeConsumption,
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

test('summarizeConsumption aggregates snapshot tokens, liquid wallets, and deepseek config status', () => {
  const summary = summarizeConsumption({
    snapshot: {
      format: 'ai-usage-snapshot-v1',
      generatedAt: '2026-12-21T08:43:37.740Z',
      source: 'local ~/.opentoken/cache',
      providers: [
        { match: 'antigravity', last7dTokens: 2225346500, last30dTokens: 5116346630, sessions: 1121, models: ['gemini-4-neon'] },
        { match: 'chatgpt', last7dTokens: 83835282, last30dTokens: 13424929510, sessions: 198, models: ['gpt-6.2-sol'] }
      ],
      localAssets: { localVideoCount: 29, localVideoBytes: 515281029, deepseekConfigured: false }
    },
    everyinfraBalanceUsd: 85.386375,
    aipiBalanceCny: 16.53,
    videosCount: 127
  });
  assert.equal(summary.tokens.antigravity30d, 5116346630);
  assert.equal(summary.tokens.codex30d, 13424929510);
  assert.equal(summary.tokens.total30dTokens, 18541276140);
  assert.equal(summary.wallets.everyinfraUsd, 85.39);
  assert.equal(summary.wallets.aipiCny, 16.53);
  assert.equal(summary.wallets.deepseekCny, 362.67);
  assert.equal(summary.videosHosted, 127);
  assert.match(formatTokensCn(18541276140), /185\.41 亿/);
  const deepseekRes = summary.resources.find(r => r.id === 'res-deepseek');
  assert.equal(deepseekRes.status, 'action_needed');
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

test('built online worker bundles consumption dashboard, /api/consumption/summary, and anime-1to1-factory', async () => {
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

  const jsRes = await worker.fetch(new Request('https://work.suishouji.wang/ip/app-bundle.js'), {});
  assert.equal(jsRes.status, 200);
  const jsText = await jsRes.text();
  assert.ok(jsText.includes('ConsumptionDashboard'));
  assert.ok(jsText.includes('anime-1to1-factory'));
  assert.ok(jsText.includes('消费看板'));
});
