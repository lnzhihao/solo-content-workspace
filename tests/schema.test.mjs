import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

test('database schema enforces unique source and safe publishing states',()=>{
  const db=new DatabaseSync(':memory:');for(const file of ['0001_init.sql','0002_foundation.sql','0003_workspace.sql','0004_cost_device_crm.sql','0005_notes.sql','0006_tenancy_design.sql','0007_entity_foundation.sql'])db.exec(readFileSync(new URL(`../migrations/${file}`,import.meta.url),'utf8'));
  db.prepare('INSERT INTO accounts(id,platform,display_name) VALUES (?,?,?)').run('a','douyin','测试');
  db.prepare('INSERT INTO drafts(id,account_id,title,content_json) VALUES (?,?,?,?)').run('d','a','草稿','{}');
  const insert=db.prepare('INSERT INTO publish_jobs(id,draft_id,account_id,idempotency_key,status) VALUES (?,?,?,?,?)');
  insert.run('j','d','a','unique-key','blocked');
  assert.throws(()=>insert.run('j2','d','a','unique-key','scheduled'));
  assert.throws(()=>insert.run('j3','d','a','key-3','pretend_published'));
  const ref=db.prepare('INSERT INTO reference_posts(id,platform,platform_post_id,source_url) VALUES (?,?,?,?)');
  ref.run('r','douyin','post-id','https://example.com');
  assert.throws(()=>ref.run('r2','douyin','post-id','https://example.com'));
  db.exec("INSERT INTO organizations(id,name) VALUES('o','o'); INSERT INTO workspaces(id,organization_id,name) VALUES('w','o','w'); INSERT INTO entity_accounts(workspace_id,id,name,platform,record_json) VALUES('w','a','A','抖音','{}'),('w','b','B','抖音','{}'); INSERT INTO entity_drafts(workspace_id,id,account_id,record_json) VALUES('w','d','a','{}');");
  assert.throws(()=>db.prepare("INSERT INTO entity_jobs(workspace_id,id,account_id,draft_id,record_json) VALUES(?,?,?,?,?)").run('w','bad','b','d','{}'));
  db.close();
});
