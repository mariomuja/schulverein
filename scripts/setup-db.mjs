import { createHash, randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { roleFromDatabaseUrl } from './db-role.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    process.env[match[1]] = match[2];
  }
}

function token() {
  return randomBytes(32).toString('base64url');
}

function hashSecret(value) {
  return createHash('sha256').update(value).digest('hex');
}

const users = [
  ['Mario', 'Vorsitzender und Schatzmeister', true, true, 1],
  ['Meike', 'Stellvertretende Vorsitzende', true, false, 2],
  ['Sebastian', 'Beisitzer', true, false, 3],
  ['Alexander', 'Beisitzer', true, false, 4],
  ['Markus', 'Kassenprüfung', false, false, 5],
  ['Miriam', 'Kassenprüfung', false, false, 6],
];

const firstPurpose = 'präsent für thomas als dank für die tätigkeit als schatzmeister';

loadEnv('.env.local');

const directUrl = process.env.DIRECT_URL;
const databaseUrl = process.env.DATABASE_URL;
if (!directUrl || !databaseUrl) {
  console.error('DIRECT_URL und DATABASE_URL fehlen in .env.local');
  process.exit(1);
}

function postgresSsl() {
  return process.env.DATABASE_SSL === 'disable' ? false : { rejectUnauthorized: true };
}

const ssl = postgresSsl();
const admin = new pg.Client({ connectionString: directUrl, ssl });
await admin.connect();
const {
  rows: [{ current_database: currentDb }],
} = await admin.query('SELECT current_database()');
const existing = await admin.query("SELECT 1 FROM pg_database WHERE datname = 'schulverein'");
if (existing.rowCount > 0) {
  console.log('Datenbank schulverein vorhanden');
} else if (currentDb === 'postgres' || currentDb === 'template1') {
  await admin.query('CREATE DATABASE schulverein');
  console.log('Datenbank schulverein erstellt');
} else {
  console.log(`CREATE DATABASE schulverein übersprungen (verbunden mit ${currentDb})`);
}
await admin.end();

