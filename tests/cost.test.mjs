import test from 'node:test';
import assert from 'node:assert/strict';
import {costMicros,totalCosts} from '../src/domain/cost.mjs';

test('computes per-unit cost without mixing failed charged and free calls',()=>{
  assert.equal(costMicros({quantity:1000,priceMicros:2000000,perUnits:1000000,charged:true}),2000);
  assert.equal(costMicros({quantity:1,priceMicros:1,perUnits:1000000,charged:true}),1);
  assert.equal(costMicros({quantity:1000,priceMicros:2000000,perUnits:1000000,charged:false}),0);
  assert.deepEqual(totalCosts([{currency:'CNY',amountMicros:2000,charged:true},{currency:'CNY',amountMicros:500,charged:true},{currency:'USD',amountMicros:10,charged:true},{currency:'CNY',amountMicros:999,charged:false}]),{CNY:2500,USD:10});
  assert.throws(()=>costMicros({quantity:1,priceMicros:1,perUnits:0,charged:true}));
});
