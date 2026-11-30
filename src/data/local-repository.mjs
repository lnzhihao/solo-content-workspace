import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

/** Local SQLite adapter for development only; production will use D1 bindings. */
export class LocalRepository {
  constructor(filename=':memory:') { this.db=new DatabaseSync(filename);this.db.exec('PRAGMA foreign_keys = ON'); }
  migrate() {
    this.db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    for(const name of ['0001_init.sql','0002_foundation.sql','0003_workspace.sql','0004_cost_device_crm.sql','0005_notes.sql','0006_tenancy_design.sql','0007_entity_foundation.sql','0008_project_handoffs.sql','0009_entity_project_handoffs.sql','0010_manual_references.sql']) {
      if(this.db.prepare('SELECT 1 FROM schema_migrations WHERE name=?').get(name))continue;
      const sql=readFileSync(new URL(`../../migrations/${name}`,import.meta.url),'utf8');
      this.db.exec('BEGIN');try{this.db.exec(sql);this.db.prepare('INSERT INTO schema_migrations(name) VALUES (?)').run(name);this.db.exec('COMMIT');}catch(error){this.db.exec('ROLLBACK');throw error;}
    }
  }
  createCollection({provider,platform}) {
    const id=randomUUID();this.db.prepare('INSERT INTO collection_runs(id,provider,platform,status,started_at) VALUES (?,?,?,\'running\',CURRENT_TIMESTAMP)').run(id,provider,platform);return id;
  }
  saveCollection(id, items) {
    const db=this.db;db.exec('BEGIN');try{
      const run=db.prepare('SELECT status FROM collection_runs WHERE id=?').get(id);if(!run || run.status!=='running')throw new Error('采集任务不处于运行状态');
      const existing=db.prepare('SELECT id FROM reference_posts WHERE platform=? AND platform_post_id=?');
      const create=db.prepare('INSERT INTO reference_posts(id,platform,platform_post_id,source_url,title,description,published_at) VALUES (?,?,?,?,?,?,?)');
      const snapshot=db.prepare('INSERT INTO source_snapshots(id,reference_post_id,collection_run_id,raw_json) VALUES (?,?,?,?)');
      const metrics=db.prepare('INSERT INTO metric_snapshots(id,reference_post_id,views,likes,comments,shares,favorites) VALUES (?,?,?,?,?,?,?)');
      for(const item of items){let post=existing.get(item.platform,item.platformPostId);if(!post){post={id:randomUUID()};create.run(post.id,item.platform,item.platformPostId,item.sourceUrl,item.title,item.description,item.publishedAt);}snapshot.run(randomUUID(),post.id,id,JSON.stringify(item.raw));metrics.run(randomUUID(),post.id,item.metrics.views,item.metrics.likes,item.metrics.comments,item.metrics.shares,item.metrics.favorites);}
      db.prepare('UPDATE collection_runs SET status=\'succeeded\',finished_at=CURRENT_TIMESTAMP WHERE id=?').run(id);db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  failCollection(id, code) {this.db.prepare('UPDATE collection_runs SET status=\'failed\',error_code=?,finished_at=CURRENT_TIMESTAMP WHERE id=? AND status=\'running\'').run(code,id);}
  listPosts() {return this.db.prepare('SELECT id,platform,platform_post_id,source_url,title,description,published_at FROM reference_posts ORDER BY collected_at DESC').all();}
  loadWorkspace() {
    const db=this.db;
    return {revision:db.prepare('SELECT revision FROM workspace_revision WHERE id=1').get().revision,
      accounts:db.prepare('SELECT * FROM accounts ORDER BY created_at').all().map(a=>({id:a.id,name:a.display_name,platform:a.platform,persona:JSON.parse(a.ip_profile).persona||''})),
      drafts:db.prepare('SELECT content_json FROM drafts ORDER BY created_at DESC').all().map(r=>JSON.parse(r.content_json)),
      jobs:db.prepare('SELECT metadata_json FROM publish_jobs ORDER BY created_at DESC').all().map(r=>JSON.parse(r.metadata_json)),
      resources:db.prepare('SELECT record_json FROM workspace_resources ORDER BY updated_at DESC').all().map(r=>JSON.parse(r.record_json)),
      notes:db.prepare('SELECT record_json FROM workspace_notes ORDER BY updated_at DESC').all().map(r=>JSON.parse(r.record_json)),
      projects:db.prepare('SELECT record_json FROM workspace_projects ORDER BY updated_at DESC').all().map(r=>JSON.parse(r.record_json)),
      projectItems:db.prepare('SELECT record_json FROM workspace_project_items ORDER BY updated_at DESC').all().map(r=>JSON.parse(r.record_json)),
      handoffs:db.prepare('SELECT record_json FROM workspace_handoffs ORDER BY updated_at DESC').all().map(r=>JSON.parse(r.record_json)),referencePosts:db.prepare('SELECT record_json FROM workspace_reference_posts ORDER BY updated_at DESC').all().map(r=>JSON.parse(r.record_json))};
  }
  saveWorkspace(data, expectedRevision) {
    const names=['accounts','drafts','jobs','resources','notes','projects','projectItems','handoffs','referencePosts'];
    if(!Number.isSafeInteger(expectedRevision)||names.some(k=>!Array.isArray(data?.[k])||data[k].length>5000))throw new Error('INVALID_WORKSPACE');
    const validId=x=>typeof x==='string'&&x.length>0&&x.length<=100;
    const short=x=>typeof x==='string'&&x.length<=12000;
    if(data.accounts.some(a=>!validId(a?.id)||!short(a.name)||!short(a.platform)||!short(a.persona||''))||data.drafts.some(d=>!validId(d?.id)||!short(d.topic)||!short(d.content)||!short(d.scene||''))||data.jobs.some(j=>!validId(j?.id)||!validId(j.draftId)||!validId(j.accountId)||!short(j.topic)||!short(j.account)||!short(j.time))||data.resources.some(r=>!validId(r?.id)||!short(r.name))||data.notes.some(n=>!validId(n?.id)||!short(n.text)))throw new Error('INVALID_WORKSPACE');
    for(const k of names)if(new Set(data[k].map(x=>x.id)).size!==data[k].length)throw new Error('INVALID_WORKSPACE');
    const projectIds=new Set(data.projects.map(x=>x.id));
    if(data.projects.some(x=>!validId(x?.id)||!short(x.name)||!x.name.trim())||data.projectItems.some(x=>!validId(x?.id)||!projectIds.has(x.projectId)||!short(x.label)||!short(x.value))||data.handoffs.some(x=>!validId(x?.id)||!projectIds.has(x.projectId)||!short(x.title)))throw new Error('INVALID_WORKSPACE');
    if(data.referencePosts.some(x=>!validId(x?.id)||!short(x.title)||!x.title.trim()||!short(x.sourceUrl)||!/^https?:\/\//i.test(x.sourceUrl)||['likes','comments','shares'].some(k=>x[k]!==null&&(!Number.isSafeInteger(x[k])||x[k]<0))))throw new Error('INVALID_WORKSPACE');
    const inputAccounts=new Set(data.accounts.map(x=>x.id)),inputDrafts=new Set(data.drafts.map(x=>x.id));
    if(data.jobs.some(j=>!inputAccounts.has(j.accountId)||!inputDrafts.has(j.draftId)))throw new Error('INVALID_WORKSPACE');
    const db=this.db;db.exec('BEGIN');try{
      const current=db.prepare('SELECT revision FROM workspace_revision WHERE id=1').get().revision;if(current!==expectedRevision)throw new Error('REVISION_CONFLICT');
      const wanted=(table, ids)=>{const q=db.prepare(`SELECT id FROM ${table}`).all();return q.map(r=>r.id).filter(id=>!ids.has(id));};
      const accountIds=new Set(data.accounts.map(x=>x.id)),draftIds=new Set(data.drafts.map(x=>x.id)),jobIds=new Set(data.jobs.map(x=>x.id)),resourceIds=new Set(data.resources.map(x=>x.id)),noteIds=new Set(data.notes.map(x=>x.id));
      for(const id of wanted('publish_jobs',jobIds))db.prepare('DELETE FROM publish_jobs WHERE id=?').run(id);
      for(const id of wanted('drafts',draftIds))db.prepare('DELETE FROM drafts WHERE id=?').run(id);
      for(const id of wanted('accounts',accountIds)){db.prepare('UPDATE drafts SET account_id=NULL WHERE account_id=?').run(id);db.prepare('DELETE FROM accounts WHERE id=?').run(id);}
      for(const id of wanted('workspace_resources',resourceIds))db.prepare('DELETE FROM workspace_resources WHERE id=?').run(id);
      for(const id of wanted('workspace_notes',noteIds))db.prepare('DELETE FROM workspace_notes WHERE id=?').run(id);
      for(const [table,group] of [['workspace_project_items','projectItems'],['workspace_handoffs','handoffs'],['workspace_projects','projects']])for(const id of wanted(table,new Set(data[group].map(x=>x.id))))db.prepare(`DELETE FROM ${table} WHERE id=?`).run(id);
      for(const id of wanted('workspace_reference_posts',new Set(data.referencePosts.map(x=>x.id))))db.prepare('DELETE FROM workspace_reference_posts WHERE id=?').run(id);
      const ref=db.prepare('INSERT INTO workspace_reference_posts(id,record_json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET record_json=excluded.record_json,updated_at=CURRENT_TIMESTAMP');for(const x of data.referencePosts)ref.run(x.id,JSON.stringify(x));
      const acct=db.prepare("INSERT INTO accounts(id,platform,display_name,ip_profile) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET platform=excluded.platform,display_name=excluded.display_name,ip_profile=excluded.ip_profile");
      for(const a of data.accounts)acct.run(a.id,a.platform,a.name,JSON.stringify({persona:a.persona||''}));
      const draft=db.prepare("INSERT INTO drafts(id,account_id,title,content_json) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET account_id=excluded.account_id,title=excluded.title,content_json=excluded.content_json,updated_at=CURRENT_TIMESTAMP");
      for(const d of data.drafts)draft.run(d.id,accountIds.has(d.accountId)?d.accountId:null,d.topic,JSON.stringify(d));
      const job=db.prepare("INSERT INTO publish_jobs(id,draft_id,account_id,idempotency_key,status,scheduled_at,metadata_json) VALUES(?,?,?,?,'blocked',?,?) ON CONFLICT(id) DO UPDATE SET scheduled_at=excluded.scheduled_at,metadata_json=excluded.metadata_json,updated_at=CURRENT_TIMESTAMP");
      for(const j of data.jobs){if(!accountIds.has(j.accountId)||!draftIds.has(j.draftId))throw new Error('INVALID_WORKSPACE');job.run(j.id,j.draftId,j.accountId,j.id,j.time,JSON.stringify(j));}
      const resource=db.prepare('INSERT INTO workspace_resources(id,record_json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET record_json=excluded.record_json,updated_at=CURRENT_TIMESTAMP');
      for(const r of data.resources)resource.run(r.id,JSON.stringify(r));
      const note=db.prepare('INSERT INTO workspace_notes(id,record_json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET record_json=excluded.record_json,updated_at=CURRENT_TIMESTAMP');
      for(const n of data.notes)note.run(n.id,JSON.stringify(n));
      const project=db.prepare('INSERT INTO workspace_projects(id,record_json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET record_json=excluded.record_json,updated_at=CURRENT_TIMESTAMP');
      for(const x of data.projects)project.run(x.id,JSON.stringify(x));
      for(const [table,group] of [['workspace_project_items','projectItems'],['workspace_handoffs','handoffs']]){const statement=db.prepare(`INSERT INTO ${table}(id,project_id,record_json) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET project_id=excluded.project_id,record_json=excluded.record_json,updated_at=CURRENT_TIMESTAMP`);for(const x of data[group])statement.run(x.id,x.projectId,JSON.stringify(x));}
      db.prepare('UPDATE workspace_revision SET revision=revision+1 WHERE id=1').run();db.exec('COMMIT');return current+1;
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  close(){this.db.close();}
}
