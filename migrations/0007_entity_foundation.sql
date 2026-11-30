PRAGMA foreign_keys = ON;
CREATE TABLE entity_accounts (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id), id TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 name TEXT NOT NULL, platform TEXT NOT NULL, record_json TEXT NOT NULL,
 PRIMARY KEY(workspace_id,id)
);
CREATE TABLE entity_drafts (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id), id TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 account_id TEXT, record_json TEXT NOT NULL, PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,id,account_id),
 FOREIGN KEY(workspace_id,account_id) REFERENCES entity_accounts(workspace_id,id)
);
CREATE TABLE entity_jobs (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id), id TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 account_id TEXT NOT NULL, draft_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'blocked' CHECK(status IN ('blocked','draft','scheduled','publishing','published','failed','unknown')),
 record_json TEXT NOT NULL, PRIMARY KEY(workspace_id,id),
 FOREIGN KEY(workspace_id,account_id) REFERENCES entity_accounts(workspace_id,id),
 FOREIGN KEY(workspace_id,draft_id,account_id) REFERENCES entity_drafts(workspace_id,id,account_id)
);
CREATE TABLE entity_resources (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id), id TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 record_json TEXT NOT NULL, PRIMARY KEY(workspace_id,id)
);
CREATE TABLE entity_notes (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id), id TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 record_json TEXT NOT NULL, PRIMARY KEY(workspace_id,id)
);
CREATE TABLE entity_imports (
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL UNIQUE REFERENCES workspaces(id), principal_id TEXT NOT NULL REFERENCES principals(id),
 source_hash TEXT NOT NULL, source_revision INTEGER NOT NULL, snapshot_digest TEXT NOT NULL, snapshot_json TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'imported' CHECK(status IN ('imported','rolled_back')), rolled_back_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
