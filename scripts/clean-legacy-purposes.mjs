#!/usr/bin/env node
/**
 * Clean FA/date/separator leftovers from legacy-external Verwendungszwecke and
 * refresh sealed purpose + proof (triggers temporarily disabled).
 */
import pg from 'pg';
import { cleanLegacyPurpose, legacyExternalProof } from '../lib/legacy-application.mjs';

function connectionString() {
  return process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL || process.env.DATABASE_URL || '';
}

function sslOption() {
  if (process.env.DATABASE_SSL === 'disable') return false;
  return { rejectUnauthorized: false };
}

async function main() {
  const url = connectionString();
  if (!url) {
    console.error('clean-legacy-purposes: set DATABASE_URL_OWNER, DIRECT_URL, or DATABASE_URL');
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: url, ssl: sslOption() });
  await client.connect();

  try {
    const found = await client.query(
      `SELECT a.id,
              a.application_date::text AS application_date,
              a.applicant,
              a.purpose,
              a.amount_cents
       FROM applications a
       JOIN vote_records r ON r.application_id = a.id
       WHERE r.proof LIKE 'legacy-external-v1:%'
       ORDER BY a.id`
    );

    let updated = 0;
    let skipped = 0;

    await client.query('BEGIN');
    await client.query('ALTER TABLE applications DISABLE TRIGGER USER');
    await client.query('ALTER TABLE vote_records DISABLE TRIGGER USER');
    try {
      for (const row of found.rows) {
        const purpose = cleanLegacyPurpose(row.purpose);
        if (purpose === row.purpose) {
          skipped += 1;
          continue;
        }
        const proof = legacyExternalProof({
          applicationDate: row.application_date,
          applicant: row.applicant,
          purpose,
          amountCents: row.amount_cents,
        });
        await client.query(`UPDATE applications SET purpose = $2 WHERE id = $1`, [row.id, purpose]);
        await client.query(
          `UPDATE vote_records
           SET purpose = $2, proof = $3
           WHERE application_id = $1`,
          [row.id, purpose, proof]
        );
        console.log(`#${row.id}: ${JSON.stringify(row.purpose)} -> ${JSON.stringify(purpose)}`);
        updated += 1;
      }
      await client.query('ALTER TABLE applications ENABLE TRIGGER USER');
      await client.query('ALTER TABLE vote_records ENABLE TRIGGER USER');
      await client.query('COMMIT');
    } catch (error) {
      try {
        await client.query('ALTER TABLE applications ENABLE TRIGGER USER');
        await client.query('ALTER TABLE vote_records ENABLE TRIGGER USER');
      } catch {
        // best-effort re-enable after failure
      }
      await client.query('ROLLBACK');
      throw error;
    }

    console.log(`clean-legacy-purposes: done (updated ${updated}, skipped ${skipped})`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('clean-legacy-purposes failed:', error.message || error);
  process.exit(1);
});
