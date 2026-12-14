ALTER TABLE settings ADD COLUMN IF NOT EXISTS member_lookup_ready BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS member_numbers (
  number INTEGER PRIMARY KEY CHECK (number > 0),
  member_id INTEGER UNIQUE REFERENCES members(id) ON DELETE CASCADE,
  request_id INTEGER UNIQUE,
  CHECK ((member_id IS NOT NULL) <> (request_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS member_lookup (
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  digest TEXT NOT NULL,
  PRIMARY KEY (member_id, kind, digest)
);

CREATE INDEX IF NOT EXISTS member_lookup_kind_digest ON member_lookup (kind, digest);

CREATE TABLE IF NOT EXISTS mail_outbox (
  id SERIAL PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  purpose TEXT NOT NULL,
  payload TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS mail_outbox_unsent ON mail_outbox (id) WHERE sent_at IS NULL;
