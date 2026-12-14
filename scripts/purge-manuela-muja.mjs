/**
 * One-shot: hard-delete unconfirmed test member "Manuela Muja"
 * (draft members + pending join_requests only). Never touches confirmed members.
 */
import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { fileURLToPath } from 'url';
import { decryptMember } from '../lib/member-secret.js';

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

const familyName = 'muja';
const givenName = 'manuela';

const url =
  process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL || process.env.DATABASE_URL || '';
if (!url) {
  console.error('DATABASE_URL_OWNER, DIRECT_URL, or DATABASE_URL is required.');
  process.exit(1);
}
if (!process.env.MEMBER_DATA_KEY) {
  console.error('MEMBER_DATA_KEY is required.');
  process.exit(1);
}

function norm(value) {
  return String(value ?? '')
    .trim()
    .toLocaleLowerCase('de')
    .replace(/\s+/g, ' ');
}

function matchesPerson(data) {
  const family = norm(data.familyName);
  const given = norm(data.givenName);
  const holder = norm(data.accountHolder);
  if (family === familyName && given === givenName) return true;
  if (holder === `${givenName} ${familyName}`) return true;
  if (holder === `${familyName} ${givenName}`) return true;
  if (holder.includes(familyName) && holder.includes(givenName)) return true;
  return false;
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();

try {
  const drafts = await client.query(
    `SELECT id, payload, confirmed_at, deleted_at
     FROM members
     WHERE deleted_at IS NULL AND confirmed_at IS NULL`
  );
  const pending = await client.query(
    `SELECT id, payload, expires_at FROM join_requests WHERE expires_at > NOW()`
  );

  console.log(`scanning drafts=${drafts.rowCount} join_requests=${pending.rowCount}`);

  let removedMembers = 0;
  for (const row of drafts.rows) {
    let data;
    try {
      data = decryptMember(row.payload);
    } catch (error) {
      console.error(`skip member ${row.id}: decrypt failed (${error.message})`);
      continue;
    }
    if (!matchesPerson(data)) continue;
    const deleted = await client.query(
      `DELETE FROM members
       WHERE id = $1 AND deleted_at IS NULL AND confirmed_at IS NULL
       RETURNING id`,
      [row.id]
    );
    if (deleted.rowCount === 0) {
      console.log(`skip member id=${row.id}: not unconfirmed or already gone`);
      continue;
    }
    await client.query(
      `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
       VALUES (NULL, 'System', 'mitglied_entfernt', $1)`,
      [
        `«m:${row.id}»Unbestätigtes Testmitglied ${data.accountHolder || 'Manuela Muja'} hard-deleted.`,
      ]
    );
    console.log(
      `purged draft member id=${row.id} holder=${data.accountHolder || `${data.givenName} ${data.familyName}`}`
    );
    removedMembers += 1;
  }

  let removedJoins = 0;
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
      [`«j:${row.id}»Unbestätigter Test-Beitritt ${data.accountHolder || 'Manuela Muja'} entfernt.`]
    );
    console.log(
      `deleted join_request id=${row.id} holder=${data.accountHolder || `${data.givenName} ${data.familyName}`}`
    );
    removedJoins += 1;
  }

  // Verify no remaining active match
  const leftDrafts = await client.query(
    `SELECT id, payload FROM members WHERE deleted_at IS NULL AND confirmed_at IS NULL`
  );
  const leftJoins = await client.query(
    `SELECT id, payload FROM join_requests WHERE expires_at > NOW()`
  );
  let stillThere = 0;
  for (const row of [...leftDrafts.rows, ...leftJoins.rows]) {
    try {
      if (matchesPerson(decryptMember(row.payload))) stillThere += 1;
    } catch {
      /* ignore */
    }
  }

  console.log(
    `done: purged_members=${removedMembers} purged_join_requests=${removedJoins} remaining_matches=${stillThere}`
  );
  if (stillThere > 0) process.exitCode = 3;
  else if (removedMembers + removedJoins === 0) process.exitCode = 2;
} finally {
  await client.end();
}
