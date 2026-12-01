import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const uiPath = '../suishouji-preview/ip/';
const source = await readFile(new URL(uiPath+'matrix-connection.js', import.meta.url), 'utf8');
const load = fetch => vm.runInNewContext(source+'; DouyinPublish', {fetch, URL});

test('official authorization is tied to HTTPS Douyin and the callback to the opening window', () => {
  const api = load(), origin = 'https://suishouji.wang', popup = {};
  assert.equal(api.officialAuthorization('https://open.douyin.com/platform/oauth/connect'), 'https://open.douyin.com/platform/oauth/connect');
  for (const url of ['https://open.douyin.com.example.test','https://www.douyin.com','http://open.douyin.com','https://user@open.douyin.com','/url']) assert.throws(() => api.officialAuthorization(url));
  const event = {origin, source:popup, data:{type:'douyin:authorization', receipt:'receipt'}};
  assert.equal(api.callbackReceipt(event,popup,origin),'receipt');
  assert.equal(api.callbackReceipt({...event,source:{}},popup,origin),'');
  assert.equal(api.callbackReceipt({...event,origin:'https://untrusted.test'},popup,origin),'');
  assert.equal(api.callbackReceipt({...event,data:{type:'stale',receipt:'bad'}},popup,origin),'');
});

test('Chinese copy preserves the title and body, with normalized and deduplicated topics', () => {
  const api = load();
  assert.equal(api.tags('＃成都，咖啡 #成都 、 手冲'),'#成都 #咖啡 #手冲');
  assert.equal(api.caption(' 早安 ',' 现磨咖啡 ','#早餐，早安'),'早安\n现磨咖啡\n#早餐 #早安');
  assert.equal(api.caption('标题','',''),'标题');
});

test('direct upload validates the MP4 extension, type, exact byte limit and nonempty data', () => {
  const api = load(), file = {name:'新作品.MP4',size:api.maxBytes,type:'video/mp4'};
  assert.equal(api.videoError(file),'');
  assert.equal(api.videoError({...file,type:''}),'');
  for (const item of [null,{...file,size:0},{...file,size:file.size+1},{...file,name:'x.mov'},{...file,type:'application/pdf'}]) assert.ok(api.videoError(item));
});

test('distribution requests stay on the workspace origin and preserve the upload protocol', async () => {
  const calls = [], body = new FormData(); body.set('title','标题');
  const api = load(async (url,init) => {calls.push({url,init});return Response.json({record:{id:'1'}});});
  const headers = {'X-Idempotency-Key':'44f36ba7-d76f-4d59-93bb-c19cddded7de'};
  assert.equal((await api.request('publish',{method:'POST',headers,body})).record.id,'1');
  assert.equal(calls[0].url,'/api/distribution/douyin/publish');
  assert.equal(calls[0].init.credentials,'same-origin'); assert.equal(calls[0].init.headers,headers); assert.equal(calls[0].init.body,body);
  const rejected = load(async()=>Response.json({error:'api_code',message:'抖音授权已过期'},{status:401}));
  await assert.rejects(rejected.request('publish'),/抖音授权已过期/);
});
