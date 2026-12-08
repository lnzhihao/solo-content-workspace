import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import {
  isOriginAllowed,
  validateSerial,
  validateSafeMediaPath,
  parseAdbDevices
} from '../scripts/phone-bridge.mjs';

const ORIGIN = 'https://preview.example';

test('SyncedCatalog includes code repos, content repos, and 13 API baseline snapshots without secrets', async () => {
  const code = await readFile(new URL('../suishouji-preview/ip/repo-catalog.js', import.meta.url), 'utf8');
  assert.equal(/sk-[A-Za-z0-9_-]{16,}|ei__peM-7[A-Za-z0-9]+/.test(code), false, 'no raw API keys in repo-catalog');

  const sandbox = { globalThis: {} };
  runInNewContext(code, sandbox);
  const cat = sandbox.globalThis.SyncedCatalog;
  assert.ok(cat, 'SyncedCatalog exported');
  assert.equal(cat.version, '2026.12.08.10');
  assert.ok(cat.codeRepos.length >= 2);
  assert.ok(cat.contentRepos.length >= 5);
  assert.equal(cat.apiBaselineReports.length, 13);

  const names = new Set(cat.apiBaselineReports.map(r => r.provider));
  for (const required of ['蝉镜数字人', '万有引擎', 'AI 订阅与本机 Token', 'Google Gemini API', 'Google Flow / Veo 3.1', 'MiniMax 开放平台', 'Google Drive API', '飞书 OpenAPI', 'Cloudflare Workers + D1', 'LibTV', 'TikHub', 'DeepSeek', '通义千问（百炼）']) {
    assert.ok(names.has(required), `baseline covers ${required}`);
  }
});

test('phone-bridge enforces strict origin, serial, and media directory safety', async () => {
  assert.equal(isOriginAllowed('https://suishouji.wang'), true);
  assert.equal(isOriginAllowed('http://127.0.0.1:4173'), true);
  assert.equal(isOriginAllowed('https://evil.example'), false);

  assert.equal(validateSerial('192.168.1.50:5555'), true);
  assert.equal(validateSerial('RFC8N012345'), true);
  assert.equal(validateSerial('-flag'), false);
  assert.equal(validateSerial('abc; rm -rf /'), false);

  await assert.rejects(() => validateSafeMediaPath('/etc/passwd'));
  await assert.rejects(() => validateSafeMediaPath('/Users/linzhihao/Desktop/视频生成/evil.sh'));

  const parsed = parseAdbDevices('List of devices attached\nRFC8N012345\tdevice product:x model:Pixel_8 device:shiba transport_id:1\n192.168.1.99:5555\toffline transport_id:2\n');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].online, true);
  assert.equal(parsed[0].model, 'Pixel 8');
  assert.equal(parsed[1].online, false);
});

test('built online worker bundles repo-catalog, phone-control, expanded skills, and 13 API guides', async () => {
  const { default: builtWorker } = await import(`../build/online-worker.mjs?cat=${Date.now()}`);
  for (const path of ['/ip/repo-catalog.js', '/ip/phone-control.js', '/ip/phone-control.css', '/ip/quota-access.js', '/ip/api-quota.js']) {
    const res = await builtWorker.fetch(new Request(`${ORIGIN}${path}`), {});
    assert.equal(res.status, 200, `${path} bundled`);
  }
  const html = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/index.html`), {})).text();
  assert.ok(html.indexOf('repo-catalog.js') < html.indexOf('projects.js'), 'repo-catalog loads before projects.js');
  assert.ok(html.includes('手机操控'));
  const accessJs = await (await builtWorker.fetch(new Request(`${ORIGIN}/ip/quota-access.js`), {})).text();
  assert.ok(accessJs.includes('蝉镜数字人'));
  assert.ok(accessJs.includes('Google Flow / Veo 3.1'));
  assert.ok(accessJs.includes('飞书 OpenAPI'));
});
