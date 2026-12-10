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
  assert.ok(html.includes('href="app-bundle.css"'));
  assert.ok(html.includes('src="app-bundle.js"'));
  const bundleCssRes=await worker.fetch(new Request('https://example.test/ip/app-bundle.css'),{});
  assert.equal(bundleCssRes.status,200);
  const bundleJsRes=await worker.fetch(new Request('https://example.test/ip/app-bundle.js'),{});
  assert.equal(bundleJsRes.status,200);
  const bundleJs=await bundleJsRes.text();
  const scysDataPos=bundleJs.indexOf('window.ScysResearch = {');
  const dataWorkbenchPos=bundleJs.indexOf('/* Data-only composition; retains referencePosts');
  const scysWorkbenchPos=bundleJs.indexOf("'personal-assistant.scys.public-notes.v1'");
  assert.ok(scysDataPos!==-1&&dataWorkbenchPos!==-1&&scysWorkbenchPos!==-1);
  assert.ok(scysDataPos<dataWorkbenchPos);
  assert.ok(dataWorkbenchPos<scysWorkbenchPos);
  for(const asset of ['scys-data.js','scys-batches.js','scys-actions.js','scys-workbench.js','scys-workbench.css']){
    const response=await worker.fetch(new Request('https://example.test/ip/'+asset),{});
    assert.equal(response.status,200);assert.ok((await response.text()).length>100);
  }
});
test('actual batch has provenance for every theme and explicitly limits partial reading',async()=>{
  const context={window:{},location:{href:'https://example.test/'},URL};
  for(const file of ['scys-data.js','scys-batches.js'])runInNewContext(await readFile(new URL('../suishouji-preview/ip/'+file,import.meta.url),'utf8'),context);
  const {entries,coverage}=context.window.ScysResearch;
  assert.equal(entries.length,9);const recent=entries.filter(x=>x.batch==="SCYS-20261201-03");assert.equal(recent.length,4);assert.equal(new Set(recent.map(x=>x.topic)).size,4);assert.equal(new Set(entries.map(x=>x.url)).size,8);assert.equal(new Set(entries.map(x=>x.topic)).size,4);
  assert.match(coverage,/26 篇/);
  for(const entry of entries){assert.match(entry.url,/^https:\/\/scys.com\/articleDetail\//);assert.equal(entry.retrievedAt,'2026-12-01');assert.ok(entry.publishedAt<entry.retrievedAt);assert.equal(entry.status,'待验证');assert.ok(entry.validation);}
  assert.match(entries.find(x=>x.topic==='usage'&&x.batch.endsWith('-02')).coverage,/未通读/);
});
test('turning the same source into a task twice is idempotent and retains evidence',async()=>{
  const context={};runInNewContext(await readFile(new URL('../suishouji-preview/ip/scys-actions.js',import.meta.url),'utf8'),context);
  const record={id:'real-source',title:'来源标题',url:'https://scys.com/articleDetail/xq_topic/123',batch:'SCYS-20261201-02',publishedAt:'2026-11-30',retrievedAt:'2026-12-01',targetModule:'抓取看板',skill:'待确定版本',evidenceState:'已读原文',evidence:'只写独立总结',action:'重复导入不增加数量',validation:'尚未复现作者效果'};
  const original=[{id:'existing',text:'原笔记'}];const next=context.ScysActions.todo(original,record,'2026-12-01T00:00:00Z');
  assert.equal(original.length,1);assert.equal(next.length,2);assert.equal(context.ScysActions.todo(next,record,'later'),next);
  assert.match(next[0].text,/https:\/\/scys.com\/articleDetail/);assert.match(next[0].text,/尚未复现/);assert.match(next[0].text,/重复导入不增加数量/);
});
