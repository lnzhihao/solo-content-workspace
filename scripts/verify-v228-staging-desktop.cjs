#!/usr/bin/env node
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require(path.join(os.homedir(), '.codex/skills/guizang-social-card/node_modules/playwright'));

const ORIGIN = process.argv[2] || 'https://suishouji-staging.duibiao-ads.workers.dev';
const OUT_DIR = process.argv[3] || path.resolve('build/v228-staging/shots');

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const report = {
    origin: ORIGIN,
    checkedAt: new Date().toISOString(),
    viewport: '1440x900@2x',
    consoleErrorsNonPhone: [],
    consoleErrorsPhone: [],
    pageErrors: [],
    checks: {},
  };

  let inPhoneTab = false;
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        if (inPhoneTab) report.consoleErrorsPhone.push(msg.text());
        else report.consoleErrorsNonPhone.push(msg.text());
      }
    });
    page.on('pageerror', (err) => report.pageErrors.push(String(err)));

    // 1. Default landing: 海外增长 (L1) + 4 L2 + 17 L3 tabs + bottom tabs
    await page.goto(ORIGIN + '/', { waitUntil: 'networkidle', timeout: 35000 });
    await page.waitForSelector('#gw-nav-overseas.is-active', { timeout: 15000 });
    await page.waitForTimeout(600);

    report.checks.themeAndNav = await page.evaluate(() => {
      const bodyBg = getComputedStyle(document.body).backgroundColor;
      const sidebar = document.querySelector('.studio-sidebar');
      const sidebarBg = sidebar ? getComputedStyle(sidebar).backgroundColor : '';
      const sidebarWidth = sidebar ? Math.round(sidebar.getBoundingClientRect().width) : 0;
      const topbar = document.querySelector('.gb-topbar');
      const topbarHeight = topbar ? Math.round(topbar.getBoundingClientRect().height) : 0;
      const activeNav = document.querySelector('#gw-nav-overseas');
      const activeBg = activeNav ? getComputedStyle(activeNav).backgroundColor : '';
      const activeCount = document.querySelectorAll('.studio-sidebar .gw228-nav-btn.is-active').length;
      const versionPill = document.querySelector('#gw224-version-pill')?.textContent?.trim() || '';
      const topbarVersionPills = document.querySelectorAll('.gb-topbar .gw228-version-badge').length;
      const docTitle = document.title;
      const faviconHref = document.querySelector('link[rel="icon"]')?.getAttribute('href') || '';
      const kpiCount = document.querySelectorAll('.gb-funnel-5 .gb-kpi').length;
      const kpiTitleHeights = Array.from(document.querySelectorAll('.gb-funnel-5 .gb-kpi-k > span:first-child')).map((el) => Math.round(el.getBoundingClientRect().height));
      const anyKpiTitleWrapped = kpiTitleHeights.some((h) => h > 22);
      const has75Split = Boolean(document.querySelector('.gb-grid-7-5'));
      const primaryLabels = Array.from(document.querySelectorAll('.gw228-nav-btn')).map((b) => b.textContent.replace(/\s+/g, ' ').trim());
      const systemLabels = Array.from(document.querySelectorAll('.studio-sidebar .nav-pill:not(.gw-legacy-hidden)')).map((b) => b.textContent.replace(/\s+/g, ' ').trim());
      return {
        bodyBg,
        sidebarBg,
        sidebarWidth,
        topbarHeight,
        activeBg,
        activeCount,
        versionPill,
        topbarVersionPills,
        docTitle,
        faviconObsidian: faviconHref.includes('%230A0A0A'),
        kpiCount,
        kpiTitleHeights,
        anyKpiTitleWrapped,
        has75Split,
        primaryLabels,
        systemLabels,
        scrollWidth: document.documentElement.scrollWidth,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-01-overseas-geo.png'), fullPage: false });

    const overseasVisited = [];
    const overseasL2Ids = await page.$$eval('[data-domain-l2^="overseas:"]', (els) => els.map((e) => e.dataset.domainL2));
    for (const l2Key of overseasL2Ids) {
      await page.click(`[data-domain-l2="${l2Key}"]`);
      await page.waitForTimeout(120);
      const l3Keys = await page.$$eval('[data-domain-l3^="overseas:"]', (els) => els.map((e) => e.dataset.domainL3));
      for (const l3Key of l3Keys) {
        await page.click(`[data-domain-l3="${l3Key}"]`);
        await page.waitForTimeout(80);
        const overflowX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
        overseasVisited.push({ l2: l2Key, l3: l3Key, overflowX });
      }
    }
    // Verify bottom ledger tabs (14-week timeseries, 30d plan, 100-page geo ledger, 20 Hanson docs)
    const bottomCounts = {};
    for (const bt of ['timeseries', 'plan30d', 'geo_ledger', 'docs20']) {
      await page.click(`[data-overseas-bottom="${bt}"]`);
      await page.waitForTimeout(100);
      bottomCounts[bt] = await page.evaluate(() => document.querySelectorAll('.gb-card:last-of-type tbody tr, .gb-card:last-of-type .gw226-stat-box').length);
      if (bt === 'plan30d') {
        await page.screenshot({ path: path.join(OUT_DIR, 'desktop-02-overseas-30d-plan.png'), fullPage: false });
      }
    }
    report.checks.overseasL2L3 = { l2Count: overseasL2Ids.length, l3Count: overseasVisited.length, anyOverflow: overseasVisited.some((x) => x.overflowX), bottomCounts };

    // 2. 国内增长 (L1) + 3 L2 + 11 L3 tabs
    await page.click('#gw-nav-domestic');
    await page.waitForSelector('#gw-nav-domestic.is-active', { timeout: 10000 });
    await page.waitForTimeout(250);
    const domesticKpiHeights = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.gb-funnel-5 .gb-kpi-k > span:first-child')).map((el) => Math.round(el.getBoundingClientRect().height))
    );
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-03-domestic-ugc.png'), fullPage: false });

    const domesticVisited = [];
    const domesticL2Ids = await page.$$eval('[data-domain-l2^="domestic:"]', (els) => els.map((e) => e.dataset.domainL2));
    for (const l2Key of domesticL2Ids) {
      await page.click(`[data-domain-l2="${l2Key}"]`);
      await page.waitForTimeout(120);
      const l3Keys = await page.$$eval('[data-domain-l3^="domestic:"]', (els) => els.map((e) => e.dataset.domainL3));
      for (const l3Key of l3Keys) {
        await page.click(`[data-domain-l3="${l3Key}"]`);
        await page.waitForTimeout(80);
        const overflowX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
        domesticVisited.push({ l2: l2Key, l3: l3Key, overflowX });
      }
    }
    await page.click('[data-domestic-bottom="referral"]');
    await page.waitForTimeout(100);
    const referralZeroOk = await page.evaluate(() => (document.body.textContent || '').includes('¥0.00'));
    await page.click('[data-domestic-bottom="matrix11"]');
    await page.waitForTimeout(100);
    const domesticBadgeUnderscores = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.gb-tag')).filter((el) => (el.textContent || '').includes('_')).map((el) => el.textContent.trim())
    );
    report.checks.domesticL2L3 = { l2Count: domesticL2Ids.length, l3Count: domesticVisited.length, anyOverflow: domesticVisited.some((x) => x.overflowX), referralZeroOk, domesticKpiHeights, anyDomesticKpiWrapped: domesticKpiHeights.some((h) => h > 22), domesticBadgeUnderscores };

    // 3. 素材产出 (L1) -> 视频审片墙 (72+ videos + playable check)
    await page.click('#gw-nav-assets-output');
    await page.waitForSelector('#project-list .xhs-card', { timeout: 25000 });
    await page.waitForTimeout(2200);
    const reviewStats = await page.evaluate(() => {
      const cards = document.querySelectorAll('#project-list .xhs-card');
      const kpiTotal = document.querySelector('#kpi-total-count')?.textContent?.trim() || '';
      const loadedCovers = Array.from(document.querySelectorAll('#project-list .xhs-card img')).filter((i) => i.complete && i.naturalWidth > 0).length;
      return {
        cardCount: cards.length,
        loadedCovers,
        kpiTotal,
        scrollWidth: document.documentElement.scrollWidth,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-04-assets-output-review.png'), fullPage: false });

    await page.click('#project-list .xhs-card');
    await page.waitForSelector('#review-lightbox-modal:not([hidden]) video', { timeout: 15000 });
    await page.waitForTimeout(2200);
    const videoCheck = await page.evaluate(async () => {
      const v = document.querySelector('#review-lightbox-modal video');
      if (!v) return { found: false };
      try { v.muted = true; await v.play(); } catch {}
      await new Promise((r) => setTimeout(r, 700));
      return {
        found: true,
        src: (v.currentSrc || v.src || '').slice(0, 120),
        readyState: v.readyState,
        videoWidth: v.videoWidth,
        videoHeight: v.videoHeight,
        duration: Number.isFinite(v.duration) ? Number(v.duration.toFixed(2)) : null,
      };
    });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    report.checks.assetsOutputReview = { ...reviewStats, videoCheck };

    // 素材产出 -> Threads 串文与图文墙
    await page.click('[data-subbar-switch="assets-output:cards"]');
    await page.waitForSelector('#gw224-wall-container .gw224-post-card', { timeout: 10000 });
    await page.waitForTimeout(250);
    report.checks.assetsOutputCards = await page.evaluate(() => ({
      postCardCount: document.querySelectorAll('#gw224-wall-container .gw224-post-card').length,
      svgPlatformIcons: document.querySelectorAll('.gw224-plat-chip svg').length,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-05-assets-output-cards.png'), fullPage: false });

    // 素材产出 -> 爆款素材榜
    await page.click('[data-subbar-switch="assets-output:benchmarks"]');
    await page.waitForSelector('#bench-grid .bench-card', { timeout: 20000 });
    await page.waitForTimeout(900);
    report.checks.assetsOutputBenchmarks = await page.evaluate(() => ({
      benchCardCount: document.querySelectorAll('#bench-grid .bench-card').length,
      hasInsights: Boolean(document.querySelector('#bench223-insights-strip')),
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));

    // 4. 素材制作 (L1) -> 串文/图文制作台 + API dry-run
    await page.click('#gw-nav-assets-studio');
    await page.waitForSelector('#gw224-dryrun-api', { timeout: 10000 });
    await page.click('#gw224-dryrun-api');
    await page.waitForTimeout(800);
    report.checks.assetsStudioComposer = await page.evaluate(() => ({
      floorCount: document.querySelectorAll('.gw224-floor').length,
      mapCards: document.querySelectorAll('.gw224-map-card').length,
      apiLogHasDryRun: (document.querySelector('#gw224-api-log')?.textContent || '').includes('"dryRun": true'),
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-06-assets-studio-composer.png'), fullPage: false });

    // 素材制作 -> 五步白盒模具与工作流
    await page.click('[data-subbar-switch="assets-studio:workflow"]');
    await page.waitForSelector('#wb223-workflow-host', { timeout: 15000 });
    await page.waitForTimeout(900);
    report.checks.assetsStudioWorkflow = await page.evaluate(() => ({
      hasWhiteboxHost: Boolean(document.querySelector('#wb223-workflow-host')),
      stemAudioCount: document.querySelectorAll('#wb223-workflow-host audio').length,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-07-assets-studio-workflow.png'), fullPage: false });

    // 素材制作 -> AI 编导进化库
    await page.click('[data-subbar-switch="assets-studio:evolution"]');
    await page.waitForSelector('#view-evolution:not([hidden])', { timeout: 10000 });
    await page.waitForTimeout(700);
    report.checks.assetsStudioEvolution = await page.evaluate(() => ({
      visible: !document.querySelector('#view-evolution')?.hidden,
      textLen: (document.querySelector('#view-evolution')?.textContent || '').trim().length,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));

    // 5. 接口消耗看板 (12 provider cards intact, zero double highlight)
    await page.click('.studio-sidebar .nav-pill[data-tab="consumption"]');
    await page.waitForSelector('#view-consumption .cs-res-card', { timeout: 15000 });
    await page.waitForTimeout(500);
    report.checks.consumption = await page.evaluate(() => ({
      cardCount: document.querySelectorAll('#view-consumption .cs-res-card').length,
      primaryActiveCount: document.querySelectorAll('.gw228-nav-btn.is-active').length,
      consumptionActive: document.querySelector('.studio-sidebar .nav-pill[data-tab="consumption"]')?.classList.contains('active'),
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-08-consumption.png'), fullPage: false });

    // 6. 手机操控入口可达
    inPhoneTab = true;
    await page.click('.studio-sidebar .nav-pill[data-tab="phone"]');
    await page.waitForSelector('#view-phone:not([hidden])', { timeout: 10000 });
    await page.waitForTimeout(400);
    report.checks.phone = await page.evaluate(() => ({
      visible: !document.querySelector('#view-phone')?.hidden,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
    }));

    await fs.writeFile(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
