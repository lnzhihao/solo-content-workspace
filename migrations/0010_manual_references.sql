CREATE TABLE workspace_reference_posts (id TEXT PRIMARY KEY, record_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE entity_reference_posts (workspace_id TEXT NOT NULL REFERENCES workspaces(id),id TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),record_json TEXT NOT NULL,PRIMARY KEY(workspace_id,id));
