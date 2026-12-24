import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const CANDIDATE_PATH = process.env.V224_CANDIDATE_MODULE || new URL('../build/v224-growth/worker.js', import.meta.url).pathname;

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

test('v224 preserves all v223 views, no-login access, and injects Global Growth Workbench', async () => {
  const worker = await loadWorker();
  const env = { STATE_KV: makeKv(), WHITEBOX_PRIVATE_MEDIA: makeKv() };

  for (const path of ['/', '/studio', '/studio?tab=growth', '/admin']) {
    const res = await worker.fetch(new Request('https://suishouji.wang' + path), env, { waitUntil() {} });
    assert.equal(res.status, 200, `${path} should return 200 without login`);
    const html = await res.text();
    // Preserved v223 views
    assert.ok(html.includes('id="view-consumption"'), `${path} keeps consumption view`);
    assert.ok(html.includes('id="view-review"'), `${path} keeps review view`);
    assert.ok(html.includes('id="view-workflow"'), `${path} keeps workflow view`);
    assert.ok(html.includes('id="view-benchmarks"'), `${path} keeps benchmarks view`);
    assert.ok(html.includes('id="view-evolution"'), `${path} keeps evolution view`);
    assert.ok(html.includes('id="lingqiao-v5-skin-v223"'), `${path} keeps Lingqiao v5 light skin`);
    // New v224 growth workbench
    assert.ok(html.includes('id="growth-workbench-v224-css"'), `${path} includes v224 CSS`);
    assert.ok(html.includes('id="growth-workbench-v224-js"'), `${path} includes v224 JS`);
    assert.ok(html.includes('utm_source'), `${path} includes UTM first-reply logic`);
  }
});

test('v224 growth API: health, posts list/save, and Threads dry-run publish + 500 char guard', async () => {
  const worker = await loadWorker();
  const env = { STATE_KV: makeKv() };

  const hRes = await worker.fetch(new Request('https://suishouji.wang/api/growth/health'), env, { waitUntil() {} });
  assert.equal(hRes.status, 200);
  const h = await hRes.json();
  assert.equal(h.ok, true);
  assert.equal(h.version, 'v224');
  assert.equal(h.threadsCharLimit, 500);
  assert.equal(h.mode, 'dry_run');

  const pRes = await worker.fetch(new Request('https://suishouji.wang/api/growth/posts'), env, { waitUntil() {} });
  assert.equal(pRes.status, 200);
  const p = await pRes.json();
  assert.equal(p.ok, true);
  assert.ok(p.items.length >= 7, 'should seed multi-platform posts');

  const overRes = await worker.fetch(new Request('https://suishouji.wang/api/growth/threads/publish', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ floors: [{ text: 'a'.repeat(501) }] }),
  }), env, { waitUntil() {} });
  assert.equal(overRes.status, 400);
  const over = await overRes.json();
  assert.equal(over.error, 'char_limit_exceeded');

  const dryRes = await worker.fetch(new Request('https://suishouji.wang/api/growth/threads/publish', {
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
  assert.equal(dry.steps.length, 3);
});
