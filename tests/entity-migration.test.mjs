import test from 'node:test';
import assert from 'node:assert/strict';
import {EntityMigration} from '../src/data/entity-migration.mjs';
import {createEntityApi} from '../src/security/entity-api.mjs';
import {EntityWorkspace} from '../src/data/entity-workspace.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

function setup(){
  const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
  for(const f of ['0006_tenancy_design.sql','0007_entity_foundation.sql','0009_entity_project_handoffs.sql','0010_manual_references.sql'])db.exec(readFileSync(new URL(`../migrations/${f}`,import.meta.url),'utf8'));
  db.exec('CREATE TABLE prototype_workspaces(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, state_json TEXT NOT NULL)');
  db.prepare('INSERT INTO organizations(id,name) VALUES(?,?)').run('org','个人');
  db.prepare('INSERT INTO workspaces(id,organization_id,name) VALUES(?,?,?)').run('work','org','我的工作区');
  db.prepare('INSERT INTO principals(id,identity_provider,external_subject) VALUES(?,?,?)').run('admin','test','verified-admin');
  db.prepare('INSERT INTO workspace_memberships(workspace_id,principal_id,role,status) VALUES(?,?,?,?)').run('work','admin','owner','active');
  return db;
}
const source='c56a4180-65aa-42ec-a945-5fd21dec0538';
const snapshot={accounts:[{id:'a',name:'街坊猫',platform:'抖音',persona:'热心'}],drafts:[{id:'d',accountId:'a',topic:'点餐',scene:'日常',content:'粤语对白'}],jobs:[{id:'j',draftId:'d',accountId:'a',topic:'点餐',account:'街坊猫',time:'2026-12-01 19:00'}],resources:[{id:'r',name:'百炼',type:'API'}],notes:[{id:'n',text:'记一条'}]};
const put=(db,data=snapshot,rev=4)=>db.prepare('INSERT INTO prototype_workspaces(id,revision,state_json) VALUES(?,?,?)').run(source,rev,JSON.stringify(data));

