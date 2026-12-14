CREATE TABLE IF NOT EXISTS join_requests (
  id SERIAL PRIMARY KEY,
  payload TEXT NOT NULL,
  confirm_hash TEXT NOT NULL UNIQUE,
  email_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE join_requests ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE join_requests ADD COLUMN IF NOT EXISTS resend_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE join_requests ADD COLUMN IF NOT EXISTS resend_handle_hash TEXT;

CREATE INDEX IF NOT EXISTS join_requests_ip_created ON join_requests (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS join_requests_email_created ON join_requests (email_hash, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS join_requests_resend_handle ON join_requests (resend_handle_hash);
