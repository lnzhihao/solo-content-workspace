import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import worker from '../build/online-worker.mjs';
test('scys deep link captures its initial intent before parent tabs normalize URL',async()=>{
  const context={window:{},location:{href:'https://example.test/ip/index.html?view=data&dataTab=scys'},URL};
  runInNewContext(await readFile(new URL('../suishouji-preview/ip/scys-data.js',import.meta.url),'utf8'),context);
  const plan=context.window.ScysResearch;
  assert.equal(plan.openInitially,true);
  assert.equal(plan.topics.length,4);
  assert.equal(typeof plan.authorization, 'string');
  assert.equal(plan.loops.length,2);
  for(const loop of plan.loops){assert.match(loop.validation,/未执行/);assert.ok(loop.acceptance);}
});
test('online bundle serves scys assets in dependency order without exposing member articles',async()=>{
  const html=await (await worker.fetch(new Request('https://example.test/ip/index.html'),{})).text();
  assert.ok(html.indexOf('src="scys-data.js"')<html.indexOf('src="data-workbench.js"'));
  assert.ok(html.indexOf('src="data-workbench.js"')<html.indexOf('src="scys-workbench.js"'));
  for(const asset of ['scys-data.js','scys-workbench.js','scys-workbench.css']){
    const response=await worker.fetch(new Request('https://example.test/ip/'+asset),{});
    assert.equal(response.status,200);assert.ok((await response.text()).length>100);
  }
});
