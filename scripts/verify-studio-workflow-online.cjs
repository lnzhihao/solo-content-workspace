#!/usr/bin/env node
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.USAGE_PLAYWRIGHT_MODULE || path.join(os.homedir(), '.codex/skills/guizang-social-card/node_modules/playwright'));
const { readAssetRange } = require('../src/domain/usage-dashboard-four-groups-patch.mjs');
const origin = 'https://suishouji.wang';
const project = 'story_mxyibe7k_j20g';
const candidate = process.env.WORKFLOW_CANDIDATE_MODULE;
const prefix = candidate ? 'candidate' : 'online';
const directory = path.resolve(process.env.WORKFLOW_EVIDENCE_DIR || 'build/workflow-validation');
const widths = [[1920, 1080], [1280, 800], [390, 844]];
const viewportSafe = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

async function readCandidate() {
  if (!candidate) return null;
  const worker = (await import(pathToFileURL(path.resolve(candidate)))).default;
  const lite = JSON.parse(await fs.readFile(process.env.WORKFLOW_REAL_LITE, 'utf8'));
  const detail = JSON.parse(await fs.readFile(process.env.WORKFLOW_REAL_DETAIL, 'utf8'));
  const source = await fs.readFile(candidate, 'utf8');
  const state = { ...lite, projects: lite.projects.map(item => item.id === detail.project.id ? detail.project : item) };
  return {
    worker,
    env: { STATE_KV: { get: async key => key === 'studio_v2_state_v1' ? state : null } },
    documents: Object.fromEntries([
      ['/', '/index.html'], ['/studio', '/studio-unified.html'], ['/studio-unified.html', '/studio-unified.html'],
      ['/console.html', '/console.html'], ['/admin.html', '/admin.html'],
    ].map(([url, asset]) => [url, readAssetRange(source, asset).html])),
  };
}

