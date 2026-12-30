import fs from 'fs';
import pg from 'pg';
import { roleFromDatabaseUrl } from './db-role.mjs';
import { templateDefaults } from '../lib/mail-templates.mjs';

for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (match && process.env[match[1]] == null) {
    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] = value;
  }
}

if (!process.env.DATABASE_URL_OWNER) {
  console.error('DATABASE_URL_OWNER fehlt');
  process.exit(1);
}

const db = new pg.Client({
  connectionString: process.env.DATABASE_URL_OWNER,
  ssl: { rejectUnauthorized: true },
});
await db.connect();

await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS members_access TEXT NOT NULL DEFAULT 'none'`
);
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
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS emails_access TEXT NOT NULL DEFAULT 'read'`
);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS ledger_access TEXT NOT NULL DEFAULT 'read'`
);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS backup_access TEXT NOT NULL DEFAULT 'write'`
);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS applications_access TEXT NOT NULL DEFAULT ''`
);
await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ`);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS stats_access TEXT NOT NULL DEFAULT 'read'`
);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS join_duplicate_check BOOLEAN NOT NULL DEFAULT TRUE`
);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS board_areas_seeded BOOLEAN NOT NULL DEFAULT FALSE`
);
await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS login_count INTEGER NOT NULL DEFAULT 0`);
await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS token_hint_pending BOOLEAN NOT NULL DEFAULT TRUE`
);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS members_access_seeded BOOLEAN NOT NULL DEFAULT FALSE`
);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS members_tab_limited BOOLEAN NOT NULL DEFAULT FALSE`
);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS members_demo_editors BOOLEAN NOT NULL DEFAULT FALSE`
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

const appRole = roleFromDatabaseUrl(process.env.DATABASE_URL);
if (appRole && /^[A-Za-z_][A-Za-z0-9_]*$/.test(appRole)) {
  const role = `"${appRole}"`;
  await db.query(`GRANT SELECT, UPDATE ON users TO ${role}`);
  await db.query(`GRANT SELECT, UPDATE ON settings TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON members TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE members_id_seq TO ${role}`);
}

await db.query(
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS join_link BOOLEAN NOT NULL DEFAULT FALSE`
);
await db.query(
  `CREATE UNIQUE INDEX IF NOT EXISTS users_one_join_link ON users (join_link) WHERE join_link`
);
await db.query(`
  CREATE TABLE IF NOT EXISTS join_requests (
    id SERIAL PRIMARY KEY,
    payload TEXT NOT NULL,
    confirm_hash TEXT NOT NULL UNIQUE,
    email_hash TEXT NOT NULL,
    ip_hash TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
  )
`);
await db.query(`ALTER TABLE join_requests ALTER COLUMN user_id DROP NOT NULL`);
await db.query(
  `CREATE INDEX IF NOT EXISTS join_requests_ip_created ON join_requests (ip_hash, created_at)`
);
await db.query(
  `CREATE INDEX IF NOT EXISTS join_requests_email_created ON join_requests (email_hash, created_at)`
);
await db.query(
  `ALTER TABLE join_requests ADD COLUMN IF NOT EXISTS resend_count INTEGER NOT NULL DEFAULT 0`
);
await db.query(`ALTER TABLE join_requests ADD COLUMN IF NOT EXISTS resend_handle_hash TEXT`);
await db.query(
  `CREATE UNIQUE INDEX IF NOT EXISTS join_requests_resend_handle ON join_requests (resend_handle_hash)`
);
await db.query(`
  CREATE TABLE IF NOT EXISTS mail_log (
    id SERIAL PRIMARY KEY,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    purpose TEXT NOT NULL,
    outcome TEXT NOT NULL,
    stage TEXT NOT NULL,
    smtp_code TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    recipient_mask TEXT NOT NULL
  )
`);
await db.query(`CREATE INDEX IF NOT EXISTS mail_log_occurred_at ON mail_log (occurred_at DESC)`);
await db.query(`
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
    UNIQUE (mailbox, uid)
  )
