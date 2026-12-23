#!/usr/bin/env node
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require(process.env.USAGE_PLAYWRIGHT_MODULE || path.join(os.homedir(), '.codex/skills/guizang-social-card/node_modules/playwright'));
const { readAssetRange } = require('../src/domain/usage-dashboard-four-groups-patch.mjs');

const [candidateFile, inputRoot, output] = process.argv.slice(2);
if (!candidateFile || !inputRoot || !output) throw Error('参数：候选 Worker 模块、原始视频生成目录、受限截图目录');
const root = path.resolve(inputRoot);
const directory = path.resolve(output);
const origin = 'https://suishouji.wang';
const dimensions = [[1920, 1080], [1440, 900], [390, 844]];
const read = async f => JSON.parse(await fs.readFile(f, 'utf8'));

async function run() {
  const { makeWhiteboxWorker, whiteboxFixture } = await import('../test-fixtures/whitebox/isolated.mjs');
  const { whiteboxCliProject } = await import('./whitebox-studio.mjs');
  const manifest = await read(path.join(root, '_whitebox_workflow', 'whitebox_manifest.json'));
  const handoff = await read(manifest.step1_benchmarkAndScript.handoffJsonPath);
  const draft = { ...manifest, revision: handoff.revision, step1_benchmarkAndScript: {
    ...manifest.step1_benchmarkAndScript, ...handoff.step1_benchmarkAndScript,
    breakdown: { ...manifest.step1_benchmarkAndScript.breakdown, ...handoff.step1_benchmarkAndScript.breakdown },
  }, step3_motionGeneration: { shots: (handoff.step3_motionGenerationPlan?.shots || []).map(shot => ({
    ...shot, businessLine: manifest.businessLine, product_code: 'personal', plannedModel: shot.modelRoute,
    scriptText: [shot.singleActionDesc, shot.singleCameraMove].filter(Boolean).join('\n'),
  })) }, step4_audioEngineering: { ...manifest.step4_audioEngineering, voMode: 'none' } };
  const { project } = await whiteboxCliProject(draft);
  project.status = 'draft_incomplete';
  // Reuse the primary register read performed for the authorized Feishu document in this isolated run.
  const outline = await read(path.join(directory, '..', 'feishu-outline.json')).catch(() => null);
  const document = outline?.data?.document;
  const ownedDoc = document?.document_id && project.whitebox.feishuWhiteboxDocUrl.endsWith('/' + document.document_id) ? {
    [project.whitebox.feishuWhiteboxDocUrl]: { projectId: project.id, businessLine: project.businessLine, product_code: project.product_code,
      url: project.whitebox.feishuWhiteboxDocUrl },
  } : {};
  const oldManifest = await read(path.join(root, '_whitebox_workflow', 'legacy_quarantine_manifest.json'));
  const oldProjects = oldManifest.quarantinedProjects.map(row => ({
    id: row.projectId, title: row.title, businessLine: 'personal_ip', product_code: 'personal', finalDriveId: row.gdriveVideoId,
  }));
  const [primary, work] = await Promise.all(['suishouji.wang', 'work.suishouji.wang'].map(host =>
    read(path.join(directory, '..', host + '-lite.json'))));
  const ids = snapshot => [...new Set(snapshot.projects.map(row => row.id))].sort();
  assert.deepEqual(ids(primary), ids(work));
  assert.equal(ids(primary).length, primary.projects.length);
  assert.equal(primary.projects.length, 69);
  const verifiedAudit = {
    'xisha-ip-flow-01-real': { seconds: 28.8, native: true, businessLine: 'personal_ip', product_code: 'personal' },
    'xisha-ip-flow-02-anime': { seconds: 29.03, native: true, businessLine: 'personal_ip', product_code: 'personal' },
    'hc-flow-01-real-linyu': { seconds: 29.10, native: true, businessLine: 'hicreator', product_code: 'hicreator' },
    'hc-flow-02-anime-mikan': { seconds: 28.50, native: true, businessLine: 'hicreator', product_code: 'hicreator' },
    'proj_mxyr1f4a_i7c1': { seconds: 15.3 },
    'story_mxyraw6s_pqnm': { seconds: 64.6 },
    'story_mxyibe7k_j20g': { seconds: 55.03 },
    'proj_mxyh1b9h_htdq': { seconds: 27 },
  };
  const archive = Object.fromEntries(primary.projects.map(row => {
    const audit = verifiedAudit[row.id];
    return [row.id, { projectId: row.id, ...(audit?.businessLine ? {
      businessLine: audit.businessLine, product_code: audit.product_code,
    } : {}) }];
  }));
  const historicalEvidence = Object.fromEntries(Object.entries(verifiedAudit).filter(([id]) => archive[id]).map(([id, row]) =>
    [id, { projectId: id, historicalNativeAudio: row.native === true,
      historicalDuration: { seconds: row.seconds, method: 'independent-qa' } }]));
  const extension = { whitebox_test_line: { product_code: 'personal', label: '隔离测试扩展线' } };
  const fixture = await whiteboxFixture({ id: 'isolated_browser_test', line: 'whitebox_test_line', product: 'personal' });
  const fixtureAssets = { ...fixture.assets, documents: { ...fixture.assets.documents, ...ownedDoc } };
  const worker = await makeWhiteboxWorker(candidateFile, {
    projects: [project, ...primary.projects.map(original => oldProjects.find(row => row.id === original.id) || original), fixture.project],
    historicalProjects: archive, lines: extension, assets: fixtureAssets,
    media: { ...historicalEvidence, [fixture.project.id]: fixture.evidence }, acceptance: { [fixture.project.id]: fixture.acceptance },
    permissions: { read: ['whitebox_test_line', 'personal_ip', 'hicreator', 'aipi'], write: ['whitebox_test_line', 'personal_ip'], historical: true },
  });
  const code = await fs.readFile(candidateFile, 'utf8');
  const html = readAssetRange(code, '/studio-unified.html').html;
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const fixtureSheet = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="660" viewBox="0 0 1440 660"><rect width="1440" height="660" fill="#F2F4F7"/><rect x="36" y="35" width="1368" height="590" rx="18" fill="#fff" stroke="#CFD5E0"/><path d="M70 133H1360M70 275H1360M70 417H1360M70 559H1360M390 135V560M710 135V560M1030 135V560" stroke="#CFD5E0" stroke-width="4"/><text x="72" y="90" font-size="40" font-family="sans-serif" fill="#111318">ISOLATED TEST CONTACT SHEET</text></svg>');
  const quietWav = Buffer.alloc(44 + 8000 * 2 * 20);
  quietWav.write('RIFF');
  quietWav.writeUInt32LE(quietWav.length - 8, 4);
  quietWav.write('WAVEfmt ', 8);
  quietWav.writeUInt32LE(16, 16);
  quietWav.writeUInt16LE(1, 20);
  quietWav.writeUInt16LE(1, 22);
  quietWav.writeUInt32LE(8000, 24);
  quietWav.writeUInt32LE(16000, 28);
  quietWav.writeUInt16LE(2, 32);
  quietWav.writeUInt16LE(16, 34);
  quietWav.write('data', 36);
  quietWav.writeUInt32LE(quietWav.length - 44, 40);
  const report = { production: false, model: manifest.executionModel, briefModel: handoff.executionModel,
    documentOutlineVerified: Boolean(Object.keys(ownedDoc).length), draft: {}, dimensions: [] };
  const state = await (await worker.fetch('/api/studio-v2/state?lite=1')).json();
  const oldRows = state.projects.filter(row => Object.hasOwn(archive, row.id));
  assert.equal(oldRows.filter(row => row.whiteboxPlayback === 'verified').length, 0);
  assert.equal(oldRows.filter(row => row.whiteboxPlayback === 'archive').length, 69);
  assert.equal(oldRows.filter(row => row.finalDriveId || row.finalVideoUrl || row.previewDriveId || row.previewStreamUrl).length, 0);
  assert.deepEqual(ids({ projects: oldRows }), ids(primary));
  const extraOnAipi = await worker.fetch('/api/studio-v2/project/' + oldProjects[0].id + '?product_code=aipi');
  assert.equal(extraOnAipi.status, 404);
  const publicState = await (await worker.fetch('/api/studio-v2/state?lite=1', { auth: false })).json();
  assert.equal(publicState.projects.length, 0);
  report.archive = { productionPrimaryCount: primary.projects.length, productionWorkCount: work.projects.length,
    reconciled: oldRows.length, legacyOnMainWall: 0, playableArchiveItems: 0, publicLegacyCount: 0,
    itemizedDuration: oldRows.filter(row => row.whiteboxArchiveReasons?.some(reason => reason.code === 'HISTORICAL_DURATION_LIMIT')).length,
    itemizedNativeAudio: oldRows.filter(row => row.whiteboxArchiveReasons?.some(reason => reason.code === 'NATIVE_AUDIO_ISOLATED')).length };
  await fs.writeFile(path.join(directory, '历史隔离索引.json'), JSON.stringify({ historicalProjects: archive, media: historicalEvidence }, null, 2), { mode: 0o600 });
  const denied = await worker.fetch('/api/studio-v2/sync?businessLine=personal_ip&product_code=personal', {
    body: { project: { ...project, status: 'completed', submitForReview: true } },
  });
  assert.equal(denied.status, 400);
  const blocked = await denied.json();
  assert.ok(blocked.missing.some(row => row.code === 'MEDIA_PROOF_REQUIRED'));
  assert.ok(blocked.missing.some(row => row.code === 'ACCEPTANCE_REQUIRED'));
  report.draft = { status: denied.status, missing: blocked.missing.map(row => row.path), plannedShots: project.whitebox.shots?.length };

  const browser = await chromium.launch({ executablePath: path.join(os.homedir(), '.local/bin/chrome-headless-shell'),
    args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    for (const [width, height] of dimensions) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
      const requests = [];
      await context.route('**/*', async route => {
        const u = new URL(route.request().url());
        requests.push(u.pathname);
        if (u.pathname === '/studio') return route.fulfill({ body: html, contentType: 'text/html' });
        if (u.pathname === '/api/consumption/summary') {
          const res = await worker.fetch(u.pathname + u.search);
          return route.fulfill({ status: res.status, body: await res.text(), contentType: 'application/json' });
        }
        const isolatedAsset = u.searchParams.get('asset');
        if (u.pathname === '/api/studio-v2/whitebox-media' && isolatedAsset?.includes(fixture.project.id)) {
          if (isolatedAsset.endsWith('-png')) return route.fulfill({ body: fixtureSheet, contentType: 'image/svg+xml' });
          if (isolatedAsset.endsWith('-wav')) return route.fulfill({ body: quietWav, contentType: 'audio/wav' });
        }
        if (u.pathname.startsWith('/api/studio-v2/')) {
          const res = await worker.fetch(u.pathname + u.search);
          return route.fulfill({ status: res.status, body: await res.text(), contentType: 'application/json' });
        }
        if (u.pathname.includes(fixture.project.id) && u.pathname.endsWith('-png')) {
          return route.fulfill({ body: fixtureSheet, contentType: 'image/svg+xml' });
        }
        if (u.pathname.includes(fixture.project.id) && u.pathname.endsWith('-wav')) {
          return route.fulfill({ body: quietWav, contentType: 'audio/wav' });
        }
        return route.fulfill({ status: 404, body: '' });
      });
      const page = await context.newPage();
      const safe = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
      const files = [];
      async function shot(name) {
        const file = path.join(directory, name + '-' + width + '@2x.png');
        await page.screenshot({ path: file, animations: 'disabled' });
        files.push(path.basename(file));
      }
      await page.goto(origin + '/studio?tab=review&businessLine=personal_ip&product_code=personal&project=' + encodeURIComponent(project.id));
      await page.locator('.wb-workbench').waitFor();
      assert.ok(await safe());
      assert.equal(await page.locator('.wb-workbench video[src], .wb-workbench audio[src]').count(), 0);
      assert.match(await page.locator('.wb-warning').textContent(), /送审阻断/);
      assert.ok(await page.locator('.wb-workbench').getByText('纯动作大片 · 0 口播设计').count());
      if (Object.keys(ownedDoc).length) assert.equal(await page.getByRole('link', { name: /飞书白盒文档/ }).count(), 1);
      await shot('真实样板草稿');
      await page.goto(origin + '/studio?tab=review&project=' + encodeURIComponent(oldProjects[0].id));
      await page.locator('.wb-workbench').waitFor();
      assert.equal(await page.locator('#review-lightbox-modal video[src], #review-lightbox-modal audio[src]').count(), 0);
      assert.match(await page.locator('.wb-warning').textContent(), /已停播/);
      assert.ok(!requests.some(url => oldProjects.some(row => url.endsWith('/' + row.finalDriveId))));
      await shot('历史停播');
      await page.goto(origin + '/studio?tab=review');
      const archiveShelf = page.locator('[data-shelf="archive"]');
      await archiveShelf.waitFor();
      assert.match(await archiveShelf.locator('summary').textContent(), /69 条/);
      assert.equal(await archiveShelf.evaluate(el => el.open), false);
      await archiveShelf.locator('summary').click();
      assert.equal(await archiveShelf.locator('li').count(), 69);
      await shot('历史全量归档');
      await page.goto(origin + '/studio?tab=workflow&businessLine=whitebox_test_line&product_code=personal&project=' + fixture.project.id);
      await page.locator('.wb-workbench').waitFor();
      await page.getByRole('combobox', { name: '业务线' }).waitFor();
      assert.equal(await page.getByRole('combobox', { name: '业务线' }).inputValue(), 'whitebox_test_line');
      assert.ok(await safe());
      await page.locator('.wb-workbench').scrollIntoViewIfNeeded();
      const subject = path.join(directory, '隔离测试交互-' + width + '@2x.png');
      await page.locator('.wb-workbench').screenshot({ path: subject, animations: 'disabled' });
      files.push(path.basename(subject));
      assert.equal(await page.locator('.wb-audio').getByText('配音方式', { exact: true }).count(), 0);
      assert.ok(await page.locator('.wb-take[open] [data-wb-copy]').count() >= 4);
      assert.equal(await page.locator('.wb-take[open] [data-wb-copy]').first().evaluate(el => getComputedStyle(el).whiteSpace), 'nowrap');
      await page.getByRole('button', { name: '放大高清对标接触表' }).click();
      assert.equal(await page.locator('.wb-zoom').evaluate(el => el.open), true);
      await page.getByRole('button', { name: '150%' }).click();
      assert.equal(await page.locator('.wb-viewport img').evaluate(el => el.style.width), '150%');
      await page.keyboard.press('ArrowRight');
      await shot('接触表放大');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.wb-zoom').evaluate(el => el.open), false);
      const audio = page.locator('.wb-audio-row audio');
      assert.equal(await audio.count(), 5);
      await audio.nth(0).evaluate(el => el.play());
      await audio.nth(1).evaluate(el => el.play());
      await page.waitForFunction(() => {
        const players = document.querySelectorAll('.wb-audio-row audio');
        return players[0].paused && !players[1].paused;
      });
      await audio.nth(1).evaluate(el => el.pause());
      await page.getByRole('combobox', { name: '审片版本' }).selectOption('0');
      assert.match(new URL(await page.locator('[data-wb-stage] video').getAttribute('src'), origin).searchParams.get('asset') || '', /v1-mp4$/);
      assert.ok(await page.locator('.wb-timeline li').count() >= 5);
      report.dimensions.push({ width, height, scale: 2, files, soloSwitch: true, zoom: true, versionSwitch: true });
      await context.close();
    }
  } finally { await browser.close(); }
  await fs.writeFile(path.join(directory, '结果.json'), JSON.stringify(report, null, 2), { mode: 0o600 });
  console.log(JSON.stringify(report));
}
run().catch(error => { console.error(error); process.exitCode = 1; });