const db = new pg.Client({
  connectionString: process.env.DATABASE_URL_OWNER || databaseUrl,
  ssl,
});
await db.connect();
await db.query(`
  CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    role_label TEXT,
    can_write BOOLEAN NOT NULL DEFAULT FALSE,
    is_treasurer BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL,
    login_token TEXT UNIQUE,
    token_used_at TIMESTAMPTZ
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    expires_at TIMESTAMPTZ NOT NULL
  );
  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    last_audit_date DATE
  );
  INSERT INTO settings (id, last_audit_date)
  VALUES (1, NULL)
  ON CONFLICT (id) DO NOTHING;
  CREATE TABLE IF NOT EXISTS applications (
    id SERIAL PRIMARY KEY,
    application_date DATE NOT NULL,
    applicant TEXT NOT NULL,
    purpose TEXT NOT NULL,
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    voting_closed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE TABLE IF NOT EXISTS votes (
    application_id INTEGER NOT NULL REFERENCES applications(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    decision TEXT NOT NULL CHECK (decision IN ('yes', 'no')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (application_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS vote_records (
    id SERIAL PRIMARY KEY,
    application_id INTEGER NOT NULL UNIQUE REFERENCES applications(id),
    closed_at TIMESTAMPTZ NOT NULL,
    closed_by_user_id INTEGER REFERENCES users(id),
    closed_by_name TEXT NOT NULL,
    closed_by_role TEXT,
    application_date DATE NOT NULL,
    applicant TEXT NOT NULL,
    purpose TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    eligible_count INTEGER NOT NULL,
    yes_count INTEGER NOT NULL,
    no_count INTEGER NOT NULL,
    approved BOOLEAN NOT NULL,
    proof TEXT NOT NULL,
    adopted BOOLEAN NOT NULL DEFAULT FALSE
  );
  CREATE TABLE IF NOT EXISTS vote_record_ballots (
    record_id INTEGER NOT NULL REFERENCES vote_records(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    voter_name TEXT NOT NULL,
    voter_role TEXT,
    decision TEXT NOT NULL CHECK (decision IN ('yes', 'no', 'none')),
    PRIMARY KEY (record_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS application_files (
    id SERIAL PRIMARY KEY,
    application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    content_type TEXT NOT NULL,
    content BYTEA NOT NULL,
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE TABLE IF NOT EXISTS statement_files (
    id SERIAL PRIMARY KEY,
    file_name TEXT NOT NULL,
    content_type TEXT NOT NULL,
    content BYTEA NOT NULL,
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE TABLE IF NOT EXISTS meeting_protocols (
    id SERIAL PRIMARY KEY,
    file_name TEXT NOT NULL,
    content_type TEXT NOT NULL,
    content BYTEA NOT NULL,
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    document_date DATE
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id SERIAL PRIMARY KEY,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actor_user_id INTEGER,
    actor_name TEXT NOT NULL,
    action TEXT NOT NULL,
    application_id INTEGER,
    detail TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS error_log (
    id SERIAL PRIMARY KEY,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    scope TEXT NOT NULL,
    code TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    stack TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS error_log_occurred_at ON error_log (occurred_at DESC);
  CREATE TABLE IF NOT EXISTS mail_log (
    id SERIAL PRIMARY KEY,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    purpose TEXT NOT NULL,
    outcome TEXT NOT NULL,
    stage TEXT NOT NULL,
    smtp_code TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    recipient_mask TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS mail_log_occurred_at ON mail_log (occurred_at DESC);
  CREATE TABLE IF NOT EXISTS sent_mails (
    id SERIAL PRIMARY KEY,
    mailbox TEXT NOT NULL,
    uid BIGINT NOT NULL,
    message_id TEXT NOT NULL DEFAULT '',
    sent_at TIMESTAMPTZ,
    subject TEXT NOT NULL DEFAULT '',
    sender TEXT NOT NULL DEFAULT '',
    recipient TEXT NOT NULL DEFAULT '',
    copy_to TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    attachments TEXT NOT NULL DEFAULT '[]',
    stored_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    hidden BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (mailbox, uid)
  );
  CREATE INDEX IF NOT EXISTS sent_mails_sent_at ON sent_mails (sent_at DESC);
  CREATE TABLE IF NOT EXISTS presence (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    typing_at TIMESTAMPTZ
  );
  CREATE TABLE IF NOT EXISTS chat_messages (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS chat_messages_created_at ON chat_messages (created_at);
  CREATE TABLE IF NOT EXISTS chat_mentions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message_id INTEGER NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, message_id)
  );
`);
await db.query(`ALTER TABLE users ALTER COLUMN login_token DROP NOT NULL`);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS documents_access TEXT NOT NULL DEFAULT 'read'`
);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS changes_access TEXT NOT NULL DEFAULT 'read'`
);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS mails_access TEXT NOT NULL DEFAULT 'read'`
);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS stats_access TEXT NOT NULL DEFAULT 'read'`
);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS emails_access TEXT NOT NULL DEFAULT 'read'`
);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS ledger_access TEXT NOT NULL DEFAULT 'read'`
);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS backup_access TEXT NOT NULL DEFAULT 'write'`
);
await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT`);
await db.query(`
  CREATE TABLE IF NOT EXISTS ledger_entries (
    id SERIAL PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
    booked_on DATE NOT NULL,
    purpose TEXT NOT NULL,
    amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
    entry_key TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);
await db.query(
  `CREATE INDEX IF NOT EXISTS ledger_entries_booked_on ON ledger_entries (booked_on DESC, id DESC)`
);
await db.query(
  `ALTER TABLE ledger_entries ADD COLUMN IF NOT EXISTS account_number TEXT NOT NULL DEFAULT ''`
);
await db.query(
  `CREATE INDEX IF NOT EXISTS ledger_entries_account_number ON ledger_entries (account_number)`
);
await db.query(
  `ALTER TABLE ledger_entries ADD COLUMN IF NOT EXISTS statement_number TEXT NOT NULL DEFAULT ''`
);
await db.query(
  `ALTER TABLE statement_files ADD COLUMN IF NOT EXISTS account_numbers TEXT NOT NULL DEFAULT ''`
);
await db.query(
  `ALTER TABLE statement_files ADD COLUMN IF NOT EXISTS statement_years TEXT NOT NULL DEFAULT ''`
);
await db.query(`
  CREATE TABLE IF NOT EXISTS imported_statements (
    statement_key TEXT PRIMARY KEY,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);
await db.query(
  `ALTER TABLE imported_statements ADD COLUMN IF NOT EXISTS account_number TEXT NOT NULL DEFAULT ''`
);
await db.query(
  `ALTER TABLE imported_statements ADD COLUMN IF NOT EXISTS statement_number TEXT NOT NULL DEFAULT ''`
);
await db.query(`ALTER TABLE imported_statements ADD COLUMN IF NOT EXISTS opening_cents INTEGER`);
await db.query(`ALTER TABLE imported_statements ADD COLUMN IF NOT EXISTS opening_on DATE`);
await db.query(`ALTER TABLE imported_statements ADD COLUMN IF NOT EXISTS closing_cents INTEGER`);
await db.query(`ALTER TABLE imported_statements ADD COLUMN IF NOT EXISTS closing_on DATE`);
await db.query(`
  CREATE TABLE IF NOT EXISTS ledger_account_balances (
    account_number TEXT PRIMARY KEY,
    balance_cents INTEGER NOT NULL,
    balance_on DATE NOT NULL
  )
`);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS applications_access TEXT NOT NULL DEFAULT ''`
);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS members_access TEXT NOT NULL DEFAULT 'none'`
);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS join_link BOOLEAN NOT NULL DEFAULT FALSE`
);
await db.query(
  `CREATE UNIQUE INDEX IF NOT EXISTS users_one_join_link ON users (join_link) WHERE join_link`
);
await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ`);
await db.query(`ALTER TABLE meeting_protocols ADD COLUMN IF NOT EXISTS document_date DATE`);
await db.query(
  `ALTER TABLE meeting_protocols ADD COLUMN IF NOT EXISTS announce_notice BOOLEAN NOT NULL DEFAULT FALSE`
);
await db.query(`
  CREATE TABLE IF NOT EXISTS document_notice_seen (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    protocol_id INTEGER NOT NULL REFERENCES meeting_protocols(id) ON DELETE CASCADE,
    seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, protocol_id)
  )
`);
await db.query(`
  UPDATE meeting_protocols
  SET announce_notice = TRUE
  WHERE id IN (
    SELECT id FROM (
      SELECT id
      FROM meeting_protocols
      WHERE file_name LIKE 'KSt Erklärung 2025%'
      ORDER BY uploaded_at DESC, id DESC
      LIMIT 2
    ) latest_kst
  )
`);
await db.query(`ALTER TABLE applications ADD COLUMN IF NOT EXISTS payment_target TEXT`);
await db.query(`ALTER TABLE applications ADD COLUMN IF NOT EXISTS payment_holder TEXT`);
await db.query(`ALTER TABLE applications ADD COLUMN IF NOT EXISTS payment_iban TEXT`);
await db.query(`ALTER TABLE applications ADD COLUMN IF NOT EXISTS payment_snippet BYTEA`);
await db.query(
  `UPDATE meeting_protocols SET document_date = (uploaded_at AT TIME ZONE 'Europe/Berlin')::date WHERE document_date IS NULL`
);
await db.query(
  `ALTER TABLE sent_mails ADD COLUMN IF NOT EXISTS stored_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
);
await db.query(
  `ALTER TABLE sent_mails ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT FALSE`
);
await db.query(`ALTER TABLE presence ADD COLUMN IF NOT EXISTS typing_at TIMESTAMPTZ`);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS join_duplicate_check BOOLEAN NOT NULL DEFAULT TRUE`
);
await db.query(`ALTER TABLE settings ADD COLUMN IF NOT EXISTS mail_api_token_hash TEXT`);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS board_areas_seeded BOOLEAN NOT NULL DEFAULT FALSE`
);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS ledger_balance_cents INTEGER NOT NULL DEFAULT 2570455`
);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS member_lookup_ready BOOLEAN NOT NULL DEFAULT FALSE`
);

await db.query(`
  CREATE TABLE IF NOT EXISTS members (
    id SERIAL PRIMARY KEY,
    payload TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by INTEGER REFERENCES users(id)
  )
