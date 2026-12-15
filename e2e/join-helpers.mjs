import { randomBytes } from 'crypto';
import pg from 'pg';
import { decryptMember } from '../lib/member-secret.js';
import { rateHash } from '../lib/secret.js';

const holder = 'E2E Probe Mitglied';
const blz = '99999999';
const bankName = 'E2E Stelle';
export const joinE2eIban = 'DE93999999990000000001';
export const joinE2eHolder = holder;

function requireEnv(name) {
  const value = String(process.env[name] ?? '').trim();
  if (!value) throw new Error(`${name} fehlt für den Playwright-Beitrittstest.`);
  return value;
}

export function newJoinE2eEmail() {
  return `e2e-beitritt-${randomBytes(6).toString('hex')}@example.com`;
}

export async function withJoinDb(run) {
  requireEnv('DATABASE_URL');
  requireEnv('MEMBER_DATA_KEY');
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === 'disable' ? false : undefined,
    max: 2,
  });
  const query = (sql, params) => pool.query(sql, params);
  try {
    return await run({ query });
  } finally {
    await pool.end();
  }
}

export async function seedJoinE2eBank(query) {
  await query(
    `INSERT INTO bank_codes (blz, bic, name) VALUES ($1, 'COBADEFFXXX', $2)
     ON CONFLICT (blz) DO UPDATE SET name = EXCLUDED.name, bic = EXCLUDED.bic`,
    [blz, bankName]
  );
}

export async function readJoinConfirmPath(query, email, started) {
  const { rows } = await query(
    `SELECT payload
     FROM mail_outbox
     WHERE purpose = 'beitritt' AND created_at >= $1
     ORDER BY id DESC
     LIMIT 20`,
    [started]
  );
  for (const row of rows) {
    let payload = null;
    try {
      payload = decryptMember(row.payload);
    } catch {
      payload = null;
    }
    const addresses = Array.isArray(payload?.addresses) ? payload.addresses : [];
    if (!addresses.includes(email)) continue;
    const token = String(payload?.token ?? '').trim();
    if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) continue;
    return `/beitritt/bestaetigen/${token}`;
  }
  return null;
}

export async function cleanupJoinE2e(query, { email, started, memberIds = [] }) {
  const byHolder = await query(`SELECT id FROM members WHERE account_holder = $1`, [holder]);
  const ids = [
    ...new Set(
      [...memberIds, ...byHolder.rows.map((row) => Number(row.id))]
        .map((id) => Number(id))
        .filter((id) => id > 0)
    ),
  ];
  if (ids.length > 0) {
    await query(`DELETE FROM member_lookup WHERE member_id = ANY($1::int[])`, [ids]);
    await query(`DELETE FROM member_numbers WHERE member_id = ANY($1::int[])`, [ids]);
    await query(`DELETE FROM members WHERE id = ANY($1::int[])`, [ids]);
  }

  const emailHash = rateHash(`join-mail:${email.toLocaleLowerCase('de')}`);
  const requests = await query(`SELECT id FROM join_requests WHERE email_hash = $1`, [emailHash]);
  const requestIds = requests.rows.map((row) => Number(row.id));
  if (requestIds.length > 0) {
    await query(`DELETE FROM member_numbers WHERE request_id = ANY($1::int[])`, [requestIds]);
    await query(`DELETE FROM join_requests WHERE id = ANY($1::int[])`, [requestIds]);
  }

  const outbox = await query(
    `SELECT idempotency_key, payload FROM mail_outbox WHERE purpose = 'beitritt' AND created_at >= $1`,
    [started]
  );
  for (const row of outbox.rows) {
    let payload = null;
    try {
      payload = decryptMember(row.payload);
    } catch {
      payload = null;
    }
    const addresses = Array.isArray(payload?.addresses) ? payload.addresses : [];
    if (!addresses.includes(email)) continue;
    await query(`UPDATE mail_outbox SET attempts = 5 WHERE idempotency_key = $1`, [
      row.idempotency_key,
    ]);
    await query(`DELETE FROM mail_outbox WHERE idempotency_key = $1`, [row.idempotency_key]);
  }

  await query(`DELETE FROM bank_codes WHERE blz = $1 AND name = $2`, [blz, bankName]);
  await query(`DELETE FROM mail_log WHERE occurred_at >= $1 AND outcome = 'konfiguration'`, [
    started,
  ]);
  await query(
    `DELETE FROM error_log
     WHERE occurred_at >= $1
       AND scope IN (
         'beitritt',
         'beitritt speichern',
         'beitritt bestaetigen',
         'beitritt lesen',
         'beitritt outbox',
         'willkommen mail',
         'mailvorlagen',
         'mail verbindung'
       )`,
    [started]
  );
}
