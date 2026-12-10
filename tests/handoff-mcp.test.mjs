import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const read = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
const bundle = JSON.parse(await read('docs/handoff-bundle.json'));
const rpc = runInNewContext(
  (await read('src/server/handoff-mcp.mjs')) +
    '\n(()=>handoffProtocol(' +
    JSON.stringify(bundle) +
    '))()',
  {},
);
const req = (method, params) => rpc({ jsonrpc: '2.0', id: 1, method, params });

test('computer-handoff MCP exposes 4 tools, resources, and initialize metadata', () => {
  const init = req('initialize', { protocolVersion: '2025-11-25' }).result;
  assert.equal(init.serverInfo.name, 'computer-handoff');
  assert.equal(init.serverInfo.title, '电脑交接 MCP');

  const tools = req('tools/list').result.tools;
  assert.deepEqual(
    Array.from(tools, t => t.name),
    ['handoff_get_overview', 'handoff_list_modules', 'handoff_read_module', 'handoff_search_rules'],
  );

  const overview = req('tools/call', { name: 'handoff_get_overview', arguments: {} }).result.content[0].text;
  assert.ok(overview.includes('同时最多 3 个视频'));
  assert.ok(overview.includes('hiCreator'));

  const listPayload = JSON.parse(
    req('tools/call', { name: 'handoff_list_modules', arguments: {} }).result.content[0].text,
  );
  assert.equal(listPayload.concurrencyLimit, 3);
  assert.ok(listPayload.modules.length >= 10);

  const modText = req('tools/call', {
    name: 'handoff_read_module',
    arguments: { module_ids: ['global-baseline', 'patrol-and-feishu'] },
  }).result.content[0].text;
  assert.ok(modText.includes('male-qn-jingying-jingpin'));
  assert.ok(modText.includes('排队中'));

  const searchPayload = JSON.parse(
    req('tools/call', { name: 'handoff_search_rules', arguments: { query: 'LibTV', limit: 5 } }).result.content[0].text,
  );
  assert.ok(searchPayload.count >= 1);

  const resources = req('resources/list').result.resources;
  assert.ok(resources.some(r => r.uri === 'handoff://overview'));
  const readRes = req('resources/read', { uri: 'handoff://module/libtv-cost-gate' }).result.contents[0].text;
  assert.ok(readRes.includes('480p'));
});

test('computer-handoff MCP rejects invalid arguments and contains zero plaintext secrets', () => {
  assert.equal(req('tools/call', { name: 'handoff_read_module', arguments: { module_ids: ['not-exist'] } }).error.code, -32602);
  assert.equal(req('tools/call', { name: 'handoff_search_rules', arguments: { query: '' } }).error.code, -32602);

  const rawBundle = JSON.stringify(bundle);
  for (const re of [/sk-[A-Za-z0-9_-]{12,}/, /ei__[A-Za-z0-9_-]{10,}/, /AIza[0-9A-Za-z_-]{16,}/, /ghp_[0-9A-Za-z]{16,}/, /glpat-[A-Za-z0-9_-]{10,}/]) {
    assert.equal(re.test(rawBundle), false, `Bundle leaked secret matching ${re}`);
  }
});

test('built online-worker serves /mcp/handoff and /computer-handoff-mcp.mjs', async () => {
  const { default: worker } = await import(`../build/online-worker.mjs?handoff=${Date.now()}`);

  const listRes = await worker.fetch(
    new Request('https://work.suishouji.wang/mcp/handoff', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    }),
    {},
  );
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  assert.equal(listJson.result.tools.length, 4);

  const infoRes = await worker.fetch(new Request('https://work.suishouji.wang/mcp/handoff'), {});
  assert.equal(infoRes.status, 200);
  const infoJson = await infoRes.json();
  assert.equal(infoJson.name, 'computer-handoff');
  assert.equal(infoJson.concurrencyLimit, 3);

  const stdioRes = await worker.fetch(new Request('https://work.suishouji.wang/computer-handoff-mcp.mjs'), {});
  assert.equal(stdioRes.status, 200);
  const stdioText = await stdioRes.text();
  assert.ok(stdioText.includes('handoffProtocol'));
});