`);
await db.query(`CREATE INDEX IF NOT EXISTS sent_mails_sent_at ON sent_mails (sent_at DESC)`);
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
  CREATE OR REPLACE FUNCTION schulverein_protect_join_user()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $fn$
  BEGIN
    IF TG_OP = 'DELETE' THEN
      IF OLD.join_link THEN
        RAISE EXCEPTION 'beitrittslink bleibt';
      END IF;
      RETURN OLD;
    END IF;
    IF OLD.join_link THEN
      IF NEW.name IS DISTINCT FROM OLD.name
         OR NEW.role_label IS DISTINCT FROM OLD.role_label
         OR NEW.can_write IS DISTINCT FROM OLD.can_write
         OR NEW.members_access IS DISTINCT FROM OLD.members_access
         OR NEW.documents_access IS DISTINCT FROM OLD.documents_access
         OR NEW.changes_access IS DISTINCT FROM OLD.changes_access
         OR NEW.mails_access IS DISTINCT FROM OLD.mails_access
         OR NEW.stats_access IS DISTINCT FROM OLD.stats_access
         OR NEW.emails_access IS DISTINCT FROM OLD.emails_access
         OR NEW.applications_access IS DISTINCT FROM OLD.applications_access
         OR NEW.ledger_access IS DISTINCT FROM OLD.ledger_access
         OR NEW.backup_access IS DISTINCT FROM OLD.backup_access
         OR NEW.is_treasurer IS DISTINCT FROM OLD.is_treasurer
         OR NEW.sort_order IS DISTINCT FROM OLD.sort_order
         OR NEW.join_link IS DISTINCT FROM OLD.join_link THEN
        RAISE EXCEPTION 'beitrittslink bleibt';
      END IF;
    ELSIF NEW.join_link THEN
      RAISE EXCEPTION 'beitrittslink bleibt';
    END IF;
    RETURN NEW;
  END;
  $fn$
`);
await db.query(`DROP TRIGGER IF EXISTS schulverein_protect_join_user ON users`);
await db.query(`
  CREATE TRIGGER schulverein_protect_join_user
  BEFORE UPDATE OR DELETE ON users
  FOR EACH ROW
  EXECUTE FUNCTION schulverein_protect_join_user()
`);

const joinUser = await db.query(`SELECT id FROM users WHERE join_link = TRUE`);
if (joinUser.rowCount === 0) {
  const named = await db.query(`SELECT id FROM users WHERE name = 'Neues Mitglied'`);
  if (named.rowCount > 0) {
    console.error('Beitrittsnutzer nicht angelegt, der Name ist belegt');
    process.exit(1);
  }
  await db.query(`
    INSERT INTO users (
      name, role_label, can_write, members_access, is_treasurer, sort_order,
      login_token, token_hint_pending, join_link
    )
    VALUES (
      'Neues Mitglied', 'Beitrittslink', FALSE, 'none', FALSE,
      (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM users),
      NULL, FALSE, TRUE
    )
  `);
}

await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS member_lookup_ready BOOLEAN NOT NULL DEFAULT FALSE`
);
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
await db.query(
  `CREATE INDEX IF NOT EXISTS mail_outbox_unsent ON mail_outbox (id) WHERE sent_at IS NULL`
);

if (appRole && /^[A-Za-z_][A-Za-z0-9_]*$/.test(appRole)) {
  const role = `"${appRole}"`;
  await db.query(`GRANT SELECT, INSERT ON member_mandate_files TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON member_numbers TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON member_lookup TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON mail_outbox TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE mail_outbox_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON join_requests TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE join_requests_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON join_nonces TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON join_usage TO ${role}`);
  await db.query(`GRANT SELECT, INSERT ON mail_log TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE mail_log_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE ON sent_mails TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE sent_mails_id_seq TO ${role}`);
}

await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS confirm_hash TEXT`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS confirm_expires_at TIMESTAMPTZ`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS confirmation_note TEXT`);
await db.query(
  `CREATE UNIQUE INDEX IF NOT EXISTS members_confirm_hash ON members (confirm_hash) WHERE confirm_hash IS NOT NULL`
);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS members_confirmed_backfill BOOLEAN NOT NULL DEFAULT FALSE`
);
const backfill = await db.query(`SELECT members_confirmed_backfill FROM settings WHERE id = 1`);
if (!backfill.rows[0]?.members_confirmed_backfill) {
  await db.query(
    `UPDATE members SET confirmed_at = COALESCE(created_at, NOW()) WHERE confirmed_at IS NULL`
  );
  await db.query(`UPDATE settings SET members_confirmed_backfill = TRUE WHERE id = 1`);
}

await db.query(`
  CREATE TABLE IF NOT EXISTS mail_templates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    sort_order INTEGER NOT NULL
  )
