import {randomUUID} from 'node:crypto';

/** Local SQLite entity repository; identity and workspace come from the server. */
export class EntityWorkspace {
  constructor(db){this.db=db;}
  authorize(principalId,workspaceId,write=false){
    const row=this.db.prepare("SELECT role FROM workspace_memberships WHERE workspace_id=? AND principal_id=? AND status='active'").get(workspaceId,principalId);
    if(!row || (write&&!['owner','admin','editor'].includes(row.role)))throw new Error('FORBIDDEN');
  }
  listNotes({workspaceId,principalId}){
    this.authorize(principalId,workspaceId);
    return this.db.prepare('SELECT id,version,record_json FROM entity_notes WHERE workspace_id=? ORDER BY id').all(workspaceId).map(row=>({...JSON.parse(row.record_json),id:row.id,version:row.version}));
  }
  updateNote({workspaceId,principalId,noteId,version,text}){
    if(typeof noteId!=='string'||!noteId||!Number.isSafeInteger(version)||version<1||typeof text!=='string'||!text.trim()||text.length>10000)throw new Error('INVALID_INPUT');
    const db=this.db;db.exec('BEGIN IMMEDIATE');try{
      this.authorize(principalId,workspaceId,true);
      const row=db.prepare('SELECT version,record_json FROM entity_notes WHERE workspace_id=? AND id=?').get(workspaceId,noteId);
      if(!row)throw new Error('NOT_FOUND');if(row.version!==version)throw new Error('VERSION_CONFLICT');
      const record={...JSON.parse(row.record_json),id:noteId,text:text.trim(),updatedAt:new Date().toISOString()};
      const changed=db.prepare('UPDATE entity_notes SET record_json=?,version=version+1 WHERE workspace_id=? AND id=? AND version=?').run(JSON.stringify(record),workspaceId,noteId,version);
      if(changed.changes!==1)throw new Error('VERSION_CONFLICT');
      db.prepare('INSERT INTO workspace_audit_events(id,workspace_id,principal_id,action,entity_type,entity_id) VALUES(?,?,?,?,?,?)').run(randomUUID(),workspaceId,principalId,'update','note',noteId);
      db.exec('COMMIT');return {...record,version:version+1};
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
}
