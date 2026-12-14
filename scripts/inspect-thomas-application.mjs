/**
 * Read-only inspect of the Thomas Präsent application and related audit/files.
 * Requires DATABASE_URL (or DATABASE_URL_OWNER / DIRECT_URL).
 */
import pg from 'pg';

const url =
  process.env.DATABASE_URL || process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL || '';
if (!url) {
  console.error('DATABASE_URL, DATABASE_URL_OWNER, or DIRECT_URL is required.');
  process.exit(1);
}

const ssl = process.env.DATABASE_SSL === 'disable' ? false : { rejectUnauthorized: true };
const client = new pg.Client({ connectionString: url, ssl });
await client.connect();

const purposeNeedle = '%thomas%';
const apps = await client.query(
  `SELECT a.id,
          a.application_date::text AS application_date,
          a.applicant,
          a.purpose,
          a.amount_cents,
          a.voting_closed,
          a.created_at,
          a.payment_target,
          a.payment_holder,
          (a.payment_iban IS NOT NULL AND length(a.payment_iban) > 0) AS has_payment_iban,
          (a.payment_snippet IS NOT NULL) AS has_payment_snippet,
          EXISTS (SELECT 1 FROM vote_records r WHERE r.application_id = a.id) AS has_vote_record,
          (SELECT count(*)::int FROM application_files f WHERE f.application_id = a.id) AS file_count,
          (SELECT count(*)::int FROM votes v WHERE v.application_id = a.id) AS vote_count
   FROM applications a
   WHERE a.purpose ILIKE $1
      OR a.purpose ILIKE '%präsent%'
      OR a.purpose ILIKE '%praesent%'
      OR a.purpose ILIKE '%schatzmeister%'
   ORDER BY a.id`,
  [purposeNeedle]
);

console.log('=== MATCHING APPLICATIONS ===');
console.log(JSON.stringify(apps.rows, null, 2));

for (const app of apps.rows) {
  console.log(`\n=== APPLICATION ${app.id} DETAIL ===`);
  const record = await client.query(
    `SELECT id, closed_at, closed_by_name, closed_by_role, application_date::text,
            applicant, purpose, amount_cents, eligible_count, yes_count, no_count,
            approved, adopted, left(proof, 16) AS proof_prefix
     FROM vote_records WHERE application_id = $1`,
    [app.id]
  );
  console.log('vote_records', JSON.stringify(record.rows, null, 2));

  if (record.rows[0]) {
    const ballots = await client.query(
      `SELECT user_id, voter_name, voter_role, decision
       FROM vote_record_ballots WHERE record_id = $1 ORDER BY user_id`,
      [record.rows[0].id]
    );
    console.log('ballots', JSON.stringify(ballots.rows, null, 2));
  }

  const votes = await client.query(
    `SELECT v.user_id, u.name, v.decision, v.updated_at
     FROM votes v LEFT JOIN users u ON u.id = v.user_id
     WHERE v.application_id = $1 ORDER BY v.user_id`,
    [app.id]
  );
  console.log('live_votes', JSON.stringify(votes.rows, null, 2));

  const files = await client.query(
    `SELECT id, file_name, content_type, octet_length(content) AS bytes,
            uploaded_by, uploaded_at
     FROM application_files WHERE application_id = $1 ORDER BY id`,
    [app.id]
  );
  console.log('files_meta', JSON.stringify(files.rows, null, 2));

  const audit = await client.query(
    `SELECT id, occurred_at, actor_name, action, left(detail, 200) AS detail
     FROM audit_log
     WHERE application_id = $1
        OR detail ILIKE '%thomas%'
        OR detail ILIKE '%präsent%'
        OR detail ILIKE '%schatzmeister%'
     ORDER BY id`,
    [app.id]
  );
  console.log('audit_log', JSON.stringify(audit.rows, null, 2));
}

const recentAudit = await client.query(
  `SELECT id, occurred_at, actor_name, action, application_id, left(detail, 160) AS detail
   FROM audit_log
   WHERE action IN (
     'beleg_hinzugefuegt', 'beleg_entfernt', 'antrag_angelegt', 'antrag_entfernt',
     'antrag_geaendert', 'abschluss', 'abschluss_uebernommen', 'zahlung'
   )
   ORDER BY id DESC
   LIMIT 80`
);
console.log('\n=== RECENT APPLICATION AUDIT (80) ===');
console.log(JSON.stringify(recentAudit.rows, null, 2));

const triggers = await client.query(
  `SELECT tgname, relname, tgenabled
   FROM pg_trigger t
   JOIN pg_class c ON c.oid = t.tgrelid
   JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND NOT t.tgisinternal
     AND relname IN ('applications', 'application_files', 'vote_records', 'votes')
   ORDER BY relname, tgname`
);
console.log('\n=== TRIGGERS ===');
console.log(JSON.stringify(triggers.rows, null, 2));

const counts = await client.query(
  `SELECT
     (SELECT count(*)::int FROM applications) AS applications,
     (SELECT count(*)::int FROM application_files) AS application_files,
     (SELECT count(*)::int FROM vote_records) AS vote_records,
     (SELECT count(*)::int FROM applications WHERE voting_closed) AS closed_apps,
     (SELECT count(*)::int FROM applications WHERE NOT voting_closed) AS open_apps`
);
console.log('\n=== COUNTS ===');
console.log(JSON.stringify(counts.rows[0], null, 2));

await client.end();
