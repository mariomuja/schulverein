CREATE TABLE IF NOT EXISTS join_nonces (
  nonce_hash TEXT PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  used_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS join_nonces_ip_created ON join_nonces (ip_hash, created_at);

CREATE TABLE IF NOT EXISTS bank_codes (
  blz CHAR(8) PRIMARY KEY,
  bic TEXT NOT NULL,
  name TEXT NOT NULL
);
