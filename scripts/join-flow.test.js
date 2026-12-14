import { randomBytes } from 'crypto';
import { afterAll, expect, it } from 'vitest';
import { ephemeralDatabase } from './ephemeral-db.mjs';

process.env.DATABASE_SSL = process.env.DATABASE_SSL || 'disable';
process.env.PG_POOL_MAX = '2';
delete process.env.MAIL_HOST;
delete process.env.MAIL_USER;
delete process.env.MAIL_PASSWORD;
delete process.env.MAIL_FROM;
delete process.env.ALTCHA_HMAC_KEY;
if (!process.env.MEMBER_DATA_KEY) {
  process.env.MEMBER_DATA_KEY = Buffer.alloc(32, 7).toString('base64');
}
if (!process.env.JOIN_SEAL_SECRET) process.env.JOIN_SEAL_SECRET = 'join-flow-seal';

const holder = 'Ci Probe Mitglied';
const blz = '99999999';
const iban = 'DE93999999990000000001';
const bankName = 'CI Stelle';

it('führt einen Beitritt bis zum Mitglied und entfernt danach jede eigene Zeile', async () => {
  if (!ephemeralDatabase()) {
    throw new Error('Der Beitrittstest läuft nur gegen die lokale CI-Datenbank.');
  }
  if (process.env.MAIL_HOST || process.env.MAIL_USER) {
    throw new Error('Der Beitrittstest versendet keine Mail.');
  }

  const email = `ci-beitritt-${randomBytes(6).toString('hex')}@example.com`;
  const started = new Date();
  const state = { email, started, memberIds: [] };

  const { issueJoinSeal } = await import('../lib/join-seal.mjs');
  const { decryptMember } = await import('../lib/member-secret.js');
  const { hashSecret, rateHash } = await import('../lib/secret.js');
  const { query } = await import('../lib/db.js');
  const { confirmJoinRequest, mandateHash, readJoinRequest, submitJoinRequest } =
    await import('../lib/join.js');

  async function removeOwnRows() {
    const memberIds = [...new Set(state.memberIds.map((id) => Number(id)).filter((id) => id > 0))];
    const byHolder = await query(`SELECT id FROM members WHERE account_holder = $1`, [holder]);
    for (const row of byHolder.rows) memberIds.push(Number(row.id));
    const ids = [...new Set(memberIds)];
    if (ids.length > 0) {
      await query(`DELETE FROM member_lookup WHERE member_id = ANY($1::int[])`, [ids]);
      await query(`DELETE FROM member_numbers WHERE member_id = ANY($1::int[])`, [ids]);
      await query(`DELETE FROM members WHERE id = ANY($1::int[])`, [ids]);
    }
    if (state.emailHash) {
      const requests = await query(`SELECT id FROM join_requests WHERE email_hash = $1`, [
        state.emailHash,
      ]);
      const requestIds = requests.rows.map((row) => Number(row.id));
      if (requestIds.length > 0) {
        await query(`DELETE FROM member_numbers WHERE request_id = ANY($1::int[])`, [requestIds]);
        await query(`DELETE FROM join_requests WHERE id = ANY($1::int[])`, [requestIds]);
      }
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
      if (!addresses.includes(email) && row.idempotency_key !== state.idempotencyKey) continue;
      await query(`UPDATE mail_outbox SET attempts = 5 WHERE idempotency_key = $1`, [
        row.idempotency_key,
      ]);
      await query(`DELETE FROM mail_outbox WHERE idempotency_key = $1`, [row.idempotency_key]);
    }
    if (state.nonceHash) {
      await query(`DELETE FROM join_nonces WHERE nonce_hash = $1`, [state.nonceHash]);
    }
    await query(`DELETE FROM bank_codes WHERE blz = $1 AND name = $2`, [blz, bankName]);
    if (state.ipHash) {
      await query(`DELETE FROM rate_limits WHERE identifier = $1 AND created_at >= $2`, [
        `join-store:${state.ipHash}`,
        started,
      ]);
    }
    await query(
      `DELETE FROM audit_log WHERE occurred_at >= $1 AND (detail LIKE $2 OR detail LIKE $3)`,
      [started, `%${email}%`, `%${holder}%`]
    );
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
           'beitritt fehlermail',
           'beitritt protokoll',
           'mailvorlagen',
           'mail verbindung'
         )`,
      [started]
    );
  }

  try {
    const seal = issueJoinSeal(Date.now() - 5000);
    state.nonceHash = hashSecret(seal.nonce);
    state.ipHash = rateHash('join-ip:unbekannt');
    state.emailHash = rateHash(`join-mail:${email.toLocaleLowerCase('de')}`);
    await query(`INSERT INTO join_nonces (nonce_hash, ip_hash) VALUES ($1, $2)`, [
      state.nonceHash,
      state.ipHash,
    ]);
    await query(
      `INSERT INTO bank_codes (blz, bic, name) VALUES ($1, 'COBADEFFXXX', $2)
       ON CONFLICT (blz) DO NOTHING`,
      [blz, bankName]
    );

    const form = new FormData();
    form.set('client', '1');
    form.set('issued', seal.issued);
    form.set('nonce', seal.nonce);
    form.set('seal', seal.seal);
    form.set('accountHolder', holder);
    form.set('email', email);
    form.set('iban', iban);
    form.set('contribution', '25');

    const submitted = await submitJoinRequest(null, form);
    expect(submitted?.error).toBe('mail');

    const stored = await query(
      `SELECT idempotency_key, payload, sent_at, attempts
       FROM mail_outbox
       WHERE purpose = 'beitritt' AND created_at >= $1`,
      [started]
    );
    const ours = stored.rows.filter((row) => {
      const payload = decryptMember(row.payload);
      return Array.isArray(payload.addresses) && payload.addresses.includes(email);
    });
    expect(ours).toHaveLength(1);
    expect(String(ours[0].payload).includes(email)).toBe(false);
    expect(ours[0].sent_at).toBeNull();
    const payload = decryptMember(ours[0].payload);
    state.idempotencyKey = ours[0].idempotency_key;
    const token = payload.token;

    const view = await readJoinRequest(token);
    expect(view?.accountHolder).toBe(holder);
    const confirmed = await confirmJoinRequest(token, mandateHash(view.mandate));
    expect(confirmed?.ok).toBe(true);
    state.memberIds.push(confirmed.welcome.memberId);

    const requests = await query(`SELECT id FROM join_requests WHERE email_hash = $1`, [
      state.emailHash,
    ]);
    expect(requests.rowCount).toBe(0);
    const members = await query(
      `SELECT id FROM members WHERE id = $1 AND account_holder = $2 AND confirmed_at IS NOT NULL`,
      [confirmed.welcome.memberId, holder]
    );
    expect(members.rowCount).toBe(1);
    const stillQueued = await query(`SELECT id FROM mail_outbox WHERE idempotency_key = $1`, [
      state.idempotencyKey,
    ]);
    expect(stillQueued.rowCount).toBe(1);
  } finally {
    await removeOwnRows();
  }
});

afterAll(async () => {
  await globalThis.schulvereinPool?.end();
  await globalThis.schulvereinLogPool?.end();
});