`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS joined_on DATE`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS confirm_hash TEXT`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS confirm_expires_at TIMESTAMPTZ`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS confirmation_note TEXT`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS account_holder TEXT`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS iban TEXT`);

await db.query(`CREATE INDEX IF NOT EXISTS members_deleted_at_id ON members (deleted_at, id)`);
await db.query(
  `CREATE INDEX IF NOT EXISTS vote_record_ballots_record_id ON vote_record_ballots (record_id)`
);
await db.query(
  `CREATE INDEX IF NOT EXISTS applications_date_id ON applications (application_date DESC, id DESC)`
);
await db.query(`CREATE INDEX IF NOT EXISTS presence_seen_at ON presence (seen_at)`);
await db.query(`CREATE INDEX IF NOT EXISTS presence_typing_at ON presence (typing_at)`);
await db.query(`CREATE INDEX IF NOT EXISTS members_joined_on ON members (joined_on)`);
await db.query(`CREATE INDEX IF NOT EXISTS error_log_scope ON error_log (scope)`);
await db.query(`CREATE INDEX IF NOT EXISTS mail_log_purpose ON mail_log (purpose)`);

await db.query(`
  CREATE TABLE IF NOT EXISTS rate_limits (
    id SERIAL PRIMARY KEY,
    identifier TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);
