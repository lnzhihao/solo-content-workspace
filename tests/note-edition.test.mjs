import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import worker from '../build/online-worker.mjs';

const load = file => readFile(new URL('../suishouji-preview/ip/'+file,import.meta.url),'utf8');

test('each published note has a unique title, a work in the board and its own cover',async()=>{
  const data=await worker.fetch(new Request('https://example.test/ip/notes-batch.json'),{});
  const notes=await data.json();
  const context={};
  for(const name of ['matrix-samples.js','edition-references.js'])runInNewContext(await load(name),context);
  const works=context.MatrixSamples.flatMap(batch=>batch.items);
  assert.equal(notes.length,50);
  assert.equal(new Set(notes.map(n=>n.title)).size,50);
  for(const [index,note] of notes.entries()){
    assert.equal(note.id,index+1);
    assert.ok(works.some(x=>x.url===note.benchmark.url&&x.title===note.benchmark.title));
    assert.ok(note.tags.length&&note.body&&note.benchmark.structure&&note.benchmark.adaptation);
    const cover=await worker.fetch(new Request('https://example.test/ip/note-covers/'+note.id+'.webp'),{});
    assert.equal(cover.headers.get('content-type'),'image/webp');
    const bytes=Buffer.from(await cover.arrayBuffer());
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
  }
});

test('an import validates the whole batch before persisting and deduplicates repeated notes',async()=>{
  const data=new Map();
  const context={NoteEdition:[],URL,localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}};
  runInNewContext(await load('edition-store.js'),context);
  const notes=await (await worker.fetch(new Request('https://example.test/ip/notes-batch.json'),{})).json();
  const store=context.EditionStore;
  assert.equal(store.ingest(notes.slice(0,1)).added,1);
  assert.throws(()=>store.ingest([notes[1],{...notes[0],body:'conflicting content'}]));
  assert.equal(store.all().length,1);
  assert.equal(store.ingest(notes).added,49);
  assert.equal(store.ingest(notes).skipped,50);
});
