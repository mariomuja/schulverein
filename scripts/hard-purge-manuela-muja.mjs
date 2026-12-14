/**
 * Hard-delete ALL Manuela Muja test member rows (confirmed, draft, or soft-deleted).
 * Soft-deleted confirmed members otherwise count as Austritt in membership stats.
 *
 * Requires DATABASE_URL_OWNER (or DIRECT_URL / DATABASE_URL).
 * MEMBER_DATA_KEY optional: used to match encrypted payloads / join_requests.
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

const ssl = process.env.DATABASE_SSL === 'disable' ? false : { rejectUnauthorized: true };
const client = new pg.Client({ connectionString: url, ssl });
await client.connect();

let decryptMember = null;
if (process.env.MEMBER_DATA_KEY) {
  ({ decryptMember } = await import('../lib/member-secret.js'));
}

try {
  const before = await client.query(
    `SELECT id, account_holder,
            confirmed_at IS NOT NULL AS confirmed,
            deleted_at IS NOT NULL AS soft_deleted,
            confirmed_at, deleted_at
     FROM members
     WHERE account_holder ILIKE '%manuela%muja%'
        OR account_holder ILIKE '%muja%manuela%'
     ORDER BY id`
  );
  console.log('before_holder_matches', JSON.stringify(before.rows, null, 2));

  const ids = new Set(before.rows.map((row) => Number(row.id)));

  if (decryptMember) {
    const all = await client.query(
      `SELECT id, account_holder, payload,
              confirmed_at IS NOT NULL AS confirmed,
              deleted_at IS NOT NULL AS soft_deleted
       FROM members
       ORDER BY id`
    );
    for (const row of all.rows) {
      if (ids.has(Number(row.id))) continue;
      try {
        if (matchesPerson(decryptMember(row.payload))) ids.add(Number(row.id));
      } catch (error) {
        console.error(`skip decrypt member ${row.id}: ${error.message}`);
      }
    }
  }

  console.log(`target_member_ids=${[...ids].sort((a, b) => a - b).join(',') || '(none)'}`);

  await client.query('BEGIN');
  let removedMembers = 0;
  let removedJoins = 0;
  try {
    for (const id of ids) {
      const deleted = await client.query(
        `DELETE FROM members
         WHERE id = $1
         RETURNING id, account_holder,
                   confirmed_at IS NOT NULL AS confirmed,
                   deleted_at IS NOT NULL AS soft_deleted`,
        [id]
      );
      if (deleted.rowCount === 0) continue;
      const row = deleted.rows[0];
      // audit_log is append-only (frozen); insert a note, cannot erase older soft-delete rows.
      await client.query(
        `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
         VALUES (NULL, 'System', 'mitglied_entfernt', $1)`,
        [
          `«m:${row.id}»Testmitglied Manuela Muja hard-purged (confirmed=${row.confirmed}, soft_deleted=${row.soft_deleted}). No Austritt count.`,
        ]
      );
      console.log(
        `hard_deleted member id=${row.id} holder=${row.account_holder} confirmed=${row.confirmed} soft_deleted=${row.soft_deleted}`
      );
      removedMembers += 1;
    }

    if (decryptMember) {
      const pending = await client.query(`SELECT id, payload FROM join_requests`);
      for (const row of pending.rows) {
        let data;
        try {
          data = decryptMember(row.payload);
        } catch (error) {
          console.error(`skip join_request ${row.id}: ${error.message}`);
          continue;
        }
        if (!matchesPerson(data)) continue;
        await client.query(`DELETE FROM join_requests WHERE id = $1`, [row.id]);
        await client.query(
          `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
           VALUES (NULL, 'System', 'beitritt_entfernt', $1)`,
          [
            `«j:${row.id}»Test-Beitritt Manuela Muja hard-purged (${data.accountHolder || 'Manuela Muja'}).`,
          ]
        );
        console.log(`hard_deleted join_request id=${row.id}`);
        removedJoins += 1;
      }
    } else {
      console.log('MEMBER_DATA_KEY missing: skipped join_requests decrypt scan');
    }

    await client.query('COMMIT');
    console.log(`done purged_members=${removedMembers} purged_join_requests=${removedJoins}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }

  const after = await client.query(
    `SELECT id, account_holder,
            confirmed_at IS NOT NULL AS confirmed,
            deleted_at IS NOT NULL AS soft_deleted
     FROM members
     WHERE account_holder ILIKE '%manuela%muja%'
        OR account_holder ILIKE '%muja%manuela%'
     ORDER BY id`
  );
  console.log('after_holder_matches', JSON.stringify(after.rows, null, 2));

  let payloadHits = 0;
  if (decryptMember) {
    const remaining = await client.query(`SELECT id, payload FROM members ORDER BY id`);
    for (const row of remaining.rows) {
      try {
        if (matchesPerson(decryptMember(row.payload))) {
          payloadHits += 1;
          console.log(`payload_match_remaining id=${row.id}`);
        }
      } catch (error) {
        console.error(`skip decrypt member ${row.id}: ${error.message}`);
      }
    }
  }
  console.log(`remaining_payload_matches=${payloadHits}`);

  // Austritt stats source: confirmed members with deleted_at
  const austritt = await client.query(
    `SELECT count(*)::int AS n
     FROM members
     WHERE confirmed_at IS NOT NULL
       AND deleted_at IS NOT NULL
       AND (
         account_holder ILIKE '%manuela%muja%'
         OR account_holder ILIKE '%muja%manuela%'
       )`
  );
  console.log(`remaining_austritt_candidates=${austritt.rows[0].n}`);

  const ok = after.rowCount === 0 && austritt.rows[0].n === 0 && payloadHits === 0;
  console.log(
    JSON.stringify({
      confirm: ok ? 'ZERO_ROWS_NO_AUSTRITT' : 'LEFTOVERS_REMAIN',
      member_holder_rows: after.rowCount,
      payload_matches: payloadHits,
      austritt_candidates: austritt.rows[0].n,
      purged_members: removedMembers,
      purged_join_requests: removedJoins,
    })
  );

  if (!ok) {
    process.exitCode = 3;
  } else if (removedMembers === 0) {
    // Already purged on an earlier run — success for re-runs / merge commits.
    console.log('already_absent: no Manuela Muja member rows left to delete');
  }
} catch (error) {
  console.error(error.message ?? error);
  process.exitCode = 1;
} finally {
  await client.end();
}