await db.query(
  `CREATE INDEX IF NOT EXISTS rate_limits_identifier_created_at ON rate_limits (identifier, created_at DESC)`
);

await db.query(`
  CREATE OR REPLACE FUNCTION schulverein_reject_change()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    RAISE EXCEPTION 'revisionssicher: dieser Eintrag darf nicht geändert werden';
  END;
  $$;

  CREATE OR REPLACE FUNCTION schulverein_protect_application()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF TG_OP = 'DELETE' THEN
      IF EXISTS (SELECT 1 FROM vote_records WHERE application_id = OLD.id) THEN
        RAISE EXCEPTION 'revisionssicher: abgeschlossener Antrag darf nicht gelöscht werden';
      END IF;
      RETURN OLD;
    END IF;
    IF EXISTS (SELECT 1 FROM vote_records WHERE application_id = OLD.id) THEN
      IF NEW.application_date IS DISTINCT FROM OLD.application_date
         OR NEW.applicant IS DISTINCT FROM OLD.applicant
         OR NEW.purpose IS DISTINCT FROM OLD.purpose
         OR NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
         OR NEW.voting_closed IS DISTINCT FROM TRUE
         OR NOT schulverein_record_matches(NEW.id) THEN
        RAISE EXCEPTION 'revisionssicher: abgeschlossener Antrag darf nicht geändert werden';
      END IF;
    ELSIF NEW.voting_closed THEN
      RAISE EXCEPTION 'revisionssicher: abschluss ohne passende niederschrift';
    END IF;
    RETURN NEW;
  END;
  $$;

  CREATE OR REPLACE FUNCTION schulverein_record_matches(app_id INTEGER)
  RETURNS BOOLEAN
  LANGUAGE sql
  STABLE
  AS $$
    SELECT EXISTS (
      SELECT 1
      FROM vote_records r
      WHERE r.application_id = app_id
        AND (
          (
            r.proof LIKE 'legacy-external-v1:%'
            AND r.approved IS TRUE
            AND r.eligible_count = 0
            AND r.yes_count = 0
            AND r.no_count = 0
            AND NOT EXISTS (
              SELECT 1 FROM vote_record_ballots b WHERE b.record_id = r.id
            )
          )
          OR (
            r.eligible_count = (
              SELECT count(*) FROM vote_record_ballots b WHERE b.record_id = r.id
            )
            AND r.yes_count = (
              SELECT count(*) FROM vote_record_ballots b
              WHERE b.record_id = r.id AND b.decision = 'yes'
            )
            AND r.no_count = (
              SELECT count(*) FROM vote_record_ballots b
              WHERE b.record_id = r.id AND b.decision = 'no'
            )
            AND r.approved = (r.eligible_count > 0 AND r.yes_count * 2 > r.eligible_count)
          )
        )
    );
  $$;

  CREATE OR REPLACE FUNCTION schulverein_protect_ballot()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    closed BOOLEAN;
  BEGIN
    SELECT a.voting_closed INTO closed
    FROM vote_records r
    JOIN applications a ON a.id = r.application_id
    WHERE r.id = NEW.record_id;
    IF closed THEN
      RAISE EXCEPTION 'revisionssicher: niederschrift darf nicht ergänzt werden';
    END IF;
    RETURN NEW;
  END;
  $$;

  CREATE OR REPLACE FUNCTION schulverein_protect_file()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    app_id INTEGER;
    closed BOOLEAN;
  BEGIN
    IF TG_OP = 'INSERT' THEN
      RETURN NEW;
    END IF;
    app_id := OLD.application_id;
    IF TG_OP = 'UPDATE' AND NEW.application_id IS DISTINCT FROM OLD.application_id THEN
      RAISE EXCEPTION 'revisionssicher: beleg darf nicht verschoben werden';
    END IF;
    IF TG_OP = 'DELETE' THEN
      SELECT a.voting_closed INTO closed FROM applications a WHERE a.id = app_id;
      IF NOT COALESCE(closed, FALSE)
         AND EXISTS (SELECT 1 FROM vote_records WHERE application_id = app_id) THEN
        RAISE EXCEPTION 'revisionssicher: belege einer abgeschlossenen abstimmung bleiben unverändert';
      END IF;
      RETURN OLD;
    END IF;
    IF EXISTS (SELECT 1 FROM vote_records WHERE application_id = app_id) THEN
      RAISE EXCEPTION 'revisionssicher: belege einer abgeschlossenen abstimmung bleiben unverändert';
    END IF;
    RETURN NEW;
  END;
  $$;

  CREATE OR REPLACE FUNCTION schulverein_protect_vote()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    app_id INTEGER;
  BEGIN
    app_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.application_id ELSE NEW.application_id END;
    IF TG_OP = 'UPDATE' AND NEW.application_id IS DISTINCT FROM OLD.application_id THEN
      RAISE EXCEPTION 'revisionssicher: Stimme darf nicht verschoben werden';
    END IF;
    IF EXISTS (SELECT 1 FROM vote_records WHERE application_id = app_id) THEN
      RAISE EXCEPTION 'revisionssicher: Stimme einer abgeschlossenen Abstimmung darf nicht geändert werden';
    END IF;
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END;
  $$;
`);

