#!/usr/bin/env node
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require(path.join(os.homedir(), '.codex/skills/guizang-social-card/node_modules/playwright'));

const ORIGIN = process.argv[2] || 'https://suishouji.wang';
const VERSION_ID = process.argv[3] || '';
const OUT_DIR = process.argv[4] || path.resolve('build/v223-private/shots');

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const extraHTTPHeaders = VERSION_ID
    ? { 'Cloudflare-Workers-Version-Overrides': `solo-content-workspace="${VERSION_ID}"` }
    : {};

  const report = {
    origin: ORIGIN,
    versionId: VERSION_ID || 'live-default',
    checkedAt: new Date().toISOString(),
    consoleErrors: [],
    pageErrors: [],
    desktop: {},
    mobile: {},
  };

  try {
    // ================= DESKTOP 1440x900 @2x =================
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      extraHTTPHeaders,
    });
    const page = await ctx.newPage();
    page.on('console', msg => { if (msg.type() === 'error') report.consoleErrors.push(msg.text()); });
    page.on('pageerror', err => report.pageErrors.push(String(err)));

    await page.goto(ORIGIN + '/', { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForSelector('#view-consumption .cs-res-card', { timeout: 20000 });
    await page.waitForTimeout(800);

    // 1. Consumption Dashboard
    report.desktop.consumption = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('#view-consumption .cs-res-card'));
      const names = cards.map(c => c.querySelector('.cs-res-name, h4, strong')?.textContent?.trim() || c.textContent.trim().slice(0, 20));
      const catPills = Array.from(document.querySelectorAll('#view-consumption .cs-cat-pill')).map(el => el.textContent.trim());
      const rangeBtns = Array.from(document.querySelectorAll('#view-consumption .cs-range-btn')).map(el => el.textContent.trim());
      const greenBars = document.querySelectorAll('#view-consumption .cs-dual-bar').length;
      const bodyBg = getComputedStyle(document.body).backgroundColor;
      const sidebarBg = getComputedStyle(document.querySelector('.studio-sidebar')).backgroundColor;
      const hasObsMark = Boolean(document.querySelector('.brand-mark #ssj-obs'));
      return { cardCount: cards.length, names, catPills, rangeBtns, greenBars, bodyBg, sidebarBg, hasObsMark, overflowX: document.documentElement.scrollWidth > window.innerWidth + 2 };
    });
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-01-consumption.png'), fullPage: false });

    // 2. Review Wall (72 projects + real covers)
    await page.click('.nav-pill[data-tab="review"]');
    await page.waitForSelector('#project-list .xhs-card', { timeout: 20000 });
    await page.waitForTimeout(2200);

    report.desktop.reviewWall = await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll('#project-list .xhs-card img'));
      await Promise.all(imgs.slice(0, 18).map(img => img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; setTimeout(r, 4000); })));
      const loaded = imgs.filter(img => img.complete && img.naturalWidth > 0).length;
      const cards = Array.from(document.querySelectorAll('#project-list .xhs-card'));
      const firstTitles = cards.slice(0, 8).map(c => c.querySelector('.xhs-title, .card-title')?.textContent?.trim() || c.textContent.trim().slice(0, 28));
      const totalBadge = document.querySelector('#studio-total-count, #review-count-badge, .review-count')?.textContent?.trim() || '';
      return { renderedCards: cards.length, imgTotal: imgs.length, imgLoaded: loaded, firstTitles, totalBadge };
    });
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-02-review-wall.png'), fullPage: false });

    // 3. Click first whitebox new film card & verify video playback + whitebox 5-stem drawer
    const newCard = page.locator('#project-list .xhs-card').filter({ hasText: /3秒筛出海达人|一人成军|全球达人/ }).first();
    await newCard.click();
    await page.waitForSelector('#review-lightbox-modal:not([hidden]) video', { timeout: 15000 });
    await page.waitForFunction(() => {
      const v = document.querySelector('#review-lightbox-modal video');
      return v && v.readyState >= 2 && v.videoWidth > 0;
    }, { timeout: 25000 });
    await page.waitForTimeout(1500);

    report.desktop.playerNewClip = await page.evaluate(async () => {
      const v = document.querySelector('#review-lightbox-modal video');
      let playAttempt = 'ok';
      try { v.muted = true; await v.play(); } catch (e) { playAttempt = e.message; }
      const wbStems = document.querySelectorAll('#review-lightbox-modal .wb223-lb-box audio').length;
      return {
        src: v?.currentSrc || v?.getAttribute('src') || '',
        readyState: v?.readyState,
        videoWidth: v?.videoWidth,
        videoHeight: v?.videoHeight,
        duration: v?.duration,
        paused: v?.paused,
        playAttempt,
        hasWhiteboxDrawer: Boolean(document.querySelector('#review-lightbox-modal .wb223-lb-box')),
        wbStems,
      };
    });
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-03-review-player-new.png'), fullPage: false });
    await page.click('#lb-close-btn');
    await page.waitForTimeout(400);

    // 4. Click a legacy film card & verify playback
    const legacyCard = page.locator('#project-list .xhs-card').filter({ hasText: /海外找达人|盲发|辣子鸡|假感/ }).first();
    if (await legacyCard.count()) {
      await legacyCard.click();
      await page.waitForSelector('#review-lightbox-modal:not([hidden]) video', { timeout: 15000 });
      await page.waitForFunction(() => {
        const v = document.querySelector('#review-lightbox-modal video');
        return v && v.readyState >= 2 && v.videoWidth > 0;
      }, { timeout: 25000 }).catch(() => {});
      await page.waitForTimeout(1000);
      report.desktop.playerLegacyClip = await page.evaluate(() => {
        const v = document.querySelector('#review-lightbox-modal video');
        return {
          src: v?.currentSrc || v?.getAttribute('src') || '',
          readyState: v?.readyState,
          videoWidth: v?.videoWidth,
          videoHeight: v?.videoHeight,
          duration: v?.duration,
        };
      });
      await page.screenshot({ path: path.join(OUT_DIR, 'desktop-04-review-player-legacy.png'), fullPage: false });
      await page.click('#lb-close-btn');
      await page.waitForTimeout(400);
    }

    // 5. Benchmarks Grid + Analysis Drawer
    await page.click('.nav-pill[data-tab="benchmarks"]');
    await page.waitForSelector('#bench-grid .bench-card', { timeout: 25000 });
    await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll('#bench-grid .bench-card img')).slice(0, 12);
      await Promise.all(imgs.map(img => img.complete && img.naturalWidth > 0 ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; setTimeout(r, 7000); })));
    });
    await page.waitForTimeout(800);
    report.desktop.benchmarks = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('#bench-grid .bench-card img'));
      const realLoaded = imgs.filter(img => img.complete && img.naturalWidth > 20 && !String(img.src).startsWith('data:image/svg')).length;
      const quoteFallbacks = document.querySelectorAll('#bench-grid .bench-cover-quote').length;
      const totalText = document.querySelector('#bench-total-badge')?.textContent?.trim() || '';
      const hasInsights = Boolean(document.querySelector('#bench223-insights-strip')?.textContent?.includes('全池分析'));
      return { cardCount: document.querySelectorAll('#bench-grid .bench-card').length, realLoaded, quoteFallbacks, totalText, hasInsights };
    });
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-05a-benchmarks-grid.png'), fullPage: false });

    // Open analysis drawer on first benchmark card
    await page.locator('#bench-grid .bench-card .bench223-analyze-btn').first().click();
    await page.waitForSelector('#bench223-modal-backdrop', { timeout: 8000 });
    await page.waitForTimeout(300);
    report.desktop.benchmarkDrawer = await page.evaluate(() => ({
      visible: Boolean(document.querySelector('#bench223-modal-backdrop')),
      textLen: (document.querySelector('#bench223-modal-backdrop')?.textContent || '').trim().length,
      hasRatio: (document.querySelector('#bench223-modal-backdrop')?.textContent || '').includes('藏赞比'),
      likesText: document.querySelector('#bench223-modal-backdrop .bench223-stat-cell strong')?.textContent?.trim() || '',
    }));
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-05b-benchmarks-drawer.png'), fullPage: false });
    await page.click('#bench223-close-btn');
    await page.waitForTimeout(300);

    // 6. AI Evolution Library
    await page.click('.nav-pill[data-tab="evolution"]');
    await page.waitForSelector('#view-evolution:not([hidden])', { timeout: 10000 });
    await page.waitForTimeout(1000);
    report.desktop.evolution = await page.evaluate(() => ({
      ruleCountBadge: document.querySelector('#evo-rule-count')?.textContent?.trim() || '',
      diffSummary: document.querySelector('#evo-diff-summary')?.textContent?.trim() || '',
      ruleItems: document.querySelectorAll('#view-evolution .rule-card, #view-evolution .rule-item, #evo-rule-list > *').length,
      kpiCards: document.querySelectorAll('#evo-kpi-grid > *').length,
    }));
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-06-evolution.png'), fullPage: false });

    // 7. Workflow Board + 5-Step Whitebox & 5-Stem WAV Inspector
    await page.click('.nav-pill[data-tab="workflow"]');
    await page.waitForSelector('#wb223-workflow-host .wb223-stem-item audio', { timeout: 15000 });
    await page.waitForTimeout(1000);
    report.desktop.workflow = await page.evaluate(() => ({
      wbProjects: document.querySelectorAll('#wb223-workflow-host .wb223-proj-btn').length,
      wbStems: document.querySelectorAll('#wb223-workflow-host .wb223-stem-item audio').length,
      wbSteps: document.querySelectorAll('#wb223-workflow-host .wb223-step-box').length,
      hasLegacy9Steps: document.querySelectorAll('#wf-map .wf-node, #wf-map > *').length > 0,
    }));
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-07-workflow-whitebox.png'), fullPage: false });
    await ctx.close();

    // ================= MOBILE 390x844 @2x =================
    const mCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      extraHTTPHeaders,
    });
    const mPage = await mCtx.newPage();
    await mPage.goto(ORIGIN + '/', { waitUntil: 'networkidle', timeout: 30000 });
    await mPage.waitForSelector('#view-consumption .cs-res-card', { timeout: 20000 });
    await mPage.waitForTimeout(700);
    report.mobile.consumption = await mPage.evaluate(() => ({
      cardCount: document.querySelectorAll('#view-consumption .cs-res-card').length,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-01-consumption.png'), fullPage: false });

    await mPage.goto(ORIGIN + '/studio?tab=review', { waitUntil: 'networkidle', timeout: 30000 });
    await mPage.waitForSelector('#project-list .xhs-card', { timeout: 20000 });
    await mPage.waitForTimeout(1800);
    report.mobile.review = await mPage.evaluate(() => ({
      cards: document.querySelectorAll('#project-list .xhs-card').length,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-02-review.png'), fullPage: false });

    await mPage.goto(ORIGIN + '/studio?tab=benchmarks', { waitUntil: 'networkidle', timeout: 30000 });
    await mPage.waitForSelector('#bench-grid .bench-card', { timeout: 25000 });
    await mPage.waitForTimeout(2000);
    report.mobile.benchmarks = await mPage.evaluate(() => ({
      cards: document.querySelectorAll('#bench-grid .bench-card').length,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-03-benchmarks.png'), fullPage: false });

    await mPage.goto(ORIGIN + '/studio?tab=workflow', { waitUntil: 'networkidle', timeout: 30000 });
    await mPage.waitForSelector('#wb223-workflow-host .wb223-stem-item audio', { timeout: 20000 });
    await mPage.waitForTimeout(800);
    report.mobile.workflow = await mPage.evaluate(() => ({
      wbStems: document.querySelectorAll('#wb223-workflow-host .wb223-stem-item audio').length,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-04-workflow.png'), fullPage: false });
    await mCtx.close();
  } finally {
    await browser.close();
  }

  await fs.writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch(err => { console.error(err); process.exit(1); });
