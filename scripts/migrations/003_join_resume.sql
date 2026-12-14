ALTER TABLE join_requests ADD COLUMN IF NOT EXISTS resend_handle_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS join_requests_resend_handle ON join_requests (resend_handle_hash);
