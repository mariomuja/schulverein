/**
 * Remove the open duplicate seed of the Thomas Präsent application (id 18),
 * created when setup-db re-seeded after the original applicant was changed.
 * Keeps the sealed original (id 1) and its Beleg intact.
 *
 * Requires DATABASE_URL_OWNER (or DIRECT_URL / DATABASE_URL).
 */
import pg from 'pg';

const url =
  process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL || process.env.DATABASE_URL || '';
if (!url) {
  console.error('DATABASE_URL_OWNER, DIRECT_URL, or DATABASE_URL is required.');
  process.exit(1);
}

const purpose = 'präsent für thomas als dank für die tätigkeit als schatzmeister';
const ssl = process.env.DATABASE_SSL === 'disable' ? false : { rejectUnauthorized: true };
const client = new pg.Client({ connectionString: url, ssl });
await client.connect();

const matches = await client.query(
  `SELECT a.id,
          a.applicant,
          a.voting_closed,
          a.created_at,
          EXISTS (SELECT 1 FROM vote_records r WHERE r.application_id = a.id) AS has_vote_record,
          (SELECT count(*)::int FROM application_files f WHERE f.application_id = a.id) AS file_count,
          (SELECT count(*)::int FROM votes v WHERE v.application_id = a.id) AS vote_count
   FROM applications a
   WHERE a.purpose = $1
     AND a.application_date = DATE '2026-11-10'
   ORDER BY a.id`,
  [purpose]
);

console.log('before', JSON.stringify(matches.rows, null, 2));

const sealed = matches.rows.filter((row) => row.voting_closed || row.has_vote_record);
const openDupes = matches.rows.filter(
  (row) => !row.voting_closed && !row.has_vote_record && row.file_count === 0
);

if (sealed.length === 0) {
  console.error('Refusing to delete: no sealed original Thomas Antrag found.');
  await client.end();
  process.exit(1);
}

if (openDupes.length === 0) {
  console.log('No open duplicate seed to remove.');
  await client.end();
  process.exit(0);
}

await client.query('BEGIN');
try {
  for (const dupe of openDupes) {
    const votes = await client.query(`DELETE FROM votes WHERE application_id = $1`, [dupe.id]);
    const apps = await client.query(
      `DELETE FROM applications a
       WHERE a.id = $1
         AND a.voting_closed = FALSE
         AND NOT EXISTS (SELECT 1 FROM vote_records r WHERE r.application_id = a.id)
         AND NOT EXISTS (SELECT 1 FROM application_files f WHERE f.application_id = a.id)
       RETURNING id, applicant, purpose, amount_cents, application_date::text AS application_date`,
      [dupe.id]
    );
    if (apps.rowCount === 0) {
      throw new Error(`Could not delete application ${dupe.id}`);
    }
    await client.query(
      `INSERT INTO audit_log (actor_user_id, actor_name, action, application_id, detail)
       VALUES (NULL, 'System', 'antrag_entfernt', $1, $2)`,
      [
        dupe.id,
        `Offenes Seed-Duplikat zum abgeschlossenen Präsent-für-Thomas-Antrag entfernt (Stimmen ${votes.rowCount}). Original bleibt id ${sealed.map((row) => row.id).join(',')}.`,
      ]
    );
    console.log(
      'removed',
      JSON.stringify({ ...apps.rows[0], votesDeleted: votes.rowCount }, null, 2)
    );
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  console.error(error.message ?? error);
  await client.end();
  process.exit(1);
}

const after = await client.query(
  `SELECT a.id, a.applicant, a.voting_closed,
          EXISTS (SELECT 1 FROM vote_records r WHERE r.application_id = a.id) AS has_vote_record,
          (SELECT count(*)::int FROM application_files f WHERE f.application_id = a.id) AS file_count
   FROM applications a
   WHERE a.purpose = $1
     AND a.application_date = DATE '2026-11-10'
   ORDER BY a.id`,
  [purpose]
);
console.log('after', JSON.stringify(after.rows, null, 2));
await client.end();
