import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const CANDIDATE_PATH = process.env.V224_CANDIDATE_MODULE || new URL('../build/v228-staging/worker.js', import.meta.url).pathname;

function makeKv(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    async get(key, opts) {
      if (!map.has(key)) return null;
      const val = map.get(key);
      if (opts === 'json' || opts?.type === 'json') return typeof val === 'string' ? JSON.parse(val) : val;
      return typeof val === 'string' ? val : JSON.stringify(val);
    },
    async put(key, value) { map.set(key, value); },
  };
}

async function loadWorker() {
  const mod = await import(pathToFileURL(CANDIDATE_PATH).href + '?t=' + Date.now());
  return mod.default;
}

test('v228 preserves all v223 views, removes legacy green primary theme, applies Lingqiao v5 desktop CSS & 4 primary tabs', async () => {
  const worker = await loadWorker();
  const env = { STATE_KV: makeKv(), WHITEBOX_PRIVATE_MEDIA: makeKv() };

  for (const path of ['/', '/studio', '/studio?tab=overseas', '/studio?tab=domestic', '/studio?tab=assets-output', '/studio?tab=assets-studio', '/admin']) {
    const res = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev' + path), env, { waitUntil() {} });
    assert.equal(res.status, 200, `${path} should return 200 without login`);
    const html = await res.text();
    // Preserved v223 views (zero deletion)
    assert.ok(html.includes('id="view-consumption"'), `${path} keeps consumption view`);
    assert.ok(html.includes('id="view-review"'), `${path} keeps review view`);
    assert.ok(html.includes('id="view-workflow"'), `${path} keeps workflow view`);
    assert.ok(html.includes('id="view-benchmarks"'), `${path} keeps benchmarks view`);
    assert.ok(html.includes('id="view-evolution"'), `${path} keeps evolution view`);
    assert.ok(html.includes('id="view-phone"'), `${path} keeps phone control view`);
    assert.ok(html.includes('id="lingqiao-v5-skin-v223"'), `${path} keeps Lingqiao v5 light skin`);

    // ZERO residual green hex codes anywhere in rendered HTML (P1-2 + P1)
    const greenMatches = html.match(/#(22c55e|15803d|16a34a|059669|ecfdf5|7ac493|5ed07a|1f9a45)/gi) || [];
    assert.equal(greenMatches.length, 0, `${path} must contain 0 residual green hex codes, found: ${greenMatches.join(',')}`);
    assert.ok(html.includes('<title>增长看板</title>'), `${path} sets <title>增长看板</title>`);
    assert.ok(html.includes("fill='%230A0A0A'"), `${path} uses obsidian geometric favicon`);

    // Legacy v226/v227 emerald page background & emerald primary removed; Lingqiao v5 desktop tokens present
    const cssMatch = html.match(/<style id="growth-workbench-v224-css"[^>]*>([\s\S]*?)<\/style>/);
    assert.ok(cssMatch, `${path} includes v228 CSS`);
    assert.ok(!cssMatch[1].includes('#F3FAF6'), 'must remove legacy v226/v227 green page bg #F3FAF6');
    assert.ok(!cssMatch[1].includes('#10B981'), 'must remove legacy v226/v227 emerald #10B981');
    assert.ok(cssMatch[1].includes('#0A0A0A'), 'must use Lingqiao v5 obsidian #0A0A0A primary active state');
    assert.ok(cssMatch[1].includes('#F9FAFB'), 'must use Lingqiao v5 #F9FAFB 228px sidebar surface');
    assert.ok(cssMatch[1].includes('#EFF6FF') && cssMatch[1].includes('#1D4ED8'), 'must use sapphire #EFF6FF/#1D4ED8 verified badges');
    assert.ok(cssMatch[1].includes('.gb-funnel-5') && cssMatch[1].includes('.gb-grid-7-5'), 'must include 5-col funnel and 7/5 split panels');

    // Full 80KB real methodology dataset & 4 primary tabs injected
    assert.ok(html.includes('id="growth-methodology-v228-data"'), `${path} includes 80KB dataset script`);
    assert.ok(html.includes('id="growth-workbench-v224-js"'), `${path} includes growth JS`);
    assert.ok(html.includes('海外增长') && html.includes('国内增长') && html.includes('素材产出') && html.includes('素材制作'), `${path} includes 4 primary tabs`);
  }
});

test('v228 growth API: health, 80KB real 34-L3 methodology dataset, summary, Threads guard & Lingqiao item-288 preserved', async () => {
  const worker = await loadWorker();
  const env = { STATE_KV: makeKv() };

  const hRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/studio-v2/growth/health'), env, { waitUntil() {} });
  assert.equal(hRes.status, 200);
  const h = await hRes.json();
  assert.equal(h.ok, true);
  assert.equal(h.version, 'v228');
  assert.match(h.versionLabel, /^v228 · [0-9a-f]{7}|^v228 · dev/);
  assert.equal(h.theme, 'lingqiao-v5-light');
  assert.deepEqual(h.primaryTabs, ['overseas', 'domestic', 'assets-output', 'assets-studio']);
  assert.equal(h.threadsCharLimit, 500);

  const mRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/studio-v2/growth/methodology'), env, { waitUntil() {} });
  assert.equal(mRes.status, 200);
  const m = await mRes.json();
  assert.equal(m.ok, true);
  assert.equal(m.data.l1_tabs.length, 4);
  assert.equal(m.data.seo_weekly_timeseries.length, 14);
  assert.equal(m.data.meta.audit_coverage.hanson_weekly_and_core_docs_count, 20);
  const overseas = m.data.l1_tabs.find((t) => t.id === 'overseas_growth');
  const domestic = m.data.l1_tabs.find((t) => t.id === 'domestic_growth');
  assert.equal(overseas.l2_categories.length, 4);
  assert.equal(overseas.l2_categories.reduce((n, c) => n + c.l3_tags.length, 0), 17);
  assert.equal(domestic.l2_categories.length, 3);
  assert.equal(domestic.l2_categories.reduce((n, c) => n + c.l3_tags.length, 0), 11);

  const sRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/growth/summary?product_code=lingqiao'), env, { waitUntil() {} });
  assert.equal(sRes.status, 200);
  const s = await sRes.json();
  assert.equal(s.ok, true);
  assert.equal(s.version, 'v228');
  assert.equal(s.methodologyStats.overseasL3, 17);
  assert.equal(s.methodologyStats.domesticL3, 11);
  assert.equal(s.methodologyStats.totalL3, 34);
  assert.equal(s.methodologyStats.hansonWeeklyDocs, 20);
  assert.equal(s.methodologyStats.timeseriesWeeks, 14);
  assert.equal(s.geoSeo.totalReady, 100);
  assert.equal(s.referral.invited, 0);

  const overRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/growth/threads/publish', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ floors: [{ text: 'a'.repeat(501) }] }),
  }), env, { waitUntil() {} });
  assert.equal(overRes.status, 400);
  const over = await overRes.json();
  assert.equal(over.error, 'char_limit_exceeded');

  // Item 288 Lingqiao integration endpoint remains live
  const lqRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/integrations/lingqiao/status'), env, { waitUntil() {} });
  assert.equal(lqRes.status, 200);
  const lq = await lqRes.json();
  assert.equal(lq.ok, true);

  // P1-1: GET /api/local-videos & GET /api/studio-v2/rules return ok:true JSON (no UNAUTHORIZED/NOT_FOUND)
  const lvRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/local-videos'), env, { waitUntil() {} });
  assert.equal(lvRes.status, 200);
  const lv = await lvRes.json();
  assert.equal(lv.ok, true);
  assert.ok(typeof lv.count === 'number' && Array.isArray(lv.videos));

  const rlRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/studio-v2/rules'), env, { waitUntil() {} });
  assert.equal(rlRes.status, 200);
  const rl = await rlRes.json();
  assert.equal(rl.ok, true);
  assert.ok(typeof rl.count === 'number' && Array.isArray(rl.rules));
});
