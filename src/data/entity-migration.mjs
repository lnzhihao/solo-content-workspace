import {randomUUID} from 'node:crypto';
import {inspectSnapshot,hashSource} from '../domain/snapshot-validation.mjs';

/** Local SQLite implementation only: not a Cloudflare D1 adapter. */
export class EntityMigration {
  constructor(db){this.db=db;}
  authorize(principalId,workspaceId){
    const member=this.db.prepare("SELECT role FROM workspace_memberships WHERE principal_id=? AND workspace_id=? AND status='active'").get(principalId,workspaceId);
    if(!member||!['owner','admin'].includes(member.role))throw new Error('FORBIDDEN');
  }
  source(sourceId){
    if(typeof sourceId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sourceId))throw new Error('INVALID_SOURCE');
    const row=this.db.prepare('SELECT revision,state_json FROM prototype_workspaces WHERE id=?').get(sourceId);
    if(!row)throw new Error('SOURCE_NOT_FOUND');return row;
  }
  preview({principalId,workspaceId,sourceId}){
    this.authorize(principalId,workspaceId);const row=this.source(sourceId),result=inspectSnapshot(row.state_json);
    return {revision:row.revision,digest:result.digest,counts:result.counts};
  }
  commit({principalId,workspaceId,sourceId,revision,digest}){
    const db=this.db;db.exec('BEGIN IMMEDIATE');try{
      this.authorize(principalId,workspaceId);const source=this.source(sourceId),parsed=inspectSnapshot(source.state_json),sourceHash=hashSource(sourceId);
      if(source.revision!==revision||parsed.digest!==digest)throw new Error('SOURCE_CHANGED');
      const previous=db.prepare('SELECT source_hash,source_revision,snapshot_digest,status FROM entity_imports WHERE workspace_id=?').get(workspaceId);
      if(previous){if(previous.status==='imported'&&previous.source_hash===sourceHash&&previous.source_revision===revision&&previous.snapshot_digest===digest){db.exec('COMMIT');return {status:'already_imported'};}throw new Error('TARGET_NOT_EMPTY');}
      const tables=['entity_accounts','entity_drafts','entity_jobs','entity_resources','entity_notes','entity_projects','entity_project_items','entity_handoffs','entity_reference_posts'];
      for(const table of tables)if(db.prepare(`SELECT 1 FROM ${table} WHERE workspace_id=? LIMIT 1`).get(workspaceId))throw new Error('TARGET_NOT_EMPTY');
      const d=parsed.data;
      const a=db.prepare('INSERT INTO entity_accounts(workspace_id,id,name,platform,record_json) VALUES(?,?,?,?,?)');for(const x of d.accounts)a.run(workspaceId,x.id,x.name,x.platform,JSON.stringify(x));
      const dr=db.prepare('INSERT INTO entity_drafts(workspace_id,id,account_id,record_json) VALUES(?,?,?,?)');for(const x of d.drafts)dr.run(workspaceId,x.id,x.accountId??null,JSON.stringify(x));
      const j=db.prepare("INSERT INTO entity_jobs(workspace_id,id,account_id,draft_id,status,record_json) VALUES(?,?,?,?,'blocked',?)");for(const x of d.jobs)j.run(workspaceId,x.id,x.accountId,x.draftId,JSON.stringify(x));
      const r=db.prepare('INSERT INTO entity_resources(workspace_id,id,record_json) VALUES(?,?,?)');for(const x of d.resources)r.run(workspaceId,x.id,JSON.stringify(x));
      const n=db.prepare('INSERT INTO entity_notes(workspace_id,id,record_json) VALUES(?,?,?)');for(const x of d.notes)n.run(workspaceId,x.id,JSON.stringify(x));
      const p=db.prepare('INSERT INTO entity_projects(workspace_id,id,record_json) VALUES(?,?,?)');for(const x of d.projects)p.run(workspaceId,x.id,JSON.stringify(x));
      for(const [group,table] of [['projectItems','entity_project_items'],['handoffs','entity_handoffs']]){const statement=db.prepare(`INSERT INTO ${table}(workspace_id,id,project_id,record_json) VALUES(?,?,?,?)`);for(const x of d[group])statement.run(workspaceId,x.id,x.projectId,JSON.stringify(x));}
      const ref=db.prepare('INSERT INTO entity_reference_posts(workspace_id,id,record_json) VALUES(?,?,?)');for(const x of d.referencePosts)ref.run(workspaceId,x.id,JSON.stringify(x));
      db.prepare('INSERT INTO entity_imports(id,workspace_id,principal_id,source_hash,source_revision,snapshot_digest,snapshot_json) VALUES(?,?,?,?,?,?,?)').run(randomUUID(),workspaceId,principalId,sourceHash,revision,digest,source.state_json);
      db.prepare('INSERT INTO workspace_audit_events(id,workspace_id,principal_id,action,entity_type,entity_id) VALUES(?,?,?,?,?,?)').run(randomUUID(),workspaceId,principalId,'snapshot_import','workspace',workspaceId);
      db.exec('COMMIT');return {status:'imported',counts:parsed.counts};
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  rollback({principalId,workspaceId,digest}){
    const db=this.db;db.exec('BEGIN IMMEDIATE');try{
      this.authorize(principalId,workspaceId);
      const imported=db.prepare('SELECT snapshot_digest,snapshot_json,status FROM entity_imports WHERE workspace_id=?').get(workspaceId);
      if(!imported)throw new Error('IMPORT_NOT_FOUND');
      if(typeof digest!=='string'||digest!==imported.snapshot_digest)throw new Error('SOURCE_CHANGED');
      if(imported.status==='rolled_back'){db.exec('COMMIT');return {status:'already_rolled_back'};}
      const data=inspectSnapshot(imported.snapshot_json).data;
      for(const [group,table] of [['accounts','entity_accounts'],['drafts','entity_drafts'],['jobs','entity_jobs'],['resources','entity_resources'],['notes','entity_notes'],['projects','entity_projects'],['projectItems','entity_project_items'],['handoffs','entity_handoffs'],['referencePosts','entity_reference_posts']]){
        const rows=db.prepare(`SELECT id,version,record_json${group==='jobs'?',status':''} FROM ${table} WHERE workspace_id=?`).all(workspaceId);
        const expected=new Map(data[group].map(item=>[item.id,JSON.stringify(item)]));
        if(rows.length!==expected.size||rows.some(row=>row.version!==1||row.record_json!==expected.get(row.id)||(group==='jobs'&&row.status!=='blocked')))throw new Error('ENTITY_CHANGED');
      }
      for(const table of ['entity_jobs','entity_drafts','entity_accounts','entity_resources','entity_notes','entity_project_items','entity_handoffs','entity_projects','entity_reference_posts'])db.prepare(`DELETE FROM ${table} WHERE workspace_id=?`).run(workspaceId);
      db.prepare("UPDATE entity_imports SET status='rolled_back',rolled_back_at=CURRENT_TIMESTAMP WHERE workspace_id=?").run(workspaceId);
      db.prepare('INSERT INTO workspace_audit_events(id,workspace_id,principal_id,action,entity_type,entity_id) VALUES(?,?,?,?,?,?)').run(randomUUID(),workspaceId,principalId,'snapshot_rollback','workspace',workspaceId);
      db.exec('COMMIT');return {status:'rolled_back'};
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
}
