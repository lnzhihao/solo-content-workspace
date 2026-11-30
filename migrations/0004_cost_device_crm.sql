PRAGMA foreign_keys = ON;
CREATE TABLE model_price_quotes (
 id TEXT PRIMARY KEY, provider TEXT NOT NULL, model TEXT NOT NULL, capability TEXT NOT NULL,
 unit TEXT NOT NULL, currency TEXT NOT NULL, price_micros INTEGER NOT NULL CHECK(price_micros>=0),
 per_units INTEGER NOT NULL CHECK(per_units>0), source_url TEXT NOT NULL, region TEXT,
 observed_at TEXT NOT NULL, valid_from TEXT, valid_until TEXT, conditions TEXT
);
CREATE INDEX model_prices_search ON model_price_quotes(capability,provider,model,observed_at);
CREATE TABLE generation_usage_events (
 id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES generation_jobs(id), quote_id TEXT REFERENCES model_price_quotes(id),
 quantity INTEGER NOT NULL CHECK(quantity>=0), unit TEXT NOT NULL, charged INTEGER NOT NULL CHECK(charged IN (0,1)),
 amount_micros INTEGER CHECK(amount_micros>=0), currency TEXT, outcome TEXT NOT NULL CHECK(outcome IN ('succeeded','failed','unknown')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE device_endpoints (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, adapter TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('unconfigured','offline','online','disabled')),
 metadata_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE device_tasks (
 id TEXT PRIMARY KEY, device_id TEXT REFERENCES device_endpoints(id), publish_job_id TEXT REFERENCES publish_jobs(id),
 status TEXT NOT NULL CHECK(status IN ('blocked','queued','leased','succeeded','failed','unknown')),
 idempotency_key TEXT NOT NULL UNIQUE, result_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE crm_contacts (
 id TEXT PRIMARY KEY, display_name TEXT NOT NULL, channel TEXT NOT NULL, source TEXT, consent_status TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE crm_interactions (
 id TEXT PRIMARY KEY, contact_id TEXT NOT NULL REFERENCES crm_contacts(id), channel TEXT NOT NULL,
 summary TEXT NOT NULL, occurred_at TEXT NOT NULL
);