async function verify() {
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const source = await readCandidate();
  const report = { mode: prefix, dimensions: [], live: {} };
  const browser = await chromium.launch({
    executablePath: path.join(os.homedir(), '.local/bin/chrome-headless-shell'),
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const screenshot = (page, name) => page.screenshot({ path: path.join(directory, prefix + '-' + name + '.png') });
  try {
    for (const [width,height] of widths) {
      const context = await browser.newContext({ viewport:{ width,height }, deviceScaleFactor:1 });
      if (source) await context.route(origin + '/**', async route => {
        const url = new URL(route.request().url());
        if (route.request().isNavigationRequest() && source.documents[url.pathname]) {
          return route.fulfill({ contentType:'text/html; charset=utf-8', body:source.documents[url.pathname] });
        }
        if (url.pathname.startsWith('/api/studio-v2/workflow-')) {
          const response = await source.worker.fetch(new Request(url), source.env, {});
          return route.fulfill({ status:response.status, contentType:'application/json', body:await response.text() });
        }
        await route.continue();
      });
      const page = await context.newPage();
      const errors = [];
      const fullCalls = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', req => {
        const url = new URL(req.url());
        if (url.pathname === '/api/studio-v2/state' && !url.search) fullCalls.push(url.pathname);
      });
      const awaitedSummary = page.waitForResponse(res => /workflow-summary\?limit=20$/.test(res.url()) && res.ok());
      const response = await page.goto(origin + '/studio?tab=workflow', { waitUntil:'domcontentloaded' });
      assert.equal(response.status(), 200);
      assert.ok((await response.text()).includes('STUDIO_WORKFLOW_V215'));
      const summary = await awaitedSummary;
      const summaryBytes = (await summary.body()).length;
      assert.ok(summaryBytes < 60000);
      await page.locator('.wf-project-row').first().waitFor();
      await page.locator('.wf-molds details').last().waitFor();
      assert.equal(await page.locator('.wf-node').count(), 9);
      const colors = await page.locator('.wf-node .wf-pill.is-red').count();
      assert.equal(colors, 3);
      assert.equal(await page.locator('#view-workflow').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(250, 248, 245)');
      assert.equal(await viewportSafe(page), true);
      await screenshot(page, width + '-workflow');
      await page.locator('.wf-node[data-value="2"]').click();
      const drawer = page.locator('#wf-drawer');
      await drawer.waitFor();
      assert.equal(await drawer.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
      assert.ok((await drawer.innerText()).includes('白盒爆款拆解确认'));
      await screenshot(page, width + '-step2');
      await page.keyboard.press('Escape');
      await drawer.waitFor({state:'hidden'});
      assert.equal(await viewportSafe(page), true);
      await page.locator('#wf-projects [data-wf=project][data-value="' + project + '"]').first().click();
      await page.locator('#wf-current').getByText('0 Flow 重剪回读').waitFor();
      assert.match(await page.locator('#wf-current').innerText(), /未完成 v1→v2 找不同定向修正/);
      if (width === 1920) {
        await page.locator('#wf-projects-title').scrollIntoViewIfNeeded();
        await screenshot(page, width + '-projects');
        await page.locator('#wf-routing-title').scrollIntoViewIfNeeded();
        await screenshot(page, width + '-routing');
      }
      if (width === 390) await page.locator('[data-wf=panel][data-value=form]').click();
      await page.locator('[data-wf=example][data-value=avatar]').click();
      assert.match(await page.locator('#wf-result').innerText(), /video-mold-ai-avatar-ip/);
      if (width === 390) await screenshot(page, width + '-calculator');
      assert.equal(await viewportSafe(page), true);
      if (width === 1920) {
        await page.goto(origin + '/studio?tab=workflow&project=' + project + '&step=7.5', {waitUntil:'domcontentloaded'});
        await page.locator('#wf-drawer').getByRole('button', { name:'呈交老板终审', exact:true }).waitFor();
        assert.equal(await page.locator('#wf-drawer').getByRole('button', { name:'呈交老板终审', exact:true }).isDisabled(), true);
        await page.locator('#wf-current').getByText('0 Flow 重剪回读').waitFor();
        await screenshot(page, width + '-recut');
        await page.keyboard.press('Escape');
        await page.goBack({waitUntil:'domcontentloaded'});
        await page.locator('#wf-drawer').waitFor();
      }
      assert.deepEqual(fullCalls, []);
      assert.deepEqual(errors, []);
      report.dimensions.push({ width, height, summaryBytes, overflow:0, fullStateCalls:fullCalls.length, errors });
      if (width === 1920) {
        await page.route('**/api/studio-v2/workflow-summary?limit=20', route => route.fulfill({ status:500, body:'{}' }));
        await page.goto(origin + '/studio?tab=workflow', { waitUntil:'domcontentloaded' });
        await page.locator('#wf-error').getByText('HTTP 500').waitFor();
        assert.equal(await page.locator('.wf-project-row').count(), 0);
        await page.unroute('**/api/studio-v2/workflow-summary?limit=20');
        await page.locator('#wf-error').getByRole('button', { name:'重试' }).click();
        await page.locator('.wf-project-row').first().waitFor();
      }
      await context.close();
    }

    const context = await browser.newContext({ viewport:{ width:1280,height:800 } });
    const page = await context.newPage();
    if (source) await context.route(origin + '/**', async navigation => {
      const req = navigation.request();
      const p = new URL(req.url()).pathname;
      if (req.isNavigationRequest() && source.documents[p]) return navigation.fulfill({ contentType:'text/html', body:source.documents[p] });
      await navigation.continue();
    });
    await page.goto(origin, { waitUntil:'domcontentloaded' });
    assert.equal(await page.locator('.nav-pills [data-tab]').first().getAttribute('data-tab'), 'consumption');
    await page.locator('#view-consumption .cs-group-section').last().waitFor();
    assert.deepEqual(await page.locator('.cs-group-section').evaluateAll(sections => sections.map(el => el.querySelectorAll('.cs-res-card').length)), [4,3,2,3]);
    assert.equal((await page.goto(origin + '/studio', { waitUntil:'domcontentloaded' })).status(), 200);
    await page.locator('#view-consumption .cs-group-section').last().waitFor();
    await page.locator('.nav-pills [data-tab=workflow]').click();
    await page.locator('#view-workflow').waitFor();
    assert.match(page.url(), /\/studio\?tab=workflow$/);
    await page.goBack({waitUntil:'domcontentloaded'});
    await page.locator('#view-consumption').waitFor();
    const liteResponse = page.waitForResponse(response => response.url().includes('/api/studio-v2/state?lite=1') && response.ok());
    const validRange = page.waitForResponse(response => response.url().includes('/api/media/') && response.status() === 206, {timeout:45000});
    const reviewPage = await page.goto(origin + '/studio?tab=review&project=' + project, { waitUntil:'domcontentloaded' });
    assert.equal(reviewPage.status(), 200);
    await liteResponse;
    const range = await validRange;
    await page.waitForFunction(() => document.querySelector('#vid-final')?.videoWidth === 720, { timeout:45000 });
    const player = await page.locator('#vid-final').evaluate(el => ({ width: el.videoWidth, height: el.videoHeight }));
    assert.equal(player.width, 720);
    const liteProbe = await context.request.get(origin + '/api/studio-v2/state?lite=1');
    assert.equal(liteProbe.status(), 200);
    report.live = { home:'consumption', groups:[4,3,2,3], oldReviewStatus:200, range:range.status(), player, liteBytes:(await liteProbe.body()).length };
    await context.close();
    await fs.writeFile(path.join(directory, prefix + '-report.json'), JSON.stringify(report, null, 2) + '\n', { mode:0o600 });
    console.log(JSON.stringify(report));
  } finally { await browser.close(); }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
