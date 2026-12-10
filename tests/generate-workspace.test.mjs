import test from 'node:test';
import assert from 'node:assert/strict';
import '../suishouji-preview/ip/draft-utils.js';
import '../suishouji-preview/ip/generate-utils.js';
test('save validates backup-compatible content and preserves original when invalid',()=>{
 const rows=[{id:'d',accountId:'a',topic:'旧题',scene:'街坊日常',content:'旧稿'}];
 assert.throws(()=>GenerateWorkspace.save(rows,{...rows[0],content:'x'.repeat(10001)}),/CONTENT_LIMIT/);
 assert.equal(rows[0].content,'旧稿');
 assert.throws(()=>GenerateWorkspace.save(rows,{...rows[0],topic:' '}),/EMPTY_TOPIC/);
 GenerateWorkspace.save(rows,{...rows[0],topic:'新题',content:'改稿'});
 assert.equal(rows.length,1);assert.equal(rows[0].topic,'新题');
});
test('handoff snapshots saved draft and validates account and future local date',()=>{
 const draft={id:'d',accountId:'a',topic:'点餐',scene:'街坊日常',content:'主角：唔该。'};
 const args={draft,accounts:[{id:'a',name:'测试猫'}],time:'2099-12-01T19:00',id:'j',now:new Date('2026-12-01')};
 const job=GenerateWorkspace.handoff(args);assert.equal(job.draftId,'d');assert.equal(job.status,'blocked');assert.equal(job.scheduledAt,'2099-12-01T19:00:00+08:00');
 draft.content='下一版';assert.equal(job.content,'主角：唔该。');assert.equal(job.accountId,'a');
 assert.throws(()=>GenerateWorkspace.handoff({...args,accounts:[]}),/MISSING_ACCOUNT/);
 assert.throws(()=>GenerateWorkspace.handoff({...args,time:'2026-02-30T19:00'}),/INVALID_TIME/);
 assert.throws(()=>GenerateWorkspace.handoff({...args,time:'2020-12-01T19:00'}),/PAST_TIME/);
});
test('templates use scene-specific dialogue and Mandarin gloss, without calling a service',()=>{
 const scenes=['街坊日常','职场冲突','情侣相处','消费纠纷'];
 const contents=scenes.map(scene=>GenerateWorkspace.template({topic:'找零钱',scene,persona:'嘴硬心软'}));
 for(const content of contents){assert.match(content,/普通话释义/);assert.match(content,/嘴硬心软/);assert.match(content,/找零钱/);assert.match(content,/模板初稿/);}
 assert.equal(new Set(contents.map(x=>x.split('【粤语对白】')[1].split('【普通话释义】')[0])).size,4);
});
test('built worker serves the editor dependencies referenced by its HTML',async()=>{
 const {default:worker}=await import('../build/online-worker.mjs');
 const html=await (await worker.fetch(new Request('https://preview.example/ip/index.html'),{})).text();
 assert.ok(html.includes('href="app-bundle.css"')&&html.includes('src="app-bundle.js"'));
 for(const name of ['draft-utils.js','generate-utils.js','generate-workspace.js','generate-workspace.css']){
  const asset=await worker.fetch(new Request(`https://preview.example/ip/${name}`),{});
  assert.equal(asset.status,200);assert.match(asset.headers.get('content-type'),name.endsWith('.css')?/text\/css/:/text\/javascript/);
 }
});
