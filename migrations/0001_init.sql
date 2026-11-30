PRAGMA foreign_keys = ON;
CREATE TABLE accounts (
 id TEXT PRIMARY KEY, platform TEXT NOT NULL, display_name TEXT NOT NULL,
 platform_user_id TEXT, connection_status TEXT NOT NULL DEFAULT 'unconnected',
 ip_profile TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(platform, platform_user_id)
);
CREATE TABLE reference_accounts (
 id TEXT PRIMARY KEY, platform TEXT NOT NULL, platform_user_id TEXT NOT NULL,
 display_name TEXT NOT NULL, source_url TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(platform, platform_user_id)
);
CREATE TABLE reference_posts (
 id TEXT PRIMARY KEY, reference_account_id TEXT REFERENCES reference_accounts(id),
 platform TEXT NOT NULL, platform_post_id TEXT NOT NULL, source_url TEXT NOT NULL,
 title TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
 transcript TEXT, transcript_source TEXT, published_at TEXT,
 collected_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(platform, platform_post_id)
);
CREATE TABLE metric_snapshots (
 id TEXT PRIMARY KEY, reference_post_id TEXT NOT NULL REFERENCES reference_posts(id),
 views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, favorites INTEGER,
 captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE drafts (
 id TEXT PRIMARY KEY, account_id TEXT REFERENCES accounts(id), reference_post_id TEXT REFERENCES reference_posts(id),
 title TEXT NOT NULL, content_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft',
 model TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE publish_jobs (
 id TEXT PRIMARY KEY, draft_id TEXT NOT NULL REFERENCES drafts(id), account_id TEXT NOT NULL REFERENCES accounts(id),
 idempotency_key TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'draft'
 CHECK(status IN ('draft','scheduled','publishing','published','failed','blocked','unknown')),
 scheduled_at TEXT, remote_post_id TEXT, remote_url TEXT, error_code TEXT,
 error_message TEXT, attempts INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX publish_jobs_due ON publish_jobs(status, scheduled_at);
CREATE TABLE audit_events (
 id TEXT PRIMARY KEY, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
 action TEXT NOT NULL, details TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
