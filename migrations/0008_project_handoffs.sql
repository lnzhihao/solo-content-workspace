CREATE TABLE workspace_projects (id TEXT PRIMARY KEY, record_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE workspace_project_items (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES workspace_projects(id), record_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE workspace_handoffs (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES workspace_projects(id), record_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
