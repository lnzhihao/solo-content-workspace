import test from 'node:test';
import assert from 'node:assert/strict';
import '../suishouji-preview/ip/note-utils.js';
const rows=[
 {id:'old',text:'旧记录',createdAt:'2026-11-01'},
 {id:'a',text:'剧情讨论',kind:'工作',tags:['剧情','粤语'],updatedAt:'2026-12-01'},
 {id:'b',text:'买菜',kind:'生活',tags:['剧情'],createdAt:'2026-11-30'},
 {id:'c',text:'联系客户',kind:'待办',tags:[],createdAt:'2026-11-29'},
];
test('category and exact tag combine with search, and legacy notes remain visible',()=>{
 assert.deepEqual(NoteSearch.selectNotes(rows,{kind:'灵感'}).map(x=>x.id),['old']);
 assert.deepEqual(NoteSearch.selectNotes(rows,{kind:'工作',tag:'剧情',query:'粤语'}).map(x=>x.id),['a']);
 assert.deepEqual(NoteSearch.selectNotes(rows,{tag:'剧'}),[]);
 assert.equal(NoteSearch.selectNotes(rows,{kind:'待办'}).length,1);
});
test('timeline sort is stable and never mutates storage order or fields',()=>{
 const original=structuredClone(rows);
 assert.deepEqual(NoteSearch.selectNotes(rows,{}).map(x=>x.id),['a','b','c','old']);
 assert.deepEqual(NoteSearch.selectNotes(rows,{sort:'oldest'}).map(x=>x.id),['old','c','b','a']);
 assert.deepEqual(rows,original);
});
test('tag counts ignore duplicate tags in a record and accept legacy shapes',()=>{
 assert.deepEqual(NoteSearch.tagCounts([...rows,{id:'d',text:'test',tags:['粤语','粤语']}]),[['剧情',2],['粤语',2]]);
 assert.equal(NoteSearch.selectNotes([{text:'x',tags:null}],{}).length,1);
});

test('oldest uses creation time while newest uses last edit',()=>{
 const records=[{id:'early',text:'a',createdAt:'2026-01-01',updatedAt:'2026-12-01'}, {id:'late',text:'b',createdAt:'2026-11-01',updatedAt:'2026-11-01'}];
 assert.equal(NoteSearch.selectNotes(records,{sort:'oldest'})[0].id,'early');
 assert.equal(NoteSearch.selectNotes(records,{sort:'newest'})[0].id,'early');
});
