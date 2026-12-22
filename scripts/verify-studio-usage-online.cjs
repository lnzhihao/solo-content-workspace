#!/usr/bin/env node
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const playwrightPath = process.env.USAGE_PLAYWRIGHT_MODULE
  || path.join(os.homedir(), '.codex/skills/guizang-social-card/node_modules/playwright');
const { chromium } = require(playwrightPath);
const origin = 'https://suishouji.wang';
const project = 'story_mxyibe7k_j20g';
const patchMarker = '/* === STUDIO_USAGE_FOUR_GROUPS === */';
const mediaId = '1OzFY7thetm3daz81PyhE12-q-fPGBdOc';
const prefix = process.env.USAGE_CANDIDATE_HTML ? 'candidate' : 'online';
const evidence = process.env.USAGE_EVIDENCE_DIR || path.join(process.cwd(), 'build/usage-validation');
const groups = { all: [4, 3, 2, 3], thinking: [4], video: [3], audio: [2], data: [3] };
const widths = [1920, 1280, 390];

(async () => {
  await fs.mkdir(evidence, { recursive: true });
  const fixture = process.env.USAGE_CANDIDATE_HTML ? await fs.readFile(process.env.USAGE_CANDIDATE_HTML) : null;
  const browser = await chromium.launch({ executablePath: path.join(os.homedir(), '.local/bin/chrome-headless-shell'), args: ['--autoplay-policy=no-user-gesture-required'] });
  const report = { mode: prefix, dimensions: [], routes: [] };
  try {
    for (const width of widths) {
      const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 1050 }, deviceScaleFactor: 1 });
      if (fixture) {
        await context.route(origin + '/**', async route => {
          const request = route.request();
          if (request.isNavigationRequest() && request.resourceType() === 'document') {
            await route.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture });
          } else await route.continue();
        });
      }
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', err => pageErrors.push(err.message));
      const summary = page.waitForResponse(res => res.url().includes('/api/consumption/summary') && res.ok(), { timeout: 20000 });
      const home = await page.goto(origin, { waitUntil: 'domcontentloaded' });
      assert.equal(home.status(), 200);
      assert.ok((await home.text()).includes(patchMarker));
      await summary;
      await page.locator('#view-consumption .cs-chart-svg').waitFor({ state: 'visible' });
      assert.equal(await page.locator('.nav-pills [data-tab]').first().getAttribute('data-tab'), 'consumption');
      assert.equal(await page.locator('.nav-pills [data-tab]').first().getAttribute('aria-selected'), 'true');
      assert.equal(await page.locator('#view-review').isVisible(), false);
      if (width === 390) {
        await page.locator('#mobile-nav-toggle').click();
        await page.locator('.nav-pills [data-tab="consumption"]').waitFor({ state: 'visible' });
        await page.screenshot({ path: path.join(evidence, prefix + '-390-nav.png') });
        await page.keyboard.press('Escape');
      }
      const grid = await page.locator('.cs-group-section').evaluateAll(sections => sections.map(section => {
        const grid = section.querySelector('.cs-res-grid');
        const style = getComputedStyle(grid);
        const svg = document.querySelector('.cs-chart-svg');
        return {
          group: section.dataset.groupId, cards: grid.children.length,
          columns: style.gridTemplateColumns.split(' ').length,
          gridWidth: grid.clientWidth, chartAspect: svg.getAttribute('preserveAspectRatio')
        };
      }));
      assert.deepEqual(grid.map(g => g.cards), groups.all);
      assert.deepEqual(grid.map(g => g.columns), width === 1920 ? [4, 3, 2, 3] : width === 1280 ? [2, 3, 2, 3] : [1, 1, 1, 1]);
      for (const g of grid) assert.equal(g.chartAspect, 'xMidYMid meet');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      for (const [name, expected] of Object.entries(groups)) {
        const filter = page.locator('[data-cat="' + name + '"]');
        await filter.click();
        assert.equal(await filter.getAttribute('aria-pressed'), 'true');
        const counts = await page.locator('.cs-group-section').evaluateAll(sections => sections.map(section => section.querySelectorAll('.cs-res-card').length));
        assert.deepEqual(counts, expected);
        if (width === 1920 && name !== 'all') await page.screenshot({ path: path.join(evidence, prefix + '-1920-filter-' + name + '.png') });
      }
      await page.locator('[data-cat="all"]').click();
      await page.locator('[data-metric="cash"]').click();
      const zero = page.locator('[data-zero-state="verified-zero"]');
      await zero.waitFor({ state: 'visible' });
      assert.equal(await page.locator('#cs-chart-slot svg').count(), 0);
      if (width === 1920) await page.locator('#cs-sec-trend').screenshot({ path: path.join(evidence, prefix + '-cash-zero.png') });
      for (const range of [7, 90, 3]) {
        await page.locator('[data-range="' + range + '"]').click();
        assert.equal(await page.locator('[data-range="' + range + '"]').evaluate(button => button.classList.contains('is-active')), true);
      }
      await page.locator('[data-metric="flow"]').click();
      await page.locator('#cs-chart-slot svg').waitFor({ state: 'visible' });
      await page.locator('[data-metric="tokens"]').click();
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: path.join(evidence, prefix + '-' + width + '.png'), fullPage: true });
      report.dimensions.push({ width, grid, pageErrors });
      assert.deepEqual(pageErrors, []);

      if (width === 1920) {
        for (const route of ['/studio', '/index.html', '/studio-unified.html', '/console.html', '/admin.html', '/studio?tab=usage', '/studio?usage']) {
          const res = await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
          assert.equal(res.status(), 200);
          assert.ok((await res.text()).includes(patchMarker));
          await page.locator('#view-consumption .cs-topbar').waitFor({ state: 'visible' });
          assert.equal(await page.locator('.nav-pills .active').getAttribute('data-tab'), 'consumption');
          report.routes.push({ route, tab: 'consumption' });
        }
        for (const route of ['/studio?tab=workflow', '/studio?workflow']) {
          await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
          await page.locator('#view-evolution').waitFor({ state: 'visible' });
          assert.equal(await page.locator('.nav-pills .active').getAttribute('data-tab'), 'evolution');
          report.routes.push({ route, tab: 'evolution' });
        }
        await page.screenshot({ path: path.join(evidence, prefix + '-workflow.png') });
        const playbackResponses = [];
        page.on('response', res => {
          if (res.url().includes(mediaId)) playbackResponses.push(res.status());
        });
        const lite = page.waitForResponse(response => response.url().includes('/api/studio-v2/state?lite=1') && response.ok());
        const reviewRoute = '/studio?tab=review&project=' + project;
        await page.goto(origin + reviewRoute, { waitUntil: 'domcontentloaded' });
        const liteResponse = await lite;
        const liteBody = await liteResponse.body();
        const state = JSON.parse(liteBody);
        assert.equal(state.lite, true);
        assert.ok(state.projects.some(item => item.id === project));
        report.lite = { bytes: liteBody.length, projects: state.projects.length };
        await page.locator('#review-lightbox-modal').waitFor({ state: 'visible', timeout: 20000 });
        const video = page.locator('#vid-final');
        await video.waitFor({ state: 'visible' });
        assert.ok((await video.getAttribute('src')).includes(mediaId));
        await video.evaluate(el => { el.muted = true; void el.play().catch(() => {}); });
        await page.waitForFunction(() => document.getElementById('vid-final')?.currentTime > 0.25, null, { timeout: 30000 });
        report.playback = await video.evaluate(el => ({ time: el.currentTime, width: el.videoWidth, height: el.videoHeight, duration: el.duration }));
        assert.equal(Math.min(report.playback.width, report.playback.height), 720);
        assert.ok(playbackResponses.includes(206));
        report.playback.responses = playbackResponses;
        report.routes.push({ route: reviewRoute, tab: 'review', project });
        await page.screenshot({ path: path.join(evidence, prefix + '-review-720p.png') });
        assert.deepEqual(pageErrors, []);
      }
      await context.close();
    }
  } finally {
    await browser.close();
    await fs.writeFile(path.join(evidence, prefix + '-verification.json'), JSON.stringify(report, null, 2) + '\n');
  }
  console.log(JSON.stringify(report, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
