import { randomBytes } from 'crypto';
import { afterAll, expect, it } from 'vitest';

process.env.DATABASE_SSL = process.env.DATABASE_SSL || 'disable';
process.env.PG_POOL_MAX = '2';
if (!process.env.MEMBER_DATA_KEY) {
  process.env.MEMBER_DATA_KEY = Buffer.alloc(32, 7).toString('base64');
}
if (!process.env.JOIN_SEAL_SECRET) process.env.JOIN_SEAL_SECRET = 'confirm-race-seal';

function localDatabase() {
  try {
    const host = new URL(process.env.DATABASE_URL ?? '').hostname;
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

const people = [
  {
    memberNumber: '901',
    givenName: 'Ada',
    familyName: 'Rennen',
    email: 'rennen-eins@example.com',
    contributionCents: 2500,
    accountHolder: 'Ada Rennen',
    iban: 'DE89370400440532013000',
    bic: 'COBADEFFXXX',
    bankName: 'Commerzbank',
  },
  {
    memberNumber: '902',
    givenName: 'Bea',
    familyName: 'Rennen',
    email: 'rennen-zwei@example.com',
    contributionCents: 2500,
    accountHolder: 'Bea Rennen',
    iban: 'DE41500105170123456789',
    bic: 'INGDDEFFXXX',
    bankName: 'ING',
  },
];

it('bestätigt zwei Beitritte parallel auf derselben Verbindung', async () => {
  expect(localDatabase()).toBe(true);
  const { confirmJoinRequest, joinMandate, mandateHash } = await import('../lib/join.js');
  const { encryptMember } = await import('../lib/member-secret.js');
  const { query } = await import('../lib/db.js');
  const { hashSecret } = await import('../lib/secret.js');

  async function clearRace() {
    await query(`DELETE FROM members WHERE account_holder IN ('Ada Rennen', 'Bea Rennen')`);
    await query(`DELETE FROM member_numbers WHERE number IN (901, 902)`);
    await query(
      `DELETE FROM join_requests WHERE email_hash IN ($1, $2)`,
      people.map((person) => hashSecret(`race-mail:${person.email}`))
    );
  }

  async function plant(person) {
    const token = randomBytes(32).toString('base64url');
    await query(
      `INSERT INTO join_requests (payload, confirm_hash, email_hash, ip_hash, resend_handle_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '2 hours')`,
      [
        encryptMember(person),
        hashSecret(token),
        hashSecret(`race-mail:${person.email}`),
        hashSecret(`race-ip:${person.memberNumber}`),
        hashSecret(randomBytes(32).toString('base64url')),
      ]
    );
    return { token, hash: mandateHash(joinMandate(person)) };
  }

  await clearRace();
  try {
    const planted = [];
    for (const person of people) planted.push(await plant(person));
    const started = Date.now();
    const results = await Promise.all(
      planted.map((item) => confirmJoinRequest(item.token, item.hash))
    );
    const elapsed = Date.now() - started;
    expect(results.map((result) => result?.error || 'ok')).toEqual(['ok', 'ok']);
    expect(elapsed).toBeLessThan(8000);
  } finally {
    await clearRace();
  }
});

afterAll(async () => {
  await globalThis.schulvereinPool?.end();
  await globalThis.schulvereinLogPool?.end();
});
