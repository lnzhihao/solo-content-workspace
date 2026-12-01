import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
const source=(await readFile(new URL('../src/server/worker-template.mjs',import.meta.url),'utf8')).replace('__ASSET_MAP__','{}');
const worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
const site='https://solo-content-workspace.duibiao-ads.workers.dev', prefix='/api/distribution/douyin', desk=crypto.randomUUID(),other=crypto.randomUUID();
function environment() {
  const sqlite=new DatabaseSync(':memory:');
  const db={prepare(sql){
    const statement=()=>sqlite.prepare(sql);let args=[];
    return {bind(...v){args=v;return this;},first:()=>statement().get(...args),all:()=>({results:statement().all(...args)}),run:()=>({meta:statement().run(...args)})};
  },async batch(stmts){sqlite.exec('BEGIN');try{const out=stmts.map(s=>s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
  return {sqlite,env:{DB:db,DOUYIN_CLIENT_KEY:'test-key',DOUYIN_CLIENT_SECRET:'test-secret',DISTRIBUTION_ENCRYPTION_KEY:Buffer.alloc(32,42).toString('base64')}};
}
function call(env,path,{method='GET',body,workspace=desk,headers={},origin=site,host=site}={}) {
  return worker.fetch(new Request(host+prefix+path,{method,headers:{origin,'x-workspace-id':workspace,...headers},body}),env);
}
const json=(data)=>Response.json({data:{error_code:0,...data}});
function video(title='标题') {
  const form=new FormData();form.set('title',title);form.set('description','中文正文');form.set('tags','咖啡 #摄影');
  form.set('video',new Blob([new Uint8Array([0,0,0,24]),'ftypisom000000'],{type:'video/mp4'}),'clip.mp4');
  return form;
}
async function auth(env) {
  const begin=await (await call(env,'/authorize',{method:'POST'})).json();
  const auth=new URL(begin.url);
  assert.equal(auth.origin,'https://open.douyin.com');assert.equal(auth.searchParams.get('scope'),'video.create.bind');
  const callback=auth.searchParams.get('redirect_uri')+'?code=test-code&state='+auth.searchParams.get('state')+'&unwanted=drop';
  const redirect=await worker.fetch(new Request(callback),env);
  assert.equal(redirect.status,302);assert.equal(redirect.headers.get('referrer-policy'),'no-referrer');
  const next=new URL(redirect.headers.get('location'));assert.equal(next.origin,site);assert.ok(!next.searchParams.has('unwanted'));
  const html=await (await worker.fetch(new Request(next),env)).text();
  const receipt=html.match(/receipt:"([a-f\d-]+)"/)?.[1];
  assert.ok(receipt,html);assert.ok(!html.includes('test-access'));return {receipt,next};
}
test('unconfigured site serves status; anonymous, other origin, and non-exact callback requests are isolated',async t=>{
  const {env}=environment();delete env.DOUYIN_CLIENT_SECRET;
  assert.deepEqual(await (await call(env,'/status')).json(),{configured:false,bound:false,maxBytes:12582912,records:[]});
  assert.equal((await call(env,'/authorize',{method:'POST'})).status,503);
  assert.equal((await call(env,'/authorize',{method:'POST',origin:'https://outside.example'})).status,401);
  assert.equal((await call(env,'/status',{workspace:''})).status,401);
  t.mock.method(globalThis,'fetch',async req=>Response.json({url:req.url}));
  const passthrough=await call(env,'/callback-legacy?q=1',{host:'https://suishouji.wang'});
  assert.equal((await passthrough.json()).url,'https://suishouji.duibiao-ads.workers.dev'+prefix+'/callback-legacy?q=1');
});
test('OAuth receipt requires originating workspace; grants encrypted, callbacks and confirmation single-use',async t=>{
  const {env,sqlite}=environment();
  let exchanges=0;t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://open.douyin.com/oauth/access_token/');assert.equal(options.body.get('client_secret'),'test-secret');exchanges++;
    return json({access_token:'test-access',expires_in:1000,open_id:'a-user',scope:'video.create.bind'});
  });
  const {receipt,next}=await auth(env);
  assert.equal((await (await call(env,'/status')).json()).bound,false);
  assert.ok(!(await (await worker.fetch(new Request(next),env)).text()).includes('postMessage'));assert.equal(exchanges,1);
  const confirm=workspace=>call(env,'/confirm',{method:'POST',workspace,body:JSON.stringify({receipt})});
  assert.equal((await confirm(other)).status,409);assert.equal((await confirm(desk)).status,200);assert.equal((await confirm(desk)).status,409);
  const stored=sqlite.prepare('SELECT cipher FROM dy_grants').get().cipher;assert.ok(!stored.includes('test-access'));
  assert.equal((await (await call(env,'/status',{workspace:other})).json()).bound,false);
  assert.equal((await (await call(env,'/status')).json()).bound,true);
  assert.equal((await call(env,'/disconnect',{method:'POST'})).status,200);assert.equal((await (await call(env,'/status')).json()).bound,false);
});
test('publish uploads MP4, authorizes only its account, returns keyed receipts, never repeats unknown outcomes',async t=>{
  const {env}=environment();let uploads=0,creates=0,loseResponse=false;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url.endsWith('/oauth/access_token/'))return json({access_token:'test-access',expires_in:1000,open_id:'linked-user',scope:'video.create.bind'});
    assert.equal(new URL(url).searchParams.get('open_id'),'linked-user');assert.equal(options.headers['access-token'],'test-access');
    if(url.includes('upload_video')){uploads++;assert.equal(options.body.get('video').type,'video/mp4');return json({video:{video_id:'upload'}});}
    assert.equal(JSON.parse(options.body).text,'标题\n中文正文\n#咖啡 #摄影');creates++;if(loseResponse)throw Error('network');
    return json({item_id:'official-receipt'});
  });
  const {receipt}=await auth(env);await call(env,'/confirm',{method:'POST',body:JSON.stringify({receipt})});
  const publish=(id,workspace=desk,title='标题')=>call(env,'/publish',{method:'POST',workspace,headers:{'x-idempotency-key':id},body:video(title)});
  const id=crypto.randomUUID();assert.equal((await publish(id,other)).status,409);
  const both=await Promise.all([publish(id),publish(id)]);
  assert.deepEqual(both.map(r=>r.status),[200,200]);assert.equal(uploads,1);assert.equal(creates,1);
  assert.equal((await (await publish(id)).json()).record.itemId,'official-receipt');
  assert.equal((await publish(id,desk,'标题变更')).status,409);
  const ambiguous=crypto.randomUUID();loseResponse=true;
  assert.equal((await (await publish(ambiguous)).json()).record.status,'unknown');assert.equal((await (await publish(ambiguous)).json()).record.status,'unknown');
  assert.equal(creates,2);assert.equal((await (await call(env,'/status')).json()).records.length,2);
  assert.deepEqual((await (await call(env,'/status',{workspace:other})).json()).records,[]);
});
test('status retries after initialization failure and caches completed D1 setup',async()=>{
  const {env}=environment();const batch=env.DB.batch.bind(env.DB);let calls=0;
  env.DB.batch=async statements=>{if(++calls===1)throw Error('busy');return batch(statements);};
  assert.equal((await call(env,'/status')).status,503);
  for(let i=0;i<5;i++)assert.equal((await call(env,'/status')).status,200);
  assert.equal(calls,2);
});