for (const [table, fn] of [
  ['vote_records', 'schulverein_reject_change'],
  ['vote_record_ballots', 'schulverein_reject_change'],
  ['audit_log', 'schulverein_reject_change'],
]) {
  await db.query(`DROP TRIGGER IF EXISTS ${table}_frozen ON ${table}`);
  await db.query(
    `CREATE TRIGGER ${table}_frozen
     BEFORE UPDATE OR DELETE ON ${table}
     FOR EACH ROW EXECUTE FUNCTION ${fn}()`
  );
}
await db.query(`DROP TRIGGER IF EXISTS applications_sealed ON applications`);
await db.query(
  `CREATE TRIGGER applications_sealed
   BEFORE UPDATE OR DELETE ON applications
   FOR EACH ROW EXECUTE FUNCTION schulverein_protect_application()`
);
await db.query(`DROP TRIGGER IF EXISTS votes_sealed ON votes`);
await db.query(
  `CREATE TRIGGER votes_sealed
   BEFORE INSERT OR UPDATE OR DELETE ON votes
   FOR EACH ROW EXECUTE FUNCTION schulverein_protect_vote()`
);
await db.query(`DROP TRIGGER IF EXISTS vote_record_ballots_extend ON vote_record_ballots`);
await db.query(
  `CREATE TRIGGER vote_record_ballots_extend
   BEFORE INSERT ON vote_record_ballots
   FOR EACH ROW EXECUTE FUNCTION schulverein_protect_ballot()`
);
await db.query(`DROP TRIGGER IF EXISTS application_files_sealed ON application_files`);
await db.query(
  `CREATE TRIGGER application_files_sealed
   BEFORE INSERT OR UPDATE OR DELETE ON application_files
   FOR EACH ROW EXECUTE FUNCTION schulverein_protect_file()`
);

