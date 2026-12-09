-- 0011_multi_mac_cluster.sql
-- Multi-Mac parallel runner cluster + lossless dispatch tracking (backward compatible)

ALTER TABLE runner_heartbeats ADD COLUMN display_name TEXT NOT NULL DEFAULT '';
ALTER TABLE runner_heartbeats ADD COLUMN accepted_types_json TEXT NOT NULL DEFAULT '["video","graphic"]';
ALTER TABLE runner_heartbeats ADD COLUMN paused INTEGER NOT NULL DEFAULT 0;
ALTER TABLE runner_heartbeats ADD COLUMN sys_metrics_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE runner_heartbeats ADD COLUMN workspace_root TEXT NOT NULL DEFAULT '';
ALTER TABLE runner_heartbeats ADD COLUMN runner_version TEXT NOT NULL DEFAULT '';

ALTER TABLE canvas_projects ADD COLUMN task_type TEXT NOT NULL DEFAULT 'video';
ALTER TABLE canvas_projects ADD COLUMN dispatch_mode TEXT NOT NULL DEFAULT 'auto';
ALTER TABLE canvas_projects ADD COLUMN target_runner_id TEXT NOT NULL DEFAULT '';
ALTER TABLE canvas_projects ADD COLUMN lease_epoch INTEGER NOT NULL DEFAULT 0;
ALTER TABLE canvas_projects ADD COLUMN envelope_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE canvas_projects ADD COLUMN envelope_sha256 TEXT NOT NULL DEFAULT '';
ALTER TABLE canvas_projects ADD COLUMN artifact_manifest_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE canvas_projects ADD COLUMN graphic_meta_json TEXT NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS runner_configs (
  runner_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  max_concurrency INTEGER NOT NULL DEFAULT 3,
  accepted_types_json TEXT NOT NULL DEFAULT '["video","graphic"]',
  paused INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dispatch_events (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  runner_id TEXT NOT NULL DEFAULT '',
  lease_epoch INTEGER NOT NULL DEFAULT 0,
  step_key TEXT NOT NULL DEFAULT '',
  envelope_sha256 TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_dispatch_events_project_time ON dispatch_events(project_id, created_at DESC);
