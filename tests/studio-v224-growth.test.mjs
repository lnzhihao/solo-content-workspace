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

test('v228 preserves all v223 views, removes emerald green theme, restores Lingqiao v5 light skin & 4 primary tabs', async () => {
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

    // Green v226/v227 theme completely removed from growth workbench CSS
    const cssMatch = html.match(/<style id="growth-workbench-v224-css"[^>]*>([\s\S]*?)<\/style>/);
    assert.ok(cssMatch, `${path} includes v228 CSS`);
    assert.ok(!cssMatch[1].includes('#F3FAF6'), 'must remove legacy v226/v227 green page bg #F3FAF6');
    assert.ok(!cssMatch[1].includes('#059669'), 'must remove legacy v226/v227 emerald primary #059669');
    assert.ok(cssMatch[1].includes('#0A0A0A'), 'must use Lingqiao v5 obsidian #0A0A0A primary active state');
    assert.ok(cssMatch[1].includes('#F9FAFB'), 'must use Lingqiao v5 #F9FAFB sidebar surface');

    // New v228 4-primary-tab + methodology data injected
    assert.ok(html.includes('id="growth-methodology-v228-data"'), `${path} includes methodology data script`);
    assert.ok(html.includes('id="growth-workbench-v224-js"'), `${path} includes growth JS`);
    assert.ok(html.includes('海外增长') && html.includes('国内增长') && html.includes('素材产出') && html.includes('素材制作'), `${path} includes 4 primary tabs`);
  }
});

test('v228 growth API: health, 3-level methodology tree, summary, posts, Threads 500-char guard & Lingqiao item-288 preserved', async () => {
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
  assert.equal(h.mode, 'dry_run');

  const mRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/studio-v2/growth/methodology'), env, { waitUntil() {} });
  assert.equal(mRes.status, 200);
  const m = await mRes.json();
  assert.equal(m.ok, true);
  assert.equal(m.data.overseas.l2Tabs.length, 4);
  assert.deepEqual(m.data.overseas.l2Tabs.map((t) => t.label), ['GEO', 'SEO', '官号运营', '外链与工具页增长']);
  assert.equal(m.data.domestic.l2Tabs.length, 3);
  assert.deepEqual(m.data.domestic.l2Tabs.map((t) => t.label), ['社媒 UGC', '官号运营', '广告投放']);
  for (const tab of [...m.data.overseas.l2Tabs, ...m.data.domestic.l2Tabs]) {
    assert.ok(Array.isArray(tab.l3Tabs) && tab.l3Tabs.length >= 3, `${tab.label} should have embedded L3 tabs`);
  }

  const sRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/growth/summary?product_code=lingqiao'), env, { waitUntil() {} });
  assert.equal(sRes.status, 200);
  const s = await sRes.json();
  assert.equal(s.ok, true);
  assert.equal(s.version, 'v228');
  assert.equal(s.productCode, 'lingqiao');
  assert.equal(s.geoSeo.totalReady, 100);
  assert.equal(s.geoSeo.categories.core, 38);
  assert.equal(s.geoSeo.categories.platforms, 42);
  assert.equal(s.geoSeo.categories.blog, 20);
  assert.equal(s.geoSeo.tracking.indexedPages, 0);
  assert.equal(s.referral.invited, 0);

  const pRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/growth/posts'), env, { waitUntil() {} });
  assert.equal(pRes.status, 200);
  const p = await pRes.json();
  assert.equal(p.ok, true);
  assert.ok(p.items.length >= 7);

  const overRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/growth/threads/publish', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ floors: [{ text: 'a'.repeat(501) }] }),
  }), env, { waitUntil() {} });
  assert.equal(overRes.status, 400);
  const over = await overRes.json();
  assert.equal(over.error, 'char_limit_exceeded');

  const dryRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/growth/threads/publish', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      floors: [{ text: 'Floor 1 hook' }, { text: 'Floor 2 detail' }],
      firstReply: 'Full guide:',
      targetUrl: 'https://hicreator.ai',
      campaign: 'threads_test',
    }),
  }), env, { waitUntil() {} });
  assert.equal(dryRes.status, 200);
  const dry = await dryRes.json();
  assert.equal(dry.ok, true);
  assert.equal(dry.dryRun, true);
  assert.match(dry.utmUrl, /utm_source=threads/);

  // Item 288 Lingqiao integration endpoint remains live
  const lqRes = await worker.fetch(new Request('https://suishouji-staging.duibiao-ads.workers.dev/api/integrations/lingqiao/status'), env, { waitUntil() {} });
  assert.equal(lqRes.status, 200);
  const lq = await lqRes.json();
  assert.equal(lq.ok, true);
});
