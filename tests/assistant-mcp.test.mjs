import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const read = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
const context = {};
runInNewContext(await read('suishouji-preview/ip/installed-skills.js'), context);
const rpc = runInNewContext(await read('src/server/assistant-mcp.mjs') +
  '\nassistantProtocol(AssistantSkills, AssistantAgents)', context);
const request = (method, params) => rpc({jsonrpc:'2.0', id:1, method, params});
const call = codes => request('tools/call',{name:'personal_assistant',arguments:{codes}});

test('one MCP tool describes every skill and workflow in the UI catalogue', () => {
  const [tool] = request('tools/list').result.tools;
  const entries = [...context.AssistantSkills, ...context.AssistantAgents];
  assert.equal(tool.inputSchema.properties.codes.items.enum.length, entries.length);
  for (const entry of entries) {
    assert.ok(tool.description.includes(entry.name));
    const text = call([entry.code]).result.content[0].text;
    assert.ok(text.includes(entry.inputs) && text.includes(entry.outputs));
    for (const link of entry.links || []) assert.ok(text.includes(link.code) && text.includes(link.use));
  }
});
test('a combined route preserves order and rejects unknown or duplicate skills', () => {
  const codes = ['shengcai-positioning-interview','ai-media-interaction'];
  const text = call(codes).result.content[0].text;
  assert.ok(text.indexOf(codes[0]) < text.indexOf(codes[1]));
  for (const bad of [[],['unknown'],[codes[0],codes[0]]]) assert.equal(call(bad).error.code,-32602);
});