`);
for (const template of templateDefaults) {
  await db.query(
    `INSERT INTO mail_templates (id, name, subject, body, sort_order)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (id) DO NOTHING`,
    [template.id, template.name, template.subject, template.body, template.sortOrder]
  );
}
if (appRole && /^[A-Za-z_][A-Za-z0-9_]*$/.test(appRole)) {
  await db.query(`GRANT SELECT, INSERT, UPDATE ON mail_templates TO "${appRole}"`);
}

await db.query(`
  CREATE TABLE IF NOT EXISTS presence (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    typing_at TIMESTAMPTZ
  )
`);
await db.query(`ALTER TABLE presence ADD COLUMN IF NOT EXISTS typing_at TIMESTAMPTZ`);
await db.query(`
  CREATE TABLE IF NOT EXISTS chat_messages (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);
await db.query(`CREATE INDEX IF NOT EXISTS chat_messages_created_at ON chat_messages (created_at)`);
await db.query(`
  CREATE TABLE IF NOT EXISTS chat_mentions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message_id INTEGER NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, message_id)
  )
`);
if (appRole && /^[A-Za-z_][A-Za-z0-9_]*$/.test(appRole)) {
  await db.query(`GRANT SELECT, INSERT, UPDATE ON presence TO "${appRole}"`);
  await db.query(`GRANT SELECT, INSERT, DELETE ON chat_messages TO "${appRole}"`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE chat_messages_id_seq TO "${appRole}"`);
  await db.query(`GRANT SELECT, INSERT, DELETE ON chat_mentions TO "${appRole}"`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE chat_mentions_id_seq TO "${appRole}"`);
}

await db.query(`
  CREATE TABLE IF NOT EXISTS bank_codes (
    blz CHAR(8) PRIMARY KEY,
    bic TEXT NOT NULL,
    name TEXT NOT NULL
  )
`);
if (appRole && /^[A-Za-z_][A-Za-z0-9_]*$/.test(appRole)) {
  await db.query(`GRANT SELECT ON bank_codes TO "${appRole}"`);
}

await db.query(`
  CREATE TABLE IF NOT EXISTS invitation_deliveries (
    batch_hash TEXT NOT NULL,
    email_hash TEXT NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (batch_hash, email_hash)
  )
`);
if (appRole && /^[A-Za-z_][A-Za-z0-9_]*$/.test(appRole)) {
  await db.query(`GRANT SELECT, INSERT ON invitation_deliveries TO "${appRole}"`);
}

if (process.env.DATABASE_URL) {
  const app = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: true },
  });
  await app.connect();
  try {
    await app.query('BEGIN');
    await app.query(`INSERT INTO join_nonces (nonce_hash, ip_hash) VALUES ('probe', 'probe')`);
    await app.query('ROLLBACK');
    await app.query('BEGIN');
    await app.query(
      `INSERT INTO invitation_deliveries (batch_hash, email_hash) VALUES ('probe', 'probe')`
    );
    await app.query('ROLLBACK');
    await app.query('BEGIN');
    let blocked = false;
    try {
      await app.query(`UPDATE users SET role_label = 'anders' WHERE join_link = TRUE`);
    } catch (error) {
      blocked = String(error?.message ?? '').includes('beitrittslink bleibt');
    }
    await app.query('ROLLBACK');
    if (!blocked) {
      console.error('Beitrittsnutzer ist nicht geschuetzt');
      process.exit(1);
    }
  } finally {
    await app.end();
  }
}

