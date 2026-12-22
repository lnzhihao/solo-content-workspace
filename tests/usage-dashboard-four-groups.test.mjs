import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import {
  STUDIO_USAGE_ASSETS,
  USAGE_DASHBOARD_MARKER,
  patchStudioUsageHtml,
  patchStudioUsageWorker
} from '../src/domain/usage-dashboard-four-groups-patch.mjs';
import { WARM_MINIMAL_CONSUMPTION_SCRIPT } from '../src/domain/warm-minimal-shell-patch.mjs';

const fixture = `<!doctype html>
<style>/* FEAT77_UI_PERF_UI_V212 */</style><style>body { margin: 0 }</style>
<nav>
  <button class="nav-pill active" data-tab="review" aria-selected="true">制片与验收</button>
  <button class="nav-pill nav-pill-consumption" data-tab="consumption" aria-selected="false">接口消耗看板</button>
</nav>
<span id="studio-module-title-text">制片与验收</span><span id="mobile-module-title">制片与验收</span>
<section id="view-review" data-view="review"></section>
<section id="view-consumption" data-view="consumption" hidden></section>
<script>
const state = { tab: 'review', };
const rawTab = readParam('tab').toLowerCase();
const tab = ['review', 'benchmarks', 'evolution', 'phone', 'consumption'].includes(rawTab) ? rawTab : '';
if (initialDeepLink.tab && !initialDeepLink.project) { switchTab(initialDeepLink.tab); }
const originalEndpoint = '/api/studio-v2/state?lite=1';
</script>
<script>
(() => {
  const esc = s => String(s ?? '');
  window.__renderConsumptionDashboard = () => {};
})();
</script>`;

test('patch preserves the v213 endpoint and review project priority while making usage the first and default tab', () => {
  const page = patchStudioUsageHtml(fixture);
  assert.ok(page.indexOf('data-tab="consumption"') < page.indexOf('data-tab="review"'));
  assert.match(page, /nav-pill-consumption active" data-tab="consumption" aria-selected="true"/);
  assert.match(page, /id="view-review" data-view="review" hidden>/);
  assert.match(page, /id="view-consumption" data-view="consumption">/);
  assert.match(page, /id="mobile-module-title">接口消耗看板/);
  assert.ok(page.includes("initialDeepLink.project ? 'review'"));
  assert.ok(page.includes("rawTab === 'workflow' ? 'evolution'"));
  assert.ok(page.includes("rawTab === 'usage' ? 'consumption'"));
  assert.ok(page.includes('/api/studio-v2/state?lite=1'));
  assert.equal(patchStudioUsageHtml(page), page);
  assert.throws(() => patchStudioUsageHtml(fixture.replace('FEAT77_UI_PERF_UI_V212', 'OLDER')), /v213/);
});

test('production module patch changes exactly the four Studio HTML bodies', () => {
  const before = Object.fromEntries(STUDIO_USAGE_ASSETS.map(url => [url, { body: fixture, type: 'text/html; charset=utf-8' }]));
  before['/portal.html'] = { body: '<main>入口</main>', type: 'text/html; charset=utf-8' };
  const prefix = 'const assets = ';
  const suffix = ';\nexport default { fetch() { return new Response("206"); } };';
  const original = prefix + JSON.stringify(before) + suffix;
  const output = patchStudioUsageWorker(original);
  assert.ok(output.endsWith(suffix));
  const assets = JSON.parse(output.slice(prefix.length, -suffix.length));
  for (const url of STUDIO_USAGE_ASSETS) {
    assert.ok(assets[url].body.includes(USAGE_DASHBOARD_MARKER));
    assert.equal(assets[url].type, before[url].type);
  }
  assert.deepEqual(assets['/portal.html'], before['/portal.html']);
  assert.equal(patchStudioUsageWorker(output), output);
  delete before['/admin.html'];
  assert.throws(() => patchStudioUsageWorker(prefix + JSON.stringify(before) + suffix), /admin\.html/);
});

async function renderDashboard(summary) {
  const handlers = new Map();
  class Root {
    querySelector() { return null; }
    querySelectorAll(selector) {
      if (selector !== '[data-cat]') return [];
      return ['all', 'thinking', 'video', 'audio', 'data'].map(cat => ({
        dataset: { cat },
        addEventListener: (_, handle) => handlers.set(cat, handle)
      }));
    }
  }
  const root = new Root();
  const window = {};
  runInNewContext(WARM_MINIMAL_CONSUMPTION_SCRIPT.replace(/^<script>|<\/script>$/g, ''), {
    window,
    document: {
      addEventListener() {},
      getElementById: id => id === 'view-consumption' ? root : null,
      querySelector: () => null
    },
    fetch: async () => ({ ok: true, json: async () => summary })
  });
  window.__renderConsumptionDashboard();
  await new Promise(resolve => setImmediate(resolve));
  return { root, handlers };
}

test('renders four groups, preserves verified zero and marks unverified provider balances without quota bars', async () => {
  const summary = {
    ok: true,
    dailySeries: [{ date: '2026-12-22', agTokens: 0, codexTokens: null, flowCredits: 0, apiCashCny: 0 }],
    wallets: { deepseekCny: 0, everyinfraUsd: 12.34, aipiCny: 56.78 },
    flow: { spent: 0, initialBalance: 12, remaining: 12 }
  };
  const { root, handlers } = await renderDashboard(summary);
  const sections = [...root.innerHTML.matchAll(/data-group-id="([^"]+)"[\s\S]*?<\/section>/g)];
  assert.deepEqual(sections.map(section => [section[1], (section[0].match(/data-resource-id=/g) || []).length]),
    [['thinking', 4], ['video', 3], ['audio', 2], ['data', 3]]);
  assert.match(root.innerHTML, /余 ¥0\.00/);
  assert.match(root.innerHTML, /\$12\.34/);
  assert.match(root.innerHTML, /¥56\.78/);
  assert.match(root.innerHTML, /近 30 天耗 1,952 蝉豆/);
  for (const provider of ['tikhub', 'libtv', 'aigei']) {
    const card = root.innerHTML.match(new RegExp('data-resource-id="res-' + provider + '"[\\s\\S]*?</article>'))[0];
    assert.ok(card.includes('余额待核'));
    assert.ok(!card.includes('cs-dual-bar'));
  }
  handlers.get('video')();
  assert.deepEqual([...root.innerHTML.matchAll(/data-group-id="([^"]+)"/g)].map(match => match[1]), ['video']);
});
