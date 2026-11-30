import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchDouyinPosts, generateScript, ProviderError} from '../src/providers.mjs';

test('missing credentials stop before any paid request', async () => {
  let called = false;
  await assert.rejects(fetchDouyinPosts({apiKey:'',userId:'abc',fetcher:async()=>{called=true;}}), e=>e instanceof ProviderError && e.code==='NOT_CONFIGURED');
  assert.equal(called, false);
});
test('EveryInfra request uses documented action and one-page parameters', async () => {
  let observed;
  const result=await fetchDouyinPosts({apiKey:'test-key',userId:'MS4w_test-id',pageToken:'',fetcher:async(url,options)=>{observed={url,options};return {ok:true,json:async()=>({results:[]})};}});
  assert.equal(observed.url,'https://api.everyinfra.com/api/v1/social');
  assert.deepEqual(JSON.parse(observed.options.body),{platform:'douyin',action:'user_posts',params:{user_id:'MS4w_test-id',page_token:''}});
  assert.deepEqual(result,{results:[]});
});
test('nickname is rejected before a paid data request', async () => {
  let called=false;
  await assert.rejects(fetchDouyinPosts({apiKey:'test-key',userId:'虾薯哩',fetcher:async()=>{called=true;}}),e=>e.code==='INVALID_INPUT');
  assert.equal(called,false);
});
test('Qwen returns text and usage; key stays out of returned result', async () => {
  let observed;
  const result=await generateScript({apiKey:'test-key',prompt:'测试',fetcher:async(url,options)=>{observed={url,options};return {ok:true,json:async()=>({choices:[{message:{content:'剧情草稿'}}],usage:{total_tokens:10}})};}});
  assert.match(observed.url,/compatible-mode\/v1\/chat\/completions$/);
  assert.equal(JSON.parse(observed.options.body).messages[1].content,'测试');
  assert.deepEqual(result,{content:'剧情草稿',model:'qwen3.7-plus',usage:{total_tokens:10}});
  assert.equal(JSON.stringify(result).includes('test-key'),false);
});
test('upstream error hides provider body and credentials', async () => {
  await assert.rejects(generateScript({apiKey:'test-key',prompt:'测试',fetcher:async()=>({ok:false,status:401})}),e=>e.code==='UPSTREAM_ERROR'&&e.status===401&&!e.message.includes('test-key'));
});
