PRAGMA foreign_keys = ON;
CREATE TABLE workspace_notes (
 id TEXT PRIMARY KEY, record_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
