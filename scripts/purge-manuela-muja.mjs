/**
 * One-shot: hard-delete unconfirmed test member "Manuela Muja"
 * (draft members + pending join_requests only). Never touches confirmed members.
 *
 * Members are matched via plaintext account_holder (no MEMBER_DATA_KEY required).
 * join_requests need MEMBER_DATA_KEY to decrypt payloads when present.
 */
import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    if (process.env[match[1]] == null || process.env[match[1]] === '') {
      process.env[match[1]] = match[2];
    }
  }
}

loadEnv(path.join(root, '.env.local'));

const url =
  process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL || process.env.DATABASE_URL || '';
if (!url) {
  console.error('DATABASE_URL_OWNER, DIRECT_URL, or DATABASE_URL is required.');
  process.exit(1);
}

function fold(value) {
  return String(value ?? '')
    .trim()
    .toLocaleLowerCase('de')
    .replace(/\s+/g, ' ');
}

function matchesHolder(value) {
  const holder = fold(value);
  if (!holder) return false;
  if (holder === 'manuela muja' || holder === 'muja manuela') return true;
  if (holder === 'muja, manuela' || holder === 'manuela, muja') return true;
  return holder.includes('manuela') && holder.includes('muja');
}

function matchesPerson(data) {
  const family = fold(data.familyName);
  const given = fold(data.givenName);
  if (family === 'muja' && given === 'manuela') return true;
  return matchesHolder(data.accountHolder);
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();

try {
  const drafts = await client.query(
    `SELECT id, account_holder
     FROM members
     WHERE deleted_at IS NULL AND confirmed_at IS NULL`
  );
  console.log(`scanning unconfirmed drafts=${drafts.rowCount}`);

  let removedMembers = 0;
  for (const row of drafts.rows) {
    if (!matchesHolder(row.account_holder)) continue;
    const deleted = await client.query(
      `DELETE FROM members
       WHERE id = $1 AND deleted_at IS NULL AND confirmed_at IS NULL
       RETURNING id, account_holder`,
      [row.id]
    );
    if (deleted.rowCount === 0) continue;
    await client.query(
      `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
       VALUES (NULL, 'System', 'mitglied_entfernt', $1)`,
      [
        `«m:${row.id}»Unbestätigtes Testmitglied ${row.account_holder || 'Manuela Muja'} hard-deleted.`,
      ]
    );
    console.log(`purged draft member id=${row.id} holder=${row.account_holder}`);
    removedMembers += 1;
  }

  let removedJoins = 0;
  if (process.env.MEMBER_DATA_KEY) {
    const { decryptMember } = await import('../lib/member-secret.js');
    const pending = await client.query(
      `SELECT id, payload FROM join_requests WHERE expires_at > NOW()`
    );
    console.log(`scanning join_requests=${pending.rowCount}`);
    for (const row of pending.rows) {
      let data;
      try {
        data = decryptMember(row.payload);
      } catch (error) {
        console.error(`skip join_request ${row.id}: decrypt failed (${error.message})`);
        continue;
      }
      if (!matchesPerson(data)) continue;
      await client.query(`DELETE FROM join_requests WHERE id = $1`, [row.id]);
      await client.query(
        `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
         VALUES (NULL, 'System', 'beitritt_entfernt', $1)`,
        [
          `«j:${row.id}»Unbestätigter Test-Beitritt ${data.accountHolder || 'Manuela Muja'} entfernt.`,
        ]
      );
      console.log(`deleted join_request id=${row.id} holder=${data.accountHolder}`);
      removedJoins += 1;
    }
  } else {
    const pending = await client.query(
      `SELECT count(*)::int AS n FROM join_requests WHERE expires_at > NOW()`
    );
    console.log(
      `MEMBER_DATA_KEY missing: skipped decrypt of ${pending.rows[0]?.n ?? 0} pending join_requests`
    );
  }

  // Confirmed test member: soft-delete (board delete path), never hard-delete confirmed rows.
  let softDeleted = 0;
  const confirmedHits = await client.query(
    `SELECT id, account_holder
     FROM members
     WHERE deleted_at IS NULL
       AND confirmed_at IS NOT NULL
       AND (
         account_holder ILIKE '%manuela%muja%'
         OR account_holder ILIKE '%muja%manuela%'
       )`
  );
  for (const row of confirmedHits.rows) {
    if (!matchesHolder(row.account_holder)) continue;
    const updated = await client.query(
      `UPDATE members
       SET deleted_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL AND confirmed_at IS NOT NULL
       RETURNING id, account_holder`,
      [row.id]
    );
    if (updated.rowCount === 0) continue;
    await client.query(
      `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
       VALUES (NULL, 'System', 'mitglied_entfernt', $1)`,
      [`«m:${row.id}»Testmitglied ${row.account_holder} soft-deleted (confirmed).`]
    );
    console.log(`soft-deleted confirmed test member id=${row.id} holder=${row.account_holder}`);
    softDeleted += 1;
  }

  const remaining = await client.query(
    `SELECT id, account_holder, confirmed_at IS NOT NULL AS confirmed
     FROM members
     WHERE deleted_at IS NULL
       AND (
         account_holder ILIKE '%manuela%muja%'
         OR account_holder ILIKE '%muja%manuela%'
       )`
  );

  console.log(
    `done: purged_members=${removedMembers} purged_join_requests=${removedJoins} soft_deleted_confirmed=${softDeleted} remaining_active=${remaining.rowCount}`
  );
  for (const row of remaining.rows) {
    console.log(`REMAINING id=${row.id} holder=${row.account_holder} confirmed=${row.confirmed}`);
  }
  if (remaining.rowCount > 0) process.exitCode = 3;
  else if (removedMembers + removedJoins + softDeleted === 0) process.exitCode = 2;
} finally {
  await client.end();
}
