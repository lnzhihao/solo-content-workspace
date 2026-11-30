import test from 'node:test';
import assert from 'node:assert/strict';
import {LocalRepository} from '../src/data/local-repository.mjs';
import {createApiHandler} from '../src/api.mjs';

test('workspace stores linked account, draft and blocked publish task and detects conflicting edits',async()=>{
  const repo=new LocalRepository();repo.migrate();
  const data={accounts:[{id:'a',name:'街坊猫',platform:'抖音',persona:'热心'}],drafts:[{id:'d',accountId:'a',topic:'点餐',scene:'日常',content:'粤语草稿'}],jobs:[{id:'j',draftId:'d',accountId:'a',topic:'点餐',account:'街坊猫',time:'2026-12-01 19:00'}],resources:[{id:'r',name:'百炼',type:'API'}],notes:[{id:'n',text:'记一条'}],projects:[{id:'p',name:'项目'}],projectItems:[{id:'i',projectId:'p',label:'仓库',value:'地址'}],handoffs:[{id:'h',projectId:'p',title:'交接'}],referencePosts:[]};
  assert.equal(repo.saveWorkspace(data,0),1);const restored=repo.loadWorkspace();
  assert.deepEqual(restored.accounts,data.accounts);assert.deepEqual(restored.drafts,data.drafts);assert.deepEqual(restored.jobs,data.jobs);assert.deepEqual(restored.resources,data.resources);
  assert.deepEqual(restored.projects,data.projects);assert.deepEqual(restored.handoffs,data.handoffs);
  assert.throws(()=>repo.saveWorkspace({...data,projects:[]},1),/INVALID_WORKSPACE/);
  assert.equal(repo.db.prepare('SELECT status FROM publish_jobs WHERE id=?').get('j').status,'blocked');
  assert.throws(()=>repo.saveWorkspace(data,0),/REVISION_CONFLICT/);
  assert.throws(()=>repo.saveWorkspace({...data,accounts:[]},1),/INVALID_WORKSPACE/);
  assert.equal(repo.loadWorkspace().revision,1);assert.equal(repo.loadWorkspace().accounts.length,1);repo.close();
});
test('workspace API returns explicit revision conflict',async()=>{
  const repo=new LocalRepository();repo.migrate();const api=createApiHandler({repository:repo,authenticate:async()=>true});
  const state={accounts:[],drafts:[],jobs:[],resources:[],notes:[],projects:[],projectItems:[],handoffs:[],referencePosts:[]};
  const post=()=>new Request('http://localhost/api/workspace',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({revision:0,state})});
  assert.equal((await api(post())).status,200);const stale=await api(post());assert.equal(stale.status,409);assert.equal((await stale.json()).error,'REVISION_CONFLICT');repo.close();
});