const freshLinks = [];
for (const [name, roleLabel, canWrite, isTreasurer, sortOrder] of users) {
  const raw = token();
  const inserted = await db.query(
    `INSERT INTO users (name, role_label, can_write, is_treasurer, sort_order, login_token)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (name) DO NOTHING
     RETURNING name`,
    [name, roleLabel, canWrite, isTreasurer, sortOrder, hashSecret(raw)]
  );
  if (inserted.rowCount > 0) freshLinks.push({ name, roleLabel, canWrite, raw });
}

// Dedupe on date+purpose only. Matching applicant too re-seeded a second open
// copy after the real Antrag's applicant was changed to an e-mail address.
const inserted = await db.query(
  `INSERT INTO applications (application_date, applicant, purpose, amount_cents, voting_closed)
   SELECT DATE '2026-11-10', 'Mario Muja', $1, 5479, FALSE
   WHERE NOT EXISTS (
     SELECT 1 FROM applications
     WHERE application_date = DATE '2026-11-10'
       AND purpose = $1
   )
   RETURNING id`,
  [firstPurpose]
);
if (inserted.rows[0]) {
  await db.query(
    `INSERT INTO votes (application_id, user_id, decision)
     SELECT $1, id, 'yes' FROM users WHERE can_write`,
    [inserted.rows[0].id]
  );
  console.log('Erstantrag angelegt');
}

await db.query(`
  CREATE TABLE IF NOT EXISTS member_numbers (
    number INTEGER PRIMARY KEY CHECK (number > 0),
    member_id INTEGER UNIQUE REFERENCES members(id) ON DELETE CASCADE,
    request_id INTEGER UNIQUE,
    CHECK ((member_id IS NOT NULL) <> (request_id IS NOT NULL))
  )
`);
await db.query(`
  CREATE TABLE IF NOT EXISTS member_lookup (
    member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    digest TEXT NOT NULL,
    PRIMARY KEY (member_id, kind, digest)
  )
`);
await db.query(
  `CREATE INDEX IF NOT EXISTS member_lookup_kind_digest ON member_lookup (kind, digest)`
);
await db.query(`
  CREATE TABLE IF NOT EXISTS mail_outbox (
    id SERIAL PRIMARY KEY,
    idempotency_key TEXT NOT NULL UNIQUE,
    purpose TEXT NOT NULL,
    payload TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);
await db.query(`
  CREATE TABLE IF NOT EXISTS join_nonces (
    nonce_hash TEXT PRIMARY KEY,
    ip_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    used_at TIMESTAMPTZ
  )
`);
await db.query(
  `CREATE INDEX IF NOT EXISTS join_nonces_ip_created ON join_nonces (ip_hash, created_at)`
);
await db.query(`
  CREATE TABLE IF NOT EXISTS join_usage (
    day DATE NOT NULL,
    kind TEXT NOT NULL,
    language TEXT NOT NULL,
    country TEXT NOT NULL,
    hits INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, kind, language, country)
  )
