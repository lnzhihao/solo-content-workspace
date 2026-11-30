PRAGMA foreign_keys = ON;
CREATE TABLE collection_runs (
 id TEXT PRIMARY KEY, provider TEXT NOT NULL, platform TEXT NOT NULL, reference_account_id TEXT REFERENCES reference_accounts(id),
 status TEXT NOT NULL CHECK(status IN ('queued','running','succeeded','failed')),
 cursor TEXT, started_at TEXT, finished_at TEXT, error_code TEXT, cost_amount REAL, cost_currency TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE source_snapshots (
 id TEXT PRIMARY KEY, reference_post_id TEXT NOT NULL REFERENCES reference_posts(id), collection_run_id TEXT REFERENCES collection_runs(id),
 raw_json TEXT NOT NULL, captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX source_snapshots_post ON source_snapshots(reference_post_id, captured_at);
CREATE TABLE analyses (
 id TEXT PRIMARY KEY, reference_post_id TEXT NOT NULL REFERENCES reference_posts(id), source_snapshot_id TEXT REFERENCES source_snapshots(id),
 method TEXT NOT NULL, result_json TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE story_pitches (
 id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), analysis_id TEXT REFERENCES analyses(id),
 topic TEXT NOT NULL, angle TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('draft','selected','archived')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE draft_versions (
 id TEXT PRIMARY KEY, draft_id TEXT NOT NULL REFERENCES drafts(id), version INTEGER NOT NULL CHECK(version>0),
 content_json TEXT NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(draft_id, version)
);
CREATE TABLE generation_jobs (
 id TEXT PRIMARY KEY, draft_version_id TEXT REFERENCES draft_versions(id), kind TEXT NOT NULL CHECK(kind IN ('text','image','audio','video')),
 provider TEXT NOT NULL, model TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL CHECK(status IN ('queued','running','succeeded','failed','unknown')),
 external_job_id TEXT, error_code TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE generated_assets (
 id TEXT PRIMARY KEY, generation_job_id TEXT NOT NULL REFERENCES generation_jobs(id), media_type TEXT NOT NULL,
 object_key TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE publish_attempts (
 id TEXT PRIMARY KEY, publish_job_id TEXT NOT NULL REFERENCES publish_jobs(id), attempt_no INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('started','succeeded','failed','unknown')),
 remote_post_id TEXT, error_code TEXT, started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, finished_at TEXT,
 UNIQUE(publish_job_id,attempt_no)
);
CREATE TABLE account_metric_snapshots (
 id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), publish_job_id TEXT REFERENCES publish_jobs(id),
 views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE resource_configs (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, provider TEXT NOT NULL, credential_ref TEXT,
 status TEXT NOT NULL CHECK(status IN ('unconfigured','active','disabled','error')), expires_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE task_events (
 id TEXT PRIMARY KEY, task_kind TEXT NOT NULL, task_id TEXT NOT NULL, event TEXT NOT NULL,
 error_code TEXT, message TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX task_events_lookup ON task_events(task_kind,task_id,created_at);
