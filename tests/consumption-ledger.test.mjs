import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  calculateVideoCost,
  summarizeConsumption,
  sliceDailySeries,
  sortResourcesByConsumption,
  formatTokensYi,
  formatTokensCn,
  formatBeijingTime,
  ANTIGRAVITY_MONTHLY_USD,
  CODEX_MONTHLY_USD,
  SUBSCRIPTION_MONTHLY_USD,
  RESOURCE_CATEGORIES,
  VIDEO_COST_PROFILES
} from '../src/domain/consumption-ledger.mjs';
import {
  dedupeCodexTokenEvents,
  summarizeAntigravityWithFirstSeen,
  buildDailySeriesWithCoverage
} from '../scripts/export-opentoken-usage.mjs';
import { createApiHandler } from '../src/api.mjs';

test('subscription prices & unit-video cost remain 100% identical to v206 ($20 Codex, $249.99 total)', () => {
  assert.equal(ANTIGRAVITY_MONTHLY_USD, 199.99);
  assert.equal(CODEX_MONTHLY_USD, 20);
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
  assert.equal(noTts.allInCny, 30.5);
  assert.equal(noTts.batch3.flowCredits, 135);
  assert.equal(noTts.batch3.marginalCny, 0.18);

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

test('formatTokensYi unifies all token counts to 亿 with non-zero significant digits for small positive values', () => {
  assert.equal(formatTokensYi(100_000_000), '1.00 亿');
  assert.equal(formatTokensYi(1_273_666_784), '12.74 亿');
  assert.equal(formatTokensYi(1_200_000), '0.012 亿');
  assert.equal(formatTokensYi(1_216_992), '0.012 亿');
  assert.equal(formatTokensYi(656_877), '0.0066 亿');
  assert.equal(formatTokensYi(340_954), '0.0034 亿');
  assert.equal(formatTokensYi(50_000), '0.00050 亿');
  assert.equal(formatTokensYi(1_234), '0.000012 亿');
  assert.equal(formatTokensYi(50), '0.0000005 亿');
  assert.equal(formatTokensYi(1), '0.00000001 亿');
  assert.equal(formatTokensYi(0), '0 亿');
  assert.equal(formatTokensYi(null), '数据缺失');
  assert.equal(formatTokensCn(1_200_000), '0.012 亿');

  // Positive values must NEVER display as "0" or "0.00 亿"
  for (const pos of [1, 7, 50, 999, 12_345, 340_954, 1_200_000, 9_999_999, 10_000_000, 14_972_549_796]) {
    const out = formatTokensYi(pos);
    assert.ok(out.endsWith(' 亿'), `expected 亿 unit for ${pos}, got ${out}`);
    const numericPart = Number(out.replace(/\s*亿$/, ''));
    assert.ok(numericPart > 0, `positive token ${pos} must not round to 0 (got ${out})`);
  }

  // Sum raw integers FIRST, then convert to 亿 (preventing rounding drift)
  const agRaw = 5_800_210_445; // 58.00 亿
  const cxRaw = 9_172_339_351; // 91.72 亿
  assert.equal(formatTokensYi(agRaw), '58.00 亿');
  assert.equal(formatTokensYi(cxRaw), '91.72 亿');
  // 58.00 + 91.72 would falsely be 149.72; raw sum is 14,972,549,796 -> 149.73 亿
  assert.equal(formatTokensYi(agRaw + cxRaw), '149.73 亿');
});

test('dedupeCodexTokenEvents prevents cumulative total_token_usage snapshot double-counting and duplicate events', () => {
  const events = [
    // Turn 1: cumulative = 31350
    { sessionId: 's1', dateKey: '2026-11-26', model: 'gpt-6.2-astra', totalTokensCum: 31350, lastTokens: 31350 },
    // Duplicate snapshot emitted on reopen (same cumulative 31350) -> MUST be skipped!
    { sessionId: 's1', dateKey: '2026-12-18', model: 'gpt-6.2-astra', totalTokensCum: 31350, lastTokens: 31350 },
    // Turn 2: cumulative = 64638 (delta = 33288, NOT 64638!)
    { sessionId: 's1', dateKey: '2026-11-26', model: 'gpt-6.2-astra', totalTokensCum: 64638, lastTokens: 33288 },
    // Turn 3 on another day: cumulative = 101074 (delta = 36436)
    { sessionId: 's1', dateKey: '2026-11-27', model: 'gpt-6.2-astra', totalTokensCum: 101074, lastTokens: 36436 },
    // Independent session s2
    { sessionId: 's2', dateKey: '2026-11-27', model: 'gpt-6.3-astra', totalTokensCum: 500000, lastTokens: 500000 }
  ];

  const res = dedupeCodexTokenEvents(events);
  assert.equal(res.duplicateEventsSkipped, 1);
  assert.equal(res.acceptedEvents, 4);
  assert.equal(res.totalTokens, 101074 + 500000);
  assert.equal(res.byDay['2026-11-26'], 64638);
  assert.equal(res.byDay['2026-11-27'], 36436 + 500000);
  assert.equal(res.byDay['2026-12-18'], undefined);
});

test('summarizeAntigravityWithFirstSeen deduplicates (convId, idx) and attributes dates via first-seen map', () => {
  const doc = {
    entries: {
      '/Users/mac/.gemini/antigravity/conversations/conv-a.db': {
        mtime_ns: Date.parse('2026-12-22T08:00:00Z') * 1e6,
        data: [
          { idx: 0, input: 1000, output: 200, cache_read: 5000, model: 'gemini-4-neon' },
          { idx: 0, input: 1000, output: 200, cache_read: 5000, model: 'gemini-4-neon' }, // duplicate idx
          { idx: 1, input: 2000, output: 300, cache_read: 7000, model: 'gemini-4-neon' }
        ]
      }
    }
  };
  const firstSeen = {
    'antigravity:conv-a:0': Math.floor(Date.parse('2026-12-05T04:00:00Z') / 1000),
    'antigravity:conv-a:1': Math.floor(Date.parse('2026-12-22T04:00:00Z') / 1000)
  };
  const res = summarizeAntigravityWithFirstSeen(doc, firstSeen, Date.parse('2026-12-22T09:00:00Z'));
  assert.equal(res.audit.duplicateRowsSkipped, 1);
  assert.equal(res.audit.rowsAccepted, 2);
  assert.equal(res.byDay['2026-12-05'], 6200);
  assert.equal(res.byDay['2026-12-22'], 9300);
  assert.equal(res.breakdown.totalAllTime, 15500);
});

test('buildDailySeriesWithCoverage preserves null for missing intervals instead of zero-filling', () => {
  const agByDay = { '2026-12-01': 1_429_726, '2026-12-22': 418_779_405 };
  const cxByDay = { '2026-11-05': 28_510_136, '2026-12-22': 108_900_724 };
  const built = buildDailySeriesWithCoverage(agByDay, cxByDay, {}, {
    minDays: 90,
    nowMs: Date.parse('2026-12-22T09:00:00Z')
  });

  assert.equal(built.dataStartDate, '2026-11-05');
  assert.equal(built.coverage.antigravity.startDate, '2026-12-01');
  assert.equal(built.coverage.codex.startDate, '2026-11-05');
  assert.equal(built.coverage.preNov5HasRealUsage, false);

  const preNov5 = built.series.find(p => p.date === '2026-11-04');
  assert.equal(preNov5.agTokens, null);
  assert.equal(preNov5.codexTokens, null);
  assert.equal(preNov5.totalTokens, null);
  assert.equal(preNov5.agStatus, 'missing');
  assert.equal(preNov5.codexStatus, 'missing');

  const nov15 = built.series.find(p => p.date === '2026-11-15');
  assert.equal(nov15.agTokens, null); // Antigravity not installed yet -> null, NOT 0!
  assert.equal(nov15.codexTokens, 0); // Within Codex coverage -> verified 0
  assert.equal(nov15.totalTokens, 0);

  const dec22 = built.series.find(p => p.date === '2026-12-22');
  assert.equal(dec22.agTokens, 418_779_405);
  assert.equal(dec22.codexTokens, 108_900_724);
  assert.equal(dec22.totalTokens, 418_779_405 + 108_900_724);
});

test('summarizeConsumption supports 3d / 7d / 90d / all windows, unified 亿 unit, missing null preservation, and unchanged $20 / $249.99 prices', () => {
  assert.equal(formatBeijingTime('2026-12-22T06:35:00.000Z'), '2026-12-22 14:35 +08:00');
  assert.deepEqual(RESOURCE_CATEGORIES.map(c => c.id), ['thinking', 'video', 'audio', 'image_agg']);

  const dailySeries = [
    { date: '2026-11-04', agTokens: null, codexTokens: null, totalTokens: null, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-11-05', agTokens: null, codexTokens: 28_510_136, totalTokens: 28_510_136, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-11-27', agTokens: null, codexTokens: 2_374_707_840, totalTokens: 2_374_707_840, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-01', agTokens: 1_429_726, codexTokens: 458_505_990, totalTokens: 459_935_716, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-20', agTokens: 51_088_324, codexTokens: 0, totalTokens: 51_088_324, flowCredits: 0, apiCashCny: 0 },
    { date: '2026-12-21', agTokens: 394_075_516, codexTokens: 1_216_992, totalTokens: 395_292_508, flowCredits: 35, apiCashCny: 0 },
    { date: '2026-12-22', agTokens: 418_779_405, codexTokens: 0, totalTokens: 418_779_405, flowCredits: 5280, apiCashCny: 0 }
  ];

  const snapshot = {
    format: 'ai-usage-snapshot-v1',
    generatedAt: '2026-12-22T06:35:00.000Z',
    source: 'local ~/.codex/sessions + ~/.opentoken/cache/antigravity.json + Flow credits_ledger.json',
    providers: [
      { match: 'antigravity', last3dTokens: 863_943_245, last7dTokens: 865_372_971, last30dTokens: 865_372_971, last90dTokens: 865_372_971, allTimeTokens: 865_372_971, sessions: 1245, models: ['gemini-4-neon'] },
      { match: 'chatgpt', last3dTokens: 1_216_992, last7dTokens: 1_216_992, last30dTokens: 459_722_982, last90dTokens: 2_862_940_958, allTimeTokens: 2_862_940_958, sessions: 199, models: ['gpt-6.2-sol'] }
    ],
    dailySeries,
    orcaReadings: [
      { key: 'local|antigravity|default|gemini-weekly', latestValue: 31 },
      { key: 'local|antigravity|default|gemini-5h', latestValue: 30 },
      { key: 'local|codex|default|weekly', latestValue: 8 }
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
  assert.equal(s3.subscriptionsMonthlyUsd, 249.99);
  assert.equal(s3.subscriptionsMonthlyCny, 1824.93);
  const ag3 = s3.resources.find(r => r.id === 'res-antigravity');
  const cx3 = s3.resources.find(r => r.id === 'res-chatgpt-codex');
  assert.equal(ag3.consumedText, '8.64 亿 Tok');
  assert.equal(cx3.consumedText, '0.012 亿 Tok'); // Unified in 亿 (NOT 1.2 M!)
  assert.equal(cx3.remainingText, '$20/月 · 滚动周限额');
  assert.equal(cx3.balanceText, '$20/月');
  assert.ok(s3.overviewGroups[0].summaryText.includes('$249.99/月'));
  assert.equal(s3.overviewGroups[0].summaryText.includes('$329.99'), false);

  // All-time ('all') starts from earliest real data date 2026-11-05 (skips leading all-null 11-04) and sums raw integers first
  const sAll = summarizeConsumption({ snapshot, rangeDays: 'all' });
  assert.equal(sAll.rangeDays, 'all');
  const allSlice = sliceDailySeries(dailySeries, 'all');
  assert.equal(allSlice.points[0].date, '2026-11-05');
  assert.equal(allSlice.points[0].agTokens, null);
  assert.equal(allSlice.missing.agMissingDays, 2);
  assert.equal(allSlice.totals.agTokens, 865_372_971);
  assert.equal(allSlice.totals.codexTokens, 2_862_940_958);
  assert.equal(allSlice.totals.totalTokens, 865_372_971 + 2_862_940_958);
  const cxAll = sAll.resources.find(r => r.id === 'res-chatgpt-codex');
  assert.equal(cxAll.consumedLabel, '全部历史');
  assert.equal(cxAll.consumedText, '28.63 亿 Tok');
  // In all-time window, Codex > Antigravity so Codex ranks first inside thinking group
  assert.equal(sAll.categoryGroups.find(g => g.id === 'thinking').items[0].id, 'res-chatgpt-codex');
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
  assert.equal(data.subscriptionsMonthlyUsd, 249.99);
  assert.equal(data.tokens.antigravity30d, 2000);
  assert.equal(data.unitCosts.animeSilentOrEn.monthlyVideos, 30);
});

test('built online worker bundles upgraded 接口消耗看板 (unified 亿, 全部历史, missing null guard, unchanged $20 / $249.99)', async () => {
  const workerSource = await readFile(new URL('../build/online-worker.mjs', import.meta.url), 'utf8');
  const mod = await import(`data:text/javascript;base64,${Buffer.from(workerSource).toString('base64')}`);
  const worker = mod.default;

  const res = await worker.fetch(new Request('https://work.suishouji.wang/api/consumption/summary?monthlyVideos=45'), {});
  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.rangeDays, 3);
  assert.equal(payload.subscriptionsMonthlyUsd, 249.99);
  assert.equal(payload.subscriptionsMonthlyCny, 1824.93);
  assert.equal(payload.unitCosts.animeSilentOrEn.flowCredits, 45);
  assert.equal(payload.unitCosts.animeSilentOrEn.monthlyVideos, 45);
  assert.ok(Array.isArray(payload.resources) && payload.resources.length === 8);
  assert.ok(Array.isArray(payload.categoryGroups) && payload.categoryGroups.length === 4);
  assert.ok(Array.isArray(payload.dailySeries) && payload.dailySeries.length >= 90);
  assert.equal(payload.flow.spent, 5280);
  assert.equal(payload.flow.remaining, 18434);
  const cxCard = payload.resources.find(r => r.id === 'res-chatgpt-codex');
  assert.ok(cxCard.consumedText.includes('亿 Tok'));
  assert.equal(cxCard.balanceText, '$20/月');

  // Verify rangeDays=all API path
  const resAll = await worker.fetch(new Request('https://work.suishouji.wang/api/consumption/summary?rangeDays=all'), {});
  assert.equal(resAll.status, 200);
  const payloadAll = await resAll.json();
  assert.equal(payloadAll.rangeDays, 'all');
  assert.equal(payloadAll.subscriptionsMonthlyUsd, 249.99);
  assert.ok(payloadAll.tokens.totalAllTokens === payloadAll.tokens.antigravityAll + payloadAll.tokens.codexAll);
  assert.ok(payloadAll.coverage && payloadAll.coverage.antigravity && payloadAll.coverage.codex);

  const jsRes = await worker.fetch(new Request('https://work.suishouji.wang/ip/app-bundle.js'), {});
  assert.equal(jsRes.status, 200);
  const jsText = await jsRes.text();
  assert.ok(jsText.includes('ConsumptionDashboard'));
  assert.ok(jsText.includes('接口消耗看板'));
  assert.ok(jsText.includes('全部历史'));
  assert.ok(jsText.includes('数据缺失 · 未补零'));
  assert.ok(jsText.includes('已使用（灰）'));
  assert.ok(jsText.includes('剩余（绿）'));
  assert.ok(jsText.includes('$199.99/月'));
  assert.ok(jsText.includes('已核实真实 ¥0.00'));
  assert.equal(jsText.includes('preserveAspectRatio="none"'), false);
  assert.equal(jsText.includes('待核 Flow'), false);
});
