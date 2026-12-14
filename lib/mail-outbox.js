import { query } from './db';
import { decryptMember, encryptMember } from './member-secret';

export function confirmationJob({ token, addresses, accountHolder, confirmHash }) {
  return {
    purpose: 'beitritt',
    idempotencyKey: `beitritt:${confirmHash}`,
    payload: { token, addresses, accountHolder: accountHolder ?? '' },
  };
}

function parsePayload(value) {
  if (value && typeof value === 'object') return value;
  const text = String(value ?? '');
  try {
    const decrypted = decryptMember(text);
    if (decrypted && typeof decrypted === 'object') return decrypted;
  } catch {
    // Ältere Zeilen liegen noch als JSON in der Outbox.
  }
  try {
    const parsed = JSON.parse(String(value ?? '{}'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function enqueueMail(q, job) {
  await q(
    `INSERT INTO mail_outbox (idempotency_key, purpose, payload)
     VALUES ($1, $2, $3)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [job.idempotencyKey, job.purpose, encryptMember(job.payload)]
  );
}

export async function markMailSent(q, idempotencyKey) {
  await q(`UPDATE mail_outbox SET sent_at = NOW() WHERE idempotency_key = $1 AND sent_at IS NULL`, [
    idempotencyKey,
  ]);
}

export async function markMailAttempt(q, idempotencyKey) {
  await q(
    `UPDATE mail_outbox SET attempts = attempts + 1 WHERE idempotency_key = $1 AND sent_at IS NULL`,
    [idempotencyKey]
  );
}

export async function pendingMails(q = query, limit = 10) {
  const cap = Number.isInteger(limit) && limit > 0 ? limit : 10;
  const { rows } = await q(
    `SELECT id, idempotency_key, purpose, payload
     FROM mail_outbox
     WHERE sent_at IS NULL AND attempts < 5
     ORDER BY id
     LIMIT $1`,
    [cap]
  );
  return rows.map((row) => ({
    id: row.id,
    idempotencyKey: row.idempotency_key,
    purpose: row.purpose,
    payload: parsePayload(row.payload),
  }));
}
