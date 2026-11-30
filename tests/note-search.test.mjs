import test from 'node:test';
import assert from 'node:assert/strict';
import '../suishouji-preview/ip/note-utils.js';
const {parseTags,findNotes}=globalThis.NoteSearch;
test('tags normalize separators and remove duplicates',()=>{assert.deepEqual(parseTags('灵感,剧情，灵感 #粤语'),['灵感','剧情','粤语']);});
test('search uses text, tags and category without losing old untagged records',()=>{
 const rows=[{id:'a',text:'今天讨论剧情',kind:'工作'},{id:'b',text:'茶餐厅',kind:'灵感',tags:['粤语','剧情']}];
 assert.deepEqual(findNotes(rows,'剧情').map(x=>x.id),['a','b']);
 assert.deepEqual(findNotes(rows,'粤语').map(x=>x.id),['b']);
 assert.deepEqual(findNotes(rows,'工作').map(x=>x.id),['a']);
 assert.equal(findNotes(rows,'').length,2);
});
