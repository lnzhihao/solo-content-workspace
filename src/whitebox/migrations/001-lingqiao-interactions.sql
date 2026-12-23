CREATE TABLE IF NOT EXISTS lingqiao_v5_interactions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  dossier_digest TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('decision','note','intake')),
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  hour INTEGER NOT NULL,
  bucket TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS lingqiao_v5_interaction_project_hour ON lingqiao_v5_interactions(project_id, hour);
CREATE INDEX IF NOT EXISTS lingqiao_v5_interaction_bucket_hour ON lingqiao_v5_interactions(bucket, hour);