await db.query(`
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
  $$
`);
await db.query(`DROP TABLE IF EXISTS donation_entries`);
await db.query(`ALTER TABLE applications DROP COLUMN IF EXISTS pot_id`);
await db.query(`DROP TABLE IF EXISTS donation_pots`);
await db.query(`ALTER TABLE users DROP CONSTRAINT IF EXISTS users_pots_access_check`);
await db.query(`ALTER TABLE users DROP COLUMN IF EXISTS pots_access`);

await db.query(`
  CREATE OR REPLACE FUNCTION schulverein_valid_iban(value TEXT)
  RETURNS BOOLEAN
  LANGUAGE plpgsql
  IMMUTABLE
  AS $$
  DECLARE
    compact TEXT;
    country TEXT;
    rearranged TEXT;
    remainder INT := 0;
    index INT;
    digit_index INT;
    piece TEXT;
    digits TEXT;
  BEGIN
    compact := upper(regexp_replace(coalesce(value, ''), '[^A-Za-z0-9]', '', 'g'));
    IF compact !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' THEN
      RETURN FALSE;
    END IF;
    country := substring(compact FROM 1 FOR 2);
    IF country NOT IN (
      'AD','AL','AT','AX','BE','BG','BL','CH','CY','CZ','DE','DK','EE','ES','FI','FR',
      'GB','GF','GI','GP','GR','HR','HU','IE','IS','IT','LI','LT','LU','LV','MC','MD',
      'ME','MF','MK','MQ','MT','NL','NO','PL','PM','PT','RE','RO','RS','SE','SI','SK',
      'SM','VA','YT'
    ) THEN
      RETURN FALSE;
    END IF;
    rearranged := substring(compact FROM 5) || substring(compact FROM 1 FOR 4);
    FOR index IN 1..length(rearranged) LOOP
      piece := substring(rearranged FROM index FOR 1);
      IF piece BETWEEN 'A' AND 'Z' THEN
        digits := (ascii(piece) - 55)::TEXT;
      ELSE
        digits := piece;
      END IF;
      FOR digit_index IN 1..length(digits) LOOP
        remainder := (remainder * 10 + ascii(substring(digits FROM digit_index FOR 1)) - 48) % 97;
      END LOOP;
    END LOOP;
    RETURN remainder = 1;
  END;
  $$
`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS joined_on DATE`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS account_holder TEXT`);
await db.query(`ALTER TABLE members ADD COLUMN IF NOT EXISTS iban TEXT`);
await db.query(`
  CREATE OR REPLACE FUNCTION schulverein_member_pflicht()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF TG_OP = 'INSERT'
       OR NEW.payload IS DISTINCT FROM OLD.payload
       OR NEW.joined_on IS DISTINCT FROM OLD.joined_on
       OR NEW.account_holder IS DISTINCT FROM OLD.account_holder
       OR NEW.iban IS DISTINCT FROM OLD.iban THEN
      IF btrim(coalesce(NEW.account_holder, '')) = ''
         OR NOT schulverein_valid_iban(NEW.iban) THEN
        RAISE EXCEPTION 'pflicht: kontoinhaber und gueltige iban';
      END IF;
    END IF;
    RETURN NEW;
  END;
  $$
`);
await db.query(`DROP TRIGGER IF EXISTS schulverein_member_pflicht ON members`);
await db.query(`
  CREATE TRIGGER schulverein_member_pflicht
  BEFORE INSERT OR UPDATE ON members
  FOR EACH ROW
  EXECUTE FUNCTION schulverein_member_pflicht()
`);

