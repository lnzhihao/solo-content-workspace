import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const script=await readFile(new URL('../suishouji-preview/ip/route-host.js',import.meta.url),'utf8');
function fixture(hash='') {
  const location=new URL('https://app.example/?one=1'+hash), window=new EventTarget(), frame=new EventTarget();
  const records=[], commands=[];
  const history={
    state:null,
    pushState(state,_,url){this.state=state;location.href=new URL(url,location);records.push(location.hash);},
    replaceState(state,_,url){this.state=state;location.href=new URL(url,location);},
    back(){records.push('back');}
  };
  frame.hasAttribute=()=>true;
  frame.contentWindow={postMessage(message){commands.push(message);}};
  const create=runInNewContext(script+'\ncreateWorkspaceNavigation',{window,location,history,URL,URLSearchParams});
  const nav=create({frame,origin:'https://worker.example',views:new Set(['overview','distribution','workbench','skills']),display(){},
    legacy:view=>view==='schedule',displayLegacy(){history.replaceState(null,'','#home');}});
  const report=(view,tab,revision)=>window.dispatchEvent(Object.assign(new Event('message'),{source:frame.contentWindow,origin:'https://worker.example',data:{type:'workspace:view-changed',view,tab,revision}}));
  return {nav,location,records,commands,report,history};
}
test('shortcut and sidebar share one history; stale replies and repeated selections add no stops',()=>{
  const f=fixture();f.nav.open('workbench');const stale=f.commands.at(-1).revision;
  f.nav.open('distribution','drafts');const current=f.commands.at(-1).revision;
  f.report('workbench','',stale);f.report('distribution','drafts',current);
  f.report('distribution','schedule',current);f.report('distribution','schedule',current);
  assert.deepEqual(f.records,['#workbench','#distribution/drafts','#distribution/schedule']);
  assert.equal(f.location.search,'?one=1');
});
test('direct-link back falls back to the section and then its workspace',()=>{
  const f=fixture('#distribution/receipts');assert.equal(f.commands.at(-1).tab,'receipts');
  f.nav.back();assert.equal(f.location.hash,'#distribution');
  f.nav.back();assert.equal(f.location.hash,'#workbench');
});
test('the legacy date page retains the caller in browser history',()=>{
  const f=fixture('#workbench');f.nav.open('schedule');assert.equal(f.location.hash,'#schedule');
  assert.equal(f.history.state.workspacePrevious,'#workbench');f.nav.back();assert.equal(f.records.at(-1),'back');
});

test('old agent links open the matching entry in the unified catalog', () => {
  for (const [old, tab] of [['#agents','workflows'], ['#agents/item-dispatch','workflow-dispatch'], ['#skills/item-scys-design','item-scys-design']]) {
    const f = fixture(old);
    assert.equal(f.location.hash, '#skills/'+tab);
    assert.equal(f.commands.at(-1).tab, tab);
    assert.deepEqual(f.records, []);
  }
});
