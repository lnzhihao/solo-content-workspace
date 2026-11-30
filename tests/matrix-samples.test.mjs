import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import '../suishouji-preview/ip/matrix-core.js';

test('public samples preserve provenance and exclude credential query parameters',async()=>{
  const source=await readFile(new URL('../suishouji-preview/ip/matrix-samples.js',import.meta.url),'utf8');
  const batches=runInNewContext(source+'\nMatrixSamples');
  assert.equal(batches.length,5);
  const rows=batches.flatMap(batch=>batch.items.map(item=>({...item,platform:batch.platform,batchId:batch.id,observedAt:batch.observedAt})));
  assert.equal(rows.length,82);
  assert.equal(MatrixCore.dedupe(rows).length,76);
  for(const row of rows){
    assert.ok(row.id&&row.observedAt&&row.batchId);
    const url=new URL(row.url);assert.ok(['www.douyin.com','www.xiaohongshu.com'].includes(url.hostname));
    assert.equal(url.search,'');
  }
});
