#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { isAbsolute, resolve } from 'node:path';

const [target, output, credentialsFile] = process.argv.slice(2);
if (!['production', 'staging'].includes(target) || !output || (target === 'staging' && !credentialsFile)) {
  throw Error('用法：verify-studio-whitebox-live.mjs production|staging <受限输出目录> [隔离环境凭证文件]');
}
if (target === 'production' && credentialsFile) throw Error('正式验证复用浏览器既有管理员登录态');
const targets = target === 'production'
  ? ['https://suishouji.wang', 'https://work.suishouji.wang']
  : ['https://ssj-whitebox-qa187.duibiao-ads.workers.dev'];
const config = { targets, target, destination: resolve(output), credentialsFile: credentialsFile ? resolve(credentialsFile) : '' };

async function audit({ targets, target, destination, credentialsFile }) {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const name = target === 'staging' ? '白盒隔离候选验收' : '白盒双域实点复验';
  const previous = (await listTaskSpaces()).find(space => space.name === name);
  const task = previous ? await useTaskSpace(name) : await createTaskSpace(name);
  const page = await task.newPage();
  await fs.mkdir(destination, { recursive: true, mode: 0o700 });
  const report = { target, results: [] };
  const project = 'xisha-ip-anime-action-01';
  const archiveId = 'xisha-ip-flow-01-real';
  function assert(valid, message) { if (!valid) throw Error(message); }
  async function capture(file, selector, extent = 'viewport') {
    if (selector) await page.evaluate(sel => document.querySelector(sel)?.scrollIntoView({ block: 'start' }), selector);
    const size = await page.evaluate(({ selector, extent }) => {
      const rect = selector && document.querySelector(selector)?.getBoundingClientRect();
      if (extent === 'subject' && rect) return { x: rect.left + scrollX, y: rect.top + scrollY,
        width: Math.ceil(rect.width), height: Math.ceil(rect.height), scale: 1 };
      return { x: scrollX, y: scrollY, width: innerWidth, height: innerHeight, scale: 1 };
    }, { selector, extent });
    const shot = await page.cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: size });
    await fs.writeFile(path.join(destination, file + '.png'), Buffer.from(shot.data, 'base64'), { mode: 0o600 });
  }
  try {
    for (const origin of targets) {
      const stem = new URL(origin).hostname.split('.')[0];
      await page.goto(origin + '/studio?tab=workflow&project=' + project);
      if (target === 'staging' && await page.evaluate(() => Boolean(document.querySelector('input[name=passcode]')))) {
        const credentials = JSON.parse(await fs.readFile(credentialsFile, 'utf8'));
        await page.fill('input[name=passcode]', credentials.ADMIN_PASSCODE);
        await page.click('loc=role:button[name="登录"]');
        await page.waitForSelector('.wb-workbench', { timeout: 18000 });
      }
      const proof = await page.evaluate(async (project) => {
        async function json(path) { return (await fetch(path, { cache: 'no-store' })).json(); }
        const state = await json('/api/studio-v2/state?lite=1');
        const grants = await json('/api/studio-v2/whitebox-lines');
        const auth = await json('/api/admin/auth-status');
        const detail = await json('/api/studio-v2/whitebox?project=' + project);
        const src = detail.dossier?.benchmark?.previewUrl;
        let media = null;
        if (src) {
          const opts = { headers: { Range: 'bytes=0-255' }, cache: 'no-store' };
          const bytes = await fetch(src, opts);
          const cross = await fetch(src + '&businessLine=lingqiao&product_code=personal', opts);
          const anon = await fetch(src, { ...opts, credentials: 'omit' });
          media = { status: bytes.status, contentRange: bytes.headers.get('content-range'),
            length: (await bytes.arrayBuffer()).byteLength, cross: cross.status, anonymous: anon.status };
        }
        return { authenticated: Boolean(auth.unlocked), labels: grants.lines?.map(row => row.label),
          archive: state.projects?.filter(p => p.whiteboxPlayback === 'archive').length,
          draft: state.projects?.filter(p => p.whiteboxPlayback === 'draft').length,
          ready: state.projects?.filter(p => p.whiteboxPlayback === 'verified').length,
          archiveUrls: state.projects?.filter(p => p.whiteboxPlayback === 'archive' &&
            (p.finalDriveId || p.finalVideoUrl || p.previewDriveId || p.previewStreamUrl)).length,
          fixtures: state.projects?.filter(p => /isolated|fixture/.test(p.id)).length,
          stepStatuses: detail.qaGateStatus, source: detail.dossier?.benchmark?.source, media };
      }, project);
      assert(proof.authenticated && proof.archive === 69 && proof.ready === 0 &&
        proof.archiveUrls === 0 && proof.fixtures === 0, '需要管理员真登录及 69 条已停播历史记录');
      if (target === 'staging') assert(proof.draft === 1 && proof.labels.includes('灵桥') &&
        proof.media?.status === 206 && proof.media.cross === 404 && proof.media.anonymous === 401 &&
        proof.media.length === 256 && proof.stepStatuses?.step1 === 'passed' &&
        Object.entries(proof.stepStatuses).every(([key, value]) => key === 'step1' || value === 'pending'), '预发证据不完整');
      const frames = [];
      for (const [width, height] of [[1920, 1080], [1440, 900], [390, 844]]) {
        await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2,
          mobile: false, screenWidth: width, screenHeight: height });
        await page.goto(origin + '/studio?tab=review');
        await page.waitForSelector('[data-shelf=archive]', { timeout: 18000 });
        await capture(stem + '-归档首屏-' + width + '@2x', '[data-shelf=archive]');
        await page.goto(origin + '/studio?tab=review&project=' + archiveId);
        await page.waitForSelector('.wb-archive-detail', { timeout: 18000 });
        assert(await page.evaluate(() => document.querySelectorAll('#review-lightbox-modal video[src], #review-lightbox-modal audio[src]').length === 0 &&
          document.querySelector('.wb-title-actions').textContent.includes('28.80') ===
          document.querySelector('.wb-archive-detail').textContent.includes('28.80')), '历史停播或时长回读错误');
        await capture(stem + '-历史停播-' + width + '@2x', '.wb-title');
        if (target === 'staging' || proof.stepStatuses) {
          await page.goto(origin + '/studio?tab=workflow&project=' + project);
          await page.waitForSelector('.wb-workbench', { timeout: 18000 });
          await page.waitForSelector('.wb-workbench .wb-frame img', { timeout: 18000, state: 'attached' });
          await page.evaluate(async () => {
            const image = document.querySelector('.wb-workbench .wb-frame img');
            image.scrollIntoView({ block: 'center' });
            image.loading = 'eager';
            await Promise.race([image.decode(), new Promise((_, reject) => setTimeout(() => reject(Error('接触表解码超时')), 8000))]);
          });
          const layout = await page.evaluate(() => {
            const selector = document.querySelector('[data-whitebox-filter] select');
            const image = document.querySelector('.wb-workbench .wb-frame img');
            const buttons = [...document.querySelectorAll('.wb-take[open] [data-wb-copy]')];
            return { lingqiao: [...(selector?.options || [])].some(o => o.value === 'lingqiao' && o.text === '灵桥'),
              noOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
              imageWidth: image?.naturalWidth, promptButtons: buttons.length, nowrap: buttons.every(b => getComputedStyle(b).whiteSpace === 'nowrap'),
              fiveStepFirst: document.getElementById('wf-projects-title').compareDocumentPosition(document.getElementById('wf-map')) & 4,
              audioReady: document.querySelectorAll('.wb-audio audio').length, falseVoiceFields: [...document.querySelectorAll('.wb-audio dt')].some(dt => dt.textContent === '配音方式') };
          });
          if (target === 'staging') assert(layout.lingqiao && layout.noOverflow && layout.imageWidth > 0 && layout.promptButtons > 0 &&
            layout.nowrap && layout.fiveStepFirst && layout.audioReady === 0 && !layout.falseVoiceFields, '白盒界面缺项');
          await page.evaluate(() => scrollTo(0, 0));
          await capture(stem + '-五步首屏-' + width + '@2x');
          await capture(stem + '-白盒主体-' + width + '@2x', '.wb-workbench', 'subject');
          await capture(stem + '-原文与复制-' + width + '@2x', '.wb-take[open] .wb-prompt');
          await capture(stem + '-五轨与验真-' + width + '@2x', '.wb-audio');
          frames.push({ width, height, scale: 2, layout });
        }
      }
      await page.goto(origin + '/studio?tab=usage');
      await page.waitForSelector('[data-group-id]', { timeout: 18000 });
      const usageGroups = await page.evaluate(() => [...document.querySelectorAll('[data-group-id]')].map(row => row.dataset.groupId));
      assert(usageGroups.length === 4 && new Set(usageGroups).size === 4, '用量四组回读异常');
      report.results.push({ origin, proof, frames, usageGroups });
    }
    await fs.writeFile(path.join(destination, '线上实点.json'), JSON.stringify(report, null, 2), { mode: 0o600 });
    console.log(JSON.stringify(report));
  } finally {
    await task.finish({ keep: [] });
  }
}

if (!isAbsolute(config.destination)) throw Error('只允许绝对路径输出');
const code = 'const audit = ' + audit.toString() + ';\nawait audit(' + JSON.stringify(config) + ');\n';
execFile('ego-browser', ['nodejs', '-e', code], { maxBuffer: 2 * 1024 * 1024, timeout: 240000 },
  (error, stdout, stderr) => {
    process.stdout.write(stdout);
    process.stderr.write(stderr);
    if (error) process.exitCode = 1;
  });
