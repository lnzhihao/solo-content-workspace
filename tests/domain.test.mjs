import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDouyinPosts} from '../src/domain/collection.mjs';
import {compareLikes} from '../src/domain/analysis.mjs';

test('one page is deduplicated and unsupported view counts remain unknown',()=>{
  const post={id:'123',url:'https://www.douyin.com/video/123?secret=ignore',text:'内容',view_count:0,like_count:10};
  const result=normalizeDouyinPosts({results:[post,post],next_page_token:'next'});
  assert.equal(result.items.length,1);assert.equal(result.items[0].metrics.views,null);assert.equal(result.items[0].metrics.likes,10);assert.equal(result.items[0].sourceUrl,'https://www.douyin.com/video/123');assert.equal(result.nextPageToken,'next');
});
test('invalid input is rejected and external URLs are not used as post links',()=>{
  assert.throws(()=>normalizeDouyinPosts({}));assert.equal(normalizeDouyinPosts({results:[{id:'1',url:'https://example.com/video/1'}]}).items.length,0);
});
test('relative likes require five posts and a non-zero median',()=>{
  const p=n=>({metrics:{likes:n}});assert.equal(compareLikes(p(20),[p(1)]).ratio,null);
  const result=compareLikes(p(20),[p(1),p(5),p(10),p(20),p(100)]);assert.equal(result.baseline,10);assert.equal(result.ratio,2);
  assert.equal(compareLikes(p(1),[p(0),p(0),p(0),p(0),p(0)]).ratio,null);
});
