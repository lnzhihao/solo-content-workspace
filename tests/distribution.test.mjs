import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const context={URL};vm.createContext(context);
vm.runInContext(await readFile(new URL('../suishouji-preview/ip/distribution-utils.js',import.meta.url),'utf8'),context);
const {validateSchedule,validateReceipt}=context.DistributionUtils;
const now=Date.parse('2026-12-01T00:00:00+08:00');
test('reject missing links, invalid dates and past dates',()=>{
 for(const time of ['2026-02-30T19:00','2026-11-30T19:00','bad'])assert.throws(()=>validateSchedule({draftId:'d',accountId:'a',time},{drafts:[{id:'d'}],accounts:[{id:'a'}],jobs:[]},now));
 assert.throws(()=>validateSchedule({draftId:'gone',accountId:'a',time:'2026-12-02T19:00'},{drafts:[],accounts:[{id:'a'}],jobs:[]},now));
});
test('schedule uses Shanghai time and blocks duplicate active assignments',()=>{
 const state={drafts:[{id:'d',topic:'test'}],accounts:[{id:'a',name:'test',platform:'抖音'}],jobs:[]};
 const job=validateSchedule({draftId:'d',accountId:'a',time:'2026-12-02T19:00'},state,now);
 assert.equal(job.time,'2026-12-02T19:00');assert.equal(job.scheduledAt,'2026-12-02T19:00:00+08:00');
 state.jobs.push({...job,id:'j'});
 assert.throws(()=>validateSchedule({draftId:'d',accountId:'a',time:'2026-12-03T19:00'},state,now));
 assert.doesNotThrow(()=>validateSchedule({id:'j',draftId:'d',accountId:'a',time:'2026-12-03T19:00'},state,now));
 state.jobs[0].receipt={status:'published'};
 assert.throws(()=>validateSchedule({id:'j',draftId:'d',accountId:'a',time:'2026-12-03T19:00'},state,now));
});
test('manual receipts require valid public links for published status',()=>{
 assert.throws(()=>validateReceipt({status:'published',url:'javascript:alert(1)'}));
 assert.throws(()=>validateReceipt({status:'published',url:''}));
 assert.equal(validateReceipt({status:'published',url:'https://example.com/work',note:'人工核对'}).source,'manual');
 assert.throws(()=>validateReceipt({status:'unknown'}));
});