test('preview is read-only; import preserves source and exact backup; repeat is idempotent',()=>{
  const db=setup();put(db);const svc=new EntityMigration(db),preview=svc.preview({principalId:'admin',workspaceId:'work',sourceId:source});
  assert.equal(preview.revision,4);assert.deepEqual(preview.counts,{accounts:1,drafts:1,jobs:1,resources:1,notes:1,projects:0,projectItems:0,handoffs:0,referencePosts:0});assert.equal(JSON.stringify(preview).includes('粤语对白'),false);
  assert.equal(db.prepare('SELECT count(*) AS n FROM entity_accounts').get().n,0);
  const input={principalId:'admin',workspaceId:'work',sourceId:source,revision:preview.revision,digest:preview.digest};
  assert.equal(svc.commit(input).status,'imported');assert.equal(svc.commit(input).status,'already_imported');
  assert.equal(db.prepare('SELECT count(*) AS n FROM entity_drafts').get().n,1);
  assert.equal(db.prepare('SELECT state_json FROM prototype_workspaces WHERE id=?').get(source).state_json,JSON.stringify(snapshot));
  assert.equal(db.prepare('SELECT snapshot_json FROM entity_imports').get().snapshot_json,JSON.stringify(snapshot));db.close();
});
test('project handoffs migrate with links, reject orphans and survive rollback checks',()=>{
  const db=setup(),data={...snapshot,projects:[{id:'p',name:'项目'}],projectItems:[{id:'i',projectId:'p',label:'仓库',value:'地址'}],handoffs:[{id:'h',projectId:'p',title:'交接'}]};put(db,data);const svc=new EntityMigration(db),p=svc.preview({principalId:'admin',workspaceId:'work',sourceId:source});assert.equal(p.counts.handoffs,1);
  svc.commit({principalId:'admin',workspaceId:'work',sourceId:source,revision:p.revision,digest:p.digest});assert.equal(db.prepare('SELECT count(*) AS n FROM entity_handoffs').get().n,1);
  svc.rollback({principalId:'admin',workspaceId:'work',digest:p.digest});assert.equal(db.prepare('SELECT count(*) AS n FROM entity_projects').get().n,0);db.close();
  const bad=setup();put(bad,{...data,handoffs:[{id:'h',projectId:'missing',title:'交接'}]});assert.throws(()=>new EntityMigration(bad).preview({principalId:'admin',workspaceId:'work',sourceId:source}),/INVALID_SNAPSHOT/);bad.close();
});
test('manual reference records migrate and rollback without losing source',()=>{
  const db=setup(),data={...snapshot,referencePosts:[{id:'r1',title:'作品',sourceUrl:'https://example.com/a',likes:4,comments:null,shares:0}]};put(db,data);const svc=new EntityMigration(db),p=svc.preview({principalId:'admin',workspaceId:'work',sourceId:source});assert.equal(p.counts.referencePosts,1);
  svc.commit({principalId:'admin',workspaceId:'work',sourceId:source,revision:p.revision,digest:p.digest});assert.equal(db.prepare('SELECT count(*) AS n FROM entity_reference_posts').get().n,1);svc.rollback({principalId:'admin',workspaceId:'work',digest:p.digest});assert.equal(db.prepare('SELECT state_json FROM prototype_workspaces WHERE id=?').get(source).state_json,JSON.stringify(data));db.close();
});
test('stale source and orphan associations cause rejection without partial writes',()=>{
  const db=setup();put(db);const svc=new EntityMigration(db),p=svc.preview({principalId:'admin',workspaceId:'work',sourceId:source});
  db.prepare('UPDATE prototype_workspaces SET revision=5 WHERE id=?').run(source);
  assert.throws(()=>svc.commit({principalId:'admin',workspaceId:'work',sourceId:source,revision:p.revision,digest:p.digest}),/SOURCE_CHANGED/);
  const bad={...snapshot,jobs:[{...snapshot.jobs[0],accountId:'missing'}]};db.prepare('UPDATE prototype_workspaces SET state_json=? WHERE id=?').run(JSON.stringify(bad),source);
  assert.throws(()=>svc.preview({principalId:'admin',workspaceId:'work',sourceId:source}),/INVALID_SNAPSHOT/);
  assert.equal(db.prepare('SELECT count(*) AS n FROM entity_imports').get().n,0);assert.equal(db.prepare('SELECT count(*) AS n FROM entity_accounts').get().n,0);db.close();
});
test('a database error rolls back all entities and leaves the original snapshot intact',()=>{
  const db=setup();put(db);const svc=new EntityMigration(db),p=svc.preview({principalId:'admin',workspaceId:'work',sourceId:source});
  db.exec("CREATE TRIGGER fail_job BEFORE INSERT ON entity_jobs BEGIN SELECT RAISE(ABORT,'simulated failure'); END;");
  assert.throws(()=>svc.commit({principalId:'admin',workspaceId:'work',sourceId:source,revision:p.revision,digest:p.digest}),/simulated failure/);
  assert.equal(db.prepare('SELECT count(*) AS n FROM entity_accounts').get().n,0);assert.equal(db.prepare('SELECT count(*) AS n FROM entity_drafts').get().n,0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM entity_imports').get().n,0);assert.equal(db.prepare('SELECT revision FROM prototype_workspaces WHERE id=?').get(source).revision,4);db.close();
});
test('migration rejects any job whose publish outcome is not known to be blocked',()=>{
  const db=setup();put(db,{...snapshot,jobs:[{...snapshot.jobs[0],status:'published',remoteId:'already-published'}]});const svc=new EntityMigration(db);
  assert.throws(()=>svc.preview({principalId:'admin',workspaceId:'work',sourceId:source}),/INVALID_SNAPSHOT/);
  assert.equal(db.prepare('SELECT count(*) AS n FROM entity_jobs').get().n,0);db.close();
});
test('rollback retains the backup and refuses to erase post-import edits',()=>{
  const db=setup();put(db);const svc=new EntityMigration(db),p=svc.preview({principalId:'admin',workspaceId:'work',sourceId:source});
  svc.commit({principalId:'admin',workspaceId:'work',sourceId:source,revision:p.revision,digest:p.digest});
  new EntityWorkspace(db).updateNote({workspaceId:'work',principalId:'admin',noteId:'n',version:1,text:'新内容'});
  assert.throws(()=>svc.rollback({principalId:'admin',workspaceId:'work',digest:p.digest}),/ENTITY_CHANGED/);
  assert.equal(db.prepare('SELECT count(*) AS n FROM entity_accounts').get().n,1);db.close();
});
test('unchanged import can be rolled back without deleting source or backup',()=>{
  const db=setup();put(db);const svc=new EntityMigration(db),p=svc.preview({principalId:'admin',workspaceId:'work',sourceId:source});
  svc.commit({principalId:'admin',workspaceId:'work',sourceId:source,revision:p.revision,digest:p.digest});
  assert.equal(svc.rollback({principalId:'admin',workspaceId:'work',digest:p.digest}).status,'rolled_back');
  assert.equal(svc.rollback({principalId:'admin',workspaceId:'work',digest:p.digest}).status,'already_rolled_back');
  assert.equal(db.prepare('SELECT count(*) AS n FROM entity_accounts').get().n,0);
  assert.equal(db.prepare('SELECT snapshot_json FROM entity_imports').get().snapshot_json,JSON.stringify(snapshot));
  assert.equal(db.prepare('SELECT state_json FROM prototype_workspaces WHERE id=?').get(source).state_json,JSON.stringify(snapshot));db.close();
});
test('unauthorized workspace access and untrusted identity fail closed',async()=>{
  const db=setup();put(db);const svc=new EntityMigration(db);assert.throws(()=>svc.preview({principalId:'other',workspaceId:'work',sourceId:source}),/FORBIDDEN/);
  const request=new Request('https://example.test/api/v2/identity',{headers:{'X-Workspace-Id':source,'X-User':'admin'}});
  const noProvider=createEntityApi({migration:svc});assert.equal((await noProvider(request)).status,503);
  const rejected=createEntityApi({migration:svc,verifyIdentity:async()=>null});assert.equal((await rejected(request)).status,401);
  const verified=createEntityApi({migration:svc,verifyIdentity:async()=>({principalId:'admin'})});assert.equal((await verified(request)).status,200);db.close();
});
test('trusted owner can preview, import and update note via origin-checked API',async()=>{
  const db=setup();put(db);const api=createEntityApi({migration:new EntityMigration(db),workspace:new EntityWorkspace(db),verifyIdentity:async()=>({principalId:'admin'})});
  const post=(path,body,origin='https://example.test')=>new Request(`https://example.test${path}`,{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify(body)});
  assert.equal((await api(post('/api/v2/workspaces/work/snapshot/preview',{sourceId:source},'https://elsewhere.test'))).status,403);
  const p=await (await api(post('/api/v2/workspaces/work/snapshot/preview',{sourceId:source}))).json();
  assert.equal((await api(post('/api/v2/workspaces/work/snapshot/import',{sourceId:source,revision:p.revision,digest:p.digest}))).status,200);
  const list=await api(new Request('https://example.test/api/v2/workspaces/work/notes'));assert.equal((await list.json()).notes[0].text,'记一条');
  const update=await api(post('/api/v2/workspaces/work/notes/n',{version:1,text:'已修改'}));assert.equal((await update.json()).version,2);
  assert.equal((await api(post('/api/v2/workspaces/work/notes/n',{version:1,text:'过期修改'}))).status,409);
  assert.equal((await api(new Request('https://example.test/api/v2/workspaces/another/notes'))).status,403);db.close();
});
test('rollback API is gated by identity, membership and snapshot digest',async()=>{
  const db=setup();put(db);const api=createEntityApi({migration:new EntityMigration(db),verifyIdentity:async()=>({principalId:'admin'})});
  const post=(path,body)=>new Request(`https://example.test${path}`,{method:'POST',headers:{'content-type':'application/json',origin:'https://example.test'},body:JSON.stringify(body)});
  const p=await (await api(post('/api/v2/workspaces/work/snapshot/preview',{sourceId:source}))).json();
  await api(post('/api/v2/workspaces/work/snapshot/import',{sourceId:source,revision:p.revision,digest:p.digest}));
  assert.equal((await api(post('/api/v2/workspaces/work/snapshot/rollback',{digest:'wrong'}))).status,409);
  assert.equal((await (await api(post('/api/v2/workspaces/work/snapshot/rollback',{digest:p.digest}))).json()).status,'rolled_back');db.close();
});
