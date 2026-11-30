import test from 'node:test';
import assert from 'node:assert/strict';
import {LocalRepository} from '../src/data/local-repository.mjs';
import {collectPage} from '../src/domain/collect-service.mjs';

test('two imports preserve raw snapshots, deduplicate posts, and record failure',async()=>{
  const repo=new LocalRepository();repo.migrate();repo.migrate();
  const response={results:[{id:'123',url:'https://www.douyin.com/video/123',text:'事实',like_count:23,view_count:0}],next_page_token:'next'};
  const result=await collectPage({repo,fetchPage:async()=>response,userId:'MS4w_test'});
  assert.equal(result.count,1);assert.equal(result.nextPageToken,'next');
  await collectPage({repo,fetchPage:async()=>response,userId:'MS4w_test'});
  assert.equal(repo.listPosts().length,1);
  assert.equal(repo.db.prepare('SELECT count(*) AS n FROM source_snapshots').get().n,2);
  assert.equal(repo.db.prepare('SELECT views FROM metric_snapshots LIMIT 1').get().views,null);
  await assert.rejects(collectPage({repo,fetchPage:async()=>{throw new Error('offline');},userId:'MS4w_test'}));
  assert.equal(repo.db.prepare("SELECT count(*) AS n FROM collection_runs WHERE status='failed'").get().n,1);
  repo.close();
});
