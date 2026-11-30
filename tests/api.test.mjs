import test from 'node:test';
import assert from 'node:assert/strict';
import {createApiHandler} from '../src/api.mjs';
import {LocalRepository} from '../src/data/local-repository.mjs';

const req=(path,body)=>new Request(`http://localhost${path}`,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
test('unconfigured authentication blocks paid routes before upstream calls',async()=>{
  let calls=0;const api=createApiHandler({env:{EVERYINFRA_API_KEY:'test-key'},fetcher:async()=>{calls++;}});
  assert.equal((await api(req('/api/collect/user-posts',{userId:'MS4w_abc'}))).status,401);assert.equal(calls,0);
});
test('status reports configuration without secrets',async()=>{
  const api=createApiHandler({authenticate:async()=>true,env:{EVERYINFRA_API_KEY:'test-key'}});
  const response=await api(req('/api/status'));const text=await response.text();assert.deepEqual(JSON.parse(text),{everyinfra:true,bailian:false});assert.equal(text.includes('test-key'),false);
});
test('invalid user ID and missing model key give clear configuration errors without network calls',async()=>{
  let calls=0;const repository=new LocalRepository();repository.migrate();const api=createApiHandler({authenticate:async()=>true,env:{EVERYINFRA_API_KEY:'test-key'},repository,fetcher:async()=>{calls++;}});
  assert.equal((await api(req('/api/collect/user-posts',{userId:'昵称'}))).status,400);
  assert.equal((await api(req('/api/generate',{prompt:'写一篇'}))).status,503);
  assert.equal(calls,0);repository.close();
});
test('authenticated generation uses server secret without returning it',async()=>{
  const api=createApiHandler({authenticate:async()=>true,env:{DASHSCOPE_API_KEY:'test-key'},fetcher:async()=>({ok:true,json:async()=>({choices:[{message:{content:'粤语草稿'}}]})})});
  const response=await api(req('/api/generate',{prompt:'写一篇'}));const text=await response.text();assert.equal(response.status,200);assert.match(text,/粤语草稿/);assert.equal(text.includes('test-key'),false);
});
test('authenticated capture persists source and returns normalized data',async()=>{
  const repository=new LocalRepository();repository.migrate();
  const api=createApiHandler({authenticate:async()=>true,env:{EVERYINFRA_API_KEY:'test-key'},repository,fetcher:async()=>({ok:true,json:async()=>({results:[{id:'123',url:'https://www.douyin.com/video/123',text:'标题',like_count:6}]})})});
  const res=await api(req('/api/collect/user-posts',{userId:'MS4w_example'}));const data=await res.json();assert.equal(res.status,200);assert.equal(data.results[0].like_count,6);assert.equal(repository.listPosts().length,1);repository.close();
});