const { decryptMember } = await import('../lib/member-secret.js');
const { validSepaIban, cleanIban } = await import('../lib/iban.mjs');
const stored = await db.query(`SELECT id, payload FROM members`);
let filled = 0;
let open = 0;
for (const row of stored.rows) {
  let data = {};
  try {
    data = decryptMember(row.payload);
  } catch {
    open += 1;
    continue;
  }
  const accountHolder =
    String(data.accountHolder ?? '').trim() ||
    [data.givenName, data.familyName].filter(Boolean).join(' ').trim();
  const joinedOn = String(data.joinedOn ?? '').trim();
  const iban = cleanIban(data.iban);
  if (!accountHolder || !validSepaIban(iban)) {
    open += 1;
    continue;
  }
  const joined = /^\d{4}-\d{2}-\d{2}$/.test(joinedOn) ? joinedOn : null;
  await db.query(
    `UPDATE members SET joined_on = $2, account_holder = $3, iban = $4 WHERE id = $1`,
    [row.id, joined, accountHolder, iban]
  );
  filled += 1;
}
console.log(`Pflichtfelder gesetzt: ${filled}, noch offen: ${open}`);

const boardAreas = await db.query(`SELECT board_areas_seeded FROM settings WHERE id = 1`);
if (!boardAreas.rows[0]?.board_areas_seeded) {
  await db.query(`
    UPDATE users
    SET documents_access = 'write',
        mails_access = 'write'
    WHERE join_link = FALSE
      AND role_label ILIKE '%vorsitz%'
  `);
  await db.query(`UPDATE settings SET board_areas_seeded = TRUE WHERE id = 1`);
}
await db.query(`
  UPDATE users
  SET changes_access = 'read'
  WHERE changes_access = 'write'
    AND COALESCE(join_link, FALSE) = FALSE
`);
await db.query(`
  UPDATE users
  SET stats_access = 'read'
  WHERE stats_access = 'write'
    AND COALESCE(join_link, FALSE) = FALSE
`);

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
await db.query(`
  CREATE TABLE IF NOT EXISTS statement_files (
    id SERIAL PRIMARY KEY,
    file_name TEXT NOT NULL,
    content_type TEXT NOT NULL,
    content BYTEA NOT NULL,
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);
await db.query(
  `ALTER TABLE statement_files ADD COLUMN IF NOT EXISTS account_numbers TEXT NOT NULL DEFAULT ''`
);
await db.query(
  `ALTER TABLE statement_files ADD COLUMN IF NOT EXISTS statement_years TEXT NOT NULL DEFAULT ''`
);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS ledger_access_seeded BOOLEAN NOT NULL DEFAULT FALSE`
);
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS ledger_balance_cents INTEGER NOT NULL DEFAULT 2570455`
);
const ledgerSeed = await db.query(`SELECT ledger_access_seeded FROM settings WHERE id = 1`);
if (!ledgerSeed.rows[0]?.ledger_access_seeded) {
  await db.query(`UPDATE users SET ledger_access = 'read'`);
  await db.query(`UPDATE settings SET ledger_access_seeded = TRUE WHERE id = 1`);
}
await db.query(
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS backup_access_seeded BOOLEAN NOT NULL DEFAULT FALSE`
);
const backupSeed = await db.query(`SELECT backup_access_seeded FROM settings WHERE id = 1`);
if (!backupSeed.rows[0]?.backup_access_seeded) {
  await db.query(`UPDATE users SET backup_access = 'write'`);
  await db.query(`UPDATE settings SET backup_access_seeded = TRUE WHERE id = 1`);
}
if (appRole && /^[A-Za-z_][A-Za-z0-9_]*$/.test(appRole)) {
  const role = `"${appRole}"`;
  await db.query(`GRANT SELECT, INSERT, UPDATE ON ledger_entries TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE ledger_entries_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE ON imported_statements TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE ON ledger_account_balances TO ${role}`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON statement_files TO ${role}`);
  await db.query(`GRANT USAGE, SELECT ON SEQUENCE statement_files_id_seq TO ${role}`);
  await db.query(`GRANT SELECT, UPDATE ON users TO ${role}`);
}

await db.end();
console.log('Mitgliedertabelle bereit');