`);
await db.query(`
  CREATE TABLE IF NOT EXISTS member_mandate_files (
    member_id INTEGER PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    content_type TEXT NOT NULL,
    content TEXT NOT NULL,
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);
await db.query(`
  CREATE TABLE IF NOT EXISTS bank_codes (
    blz CHAR(8) PRIMARY KEY,
    bic TEXT NOT NULL,
    name TEXT NOT NULL
  )
`);
await db.query(
  `CREATE INDEX IF NOT EXISTS mail_outbox_unsent ON mail_outbox (id) WHERE sent_at IS NULL`
);

const appRole = roleFromDatabaseUrl(databaseUrl);
if (appRole && /^[A-Za-z_][A-Za-z0-9_]*$/.test(appRole)) {
  const role = `"${appRole}"`;
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON meeting_protocols TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE meeting_protocols_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, DELETE ON document_notice_seen TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, DELETE ON rate_limits TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE rate_limits_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT ON error_log TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE error_log_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT ON mail_log TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE mail_log_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE ON sent_mails TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE sent_mails_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE ON presence TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, DELETE ON chat_messages TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE chat_messages_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, DELETE ON chat_mentions TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE chat_mentions_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE ON ledger_entries TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE ledger_entries_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE ON imported_statements TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE ON ledger_account_balances TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON statement_files TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE statement_files_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON members TO ${role}`);
  await db.query(`GRANT SELECT, INSERT ON member_mandate_files TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE members_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON member_numbers TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON member_lookup TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON mail_outbox TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE mail_outbox_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON join_nonces TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON join_usage TO ${role}`);
  await db.query(`GRANT SELECT ON bank_codes TO ${role}`);
}

const boardAreas = await db.query(`SELECT board_areas_seeded FROM settings WHERE id = 1`);
if (!boardAreas.rows[0]?.board_areas_seeded) {
  await db.query(`
    UPDATE users
    SET documents_access = 'write',
        mails_access = 'write'
    WHERE role_label ILIKE '%vorsitz%'
  `);
  await db.query(`UPDATE settings SET board_areas_seeded = TRUE WHERE id = 1`);
}

if (process.env.MEMBER_DATA_KEY) {
  const { decryptMember, encryptMember } = await import('../lib/member-secret.js');
  const stored = await db.query(`SELECT id, payload FROM members`);
  let stripped = 0;
  for (const row of stored.rows) {
    let data;
    try {
      data = decryptMember(row.payload);
    } catch {
      continue;
    }
    if (
      !data ||
      typeof data !== 'object' ||
      !Object.prototype.hasOwnProperty.call(data, 'mandateId')
    ) {
      continue;
    }
    const copy = { ...data };
    delete copy.mandateId;
    await db.query(`UPDATE members SET payload = $2 WHERE id = $1`, [row.id, encryptMember(copy)]);
    stripped += 1;
  }
  console.log(`Mandatsreferenz entfernt: ${stripped}`);
}

await db.end();

// Incremental numbered migrations (setup-db remains the full schema path).
const { spawnSync } = await import('child_process');
const migrate = spawnSync(process.execPath, [path.join(__dirname, 'migrate.mjs')], {
  stdio: 'inherit',
  env: process.env,
});
if (migrate.status !== 0) {
  process.exit(migrate.status || 1);
}

const lines = freshLinks.map((row) => {
  const right = row.canWrite ? 'schreiben' : 'lesen';
  const role = row.roleLabel ? ` (${row.roleLabel})` : '';
  return `${row.name}${role} [${right}]\n/${row.raw}`;
});
if (lines.length > 0 && process.env.CI !== 'true') {
  fs.writeFileSync('tokens.local.txt', `${lines.join('\n\n')}\n`);
}
console.log(`${freshLinks.length} neue Benutzer, Tokens nur als Hash in der Datenbank`);
