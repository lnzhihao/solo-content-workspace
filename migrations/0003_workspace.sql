PRAGMA foreign_keys = ON;
ALTER TABLE publish_jobs ADD COLUMN metadata_json TEXT NOT NULL DEFAULT '{}';
CREATE TABLE workspace_resources (
 id TEXT PRIMARY KEY, record_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE workspace_revision (
 id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL DEFAULT 0
);
INSERT INTO workspace_revision(id,revision) VALUES(1,0);
