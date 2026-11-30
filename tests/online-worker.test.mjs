import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=(await readFile(new URL('../src/server/worker-template.mjs',import.meta.url),'utf8')).replace('__ASSET_MAP__','{}');
const worker=(await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)).default;
function fakeDB(records=new Map()){return {prepare(sql){let args=[];return {bind(...v){args=v;return this;},async first(){return records.get(args[0])||null;},async run(){if(sql.startsWith('CREATE'))return {meta:{changes:0}};if(sql.startsWith('INSERT')){if(records.has(args[0]))return {meta:{changes:0}};records.set(args[0],{revision:1,state_json:args[1]});return {meta:{changes:1}};}if(sql.startsWith('UPDATE')){const r=records.get(args[1]);if(!r||r.revision!==args[2])return {meta:{changes:0}};records.set(args[1],{revision:r.revision+1,state_json:args[0]});return {meta:{changes:1}};}throw Error('unexpected query');}}}};}
const id='12345678-1234-4123-8123-123456789abc';
test('online workspace is isolated, optimistic and does not expose model providers',async()=>{
  const env={DB:fakeDB()},url='https://preview.example/api/workspace',state={accounts:[],drafts:[],jobs:[],resources:[],notes:[],projects:[],projectItems:[],handoffs:[],referencePosts:[]};
  const get=()=>new Request(url,{headers:{'x-workspace-id':id}});
  const post=(revision,origin='https://preview.example')=>new Request(url,{method:'POST',headers:{'x-workspace-id':id,'content-type':'application/json',origin},body:JSON.stringify({revision,state})});
  assert.equal((await worker.fetch(new Request(url),env)).status,401);
  assert.equal((await worker.fetch(post(0,'https://evil.example'),env)).status,401);
  assert.equal((await worker.fetch(post(0),env)).status,200);
  assert.equal((await worker.fetch(post(0),env)).status,409);
  assert.equal((await (await worker.fetch(get(),env)).json()).revision,1);
  const unavailable=await worker.fetch(new Request('https://preview.example/api/generate',{method:'POST',headers:{'x-workspace-id':id,origin:'https://preview.example'}}),env);assert.equal(unavailable.status,503);
});
test('future trusted identity endpoint states that provider is not configured',async()=>{
  const response=await worker.fetch(new Request('https://preview.example/api/v2/identity'),{DB:fakeDB()});
  assert.equal(response.status,503);assert.equal((await response.json()).error,'IDENTITY_NOT_CONFIGURED');
});
test('project handoffs persist and reject old clients and orphan records',async()=>{
  const env={DB:fakeDB()},url='https://preview.example/api/workspace';
  const state={accounts:[],drafts:[],jobs:[],resources:[],notes:[],projects:[{id:'p',name:'项目'}],projectItems:[{id:'i',projectId:'p',label:'仓库',value:'https://example.com'}],handoffs:[{id:'h',projectId:'p',title:'交接'}],referencePosts:[]};
  const post=(revision,data)=>new Request(url,{method:'POST',headers:{'x-workspace-id':id,'content-type':'application/json',origin:'https://preview.example'},body:JSON.stringify({revision,state:data})});
  assert.equal((await worker.fetch(post(0,state),env)).status,200);
  assert.equal((await worker.fetch(post(1,{accounts:[],drafts:[],jobs:[],resources:[],notes:[]}),env)).status,400);
  assert.equal((await worker.fetch(post(1,{...state,handoffs:[{id:'h',projectId:'missing',title:'交接'}]}),env)).status,400);
  const saved=await (await worker.fetch(new Request(url,{headers:{'x-workspace-id':id}}),env)).json();
  assert.equal(saved.handoffs[0].title,'交接');assert.equal(saved.revision,1);
});
test('legacy snapshots get empty new groups without rewriting original on read',async()=>{
  const old={accounts:[],drafts:[],jobs:[],resources:[],notes:[{id:'n',text:'old'}]},raw=JSON.stringify(old),records=new Map([[id,{revision:3,state_json:raw}]]);
  const response=await worker.fetch(new Request('https://preview.example/api/workspace',{headers:{'x-workspace-id':id}}),{DB:fakeDB(records)});const state=await response.json();
  assert.deepEqual(state.projects,[]);assert.deepEqual(state.handoffs,[]);assert.deepEqual(state.referencePosts,[]);assert.deepEqual(state.notes,old.notes);assert.equal(records.get(id).state_json,raw);
});
test('reference posts persist while rejecting negative metrics',async()=>{
 const env={DB:fakeDB()},url='https://preview.example/api/workspace',state={accounts:[],drafts:[],jobs:[],resources:[],notes:[],projects:[],projectItems:[],handoffs:[],referencePosts:[{id:'post',title:'素材',sourceUrl:'https://example.com/post',likes:120,comments:8,shares:2}]};
 const post=(revision,data)=>new Request(url,{method:'POST',headers:{'x-workspace-id':id,'content-type':'application/json',origin:'https://preview.example'},body:JSON.stringify({revision,state:data})});
 assert.equal((await worker.fetch(post(0,state),env)).status,200);
 const saved=await (await worker.fetch(new Request(url,{headers:{'x-workspace-id':id}}),env)).json();assert.deepEqual(saved.referencePosts,state.referencePosts);
 const {referencePosts,...oldClientState}=state;assert.equal((await worker.fetch(post(1,oldClientState),env)).status,400);
 assert.equal((await worker.fetch(post(1,{...state,referencePosts:[{...state.referencePosts[0],likes:-1}]}),env)).status,400);
});
