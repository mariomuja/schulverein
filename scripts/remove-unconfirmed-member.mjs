/**
 * One-off / ops helper: remove an unconfirmed member (draft) or pending join request
 * by family/given name. Requires DATABASE_URL_OWNER (or DIRECT_URL/DATABASE_URL)
 * and MEMBER_DATA_KEY.
 *
 * Usage:
 *   FAMILY_NAME=Muja GIVEN_NAME=Yannick node scripts/remove-unconfirmed-member.mjs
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

const familyName = String(process.env.FAMILY_NAME ?? '')
  .trim()
  .toLocaleLowerCase('de');
const givenName = String(process.env.GIVEN_NAME ?? '')
  .trim()
  .toLocaleLowerCase('de');

if (!familyName || !givenName) {
  console.error('Set FAMILY_NAME and GIVEN_NAME (e.g. Muja / Yannick).');
  process.exit(1);
}

const url =
  process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL || process.env.DATABASE_URL || '';
if (!url) {
  console.error('DATABASE_URL_OWNER, DIRECT_URL, or DATABASE_URL is required.');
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
  const audits = await client.query(
    `SELECT id, action, detail, occurred_at
     FROM audit_log
     WHERE detail ILIKE $1 OR detail ILIKE $2
     ORDER BY occurred_at DESC
     LIMIT 50`,
    [`%${familyName}%`, `%${givenName}%`]
  );
  console.log(`audit hits: ${audits.rowCount}`);
  for (const row of audits.rows) {
    console.log(
      `- ${row.occurred_at?.toISOString?.() ?? row.occurred_at} ${row.action} ${row.detail}`
    );
  }

  const drafts = await client.query(
    `SELECT id, payload, confirmed_at, deleted_at
     FROM members
     WHERE deleted_at IS NULL AND confirmed_at IS NULL`
  );
  const pending = await client.query(
    `SELECT id, payload, expires_at FROM join_requests WHERE expires_at > NOW()`
  );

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
    await client.query(
      `UPDATE members SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL`,
      [row.id]
    );
    await client.query(
      `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
       VALUES (NULL, 'System', 'mitglied_entfernt', $1)`,
      [
        `«m:${row.id}»Testmitglied ${data.accountHolder || `${data.givenName} ${data.familyName}`} entfernt.`,
      ]
    );
    console.log(`soft-deleted draft member id=${row.id}`);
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
    console.log(`deleted pending join_request id=${row.id}`);
    removedJoins += 1;
  }

  // Fallback: audit markers «m:N» when decrypt of other rows is impossible but audit names the person
  if (removedMembers === 0) {
    for (const row of audits.rows) {
      const match = String(row.detail ?? '').match(/«m:(\d+)»/);
      if (!match) continue;
      const id = Number(match[1]);
      const updated = await client.query(
        `UPDATE members
         SET deleted_at = NOW()
         WHERE id = $1 AND deleted_at IS NULL AND confirmed_at IS NULL
         RETURNING id`,
        [id]
      );
      if (updated.rowCount > 0) {
        await client.query(
          `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
           VALUES (NULL, 'System', 'mitglied_entfernt', $1)`,
          [`«m:${id}»Testmitglied ${familyName}, ${givenName} entfernt.`]
        );
        console.log(`soft-deleted draft member id=${id} via audit marker`);
        removedMembers += 1;
      }
    }
  }

  console.log(`done: members=${removedMembers} join_requests=${removedJoins}`);
  if (removedMembers + removedJoins === 0) {
    process.exitCode = 2;
  }
} finally {
  await client.end();
}
