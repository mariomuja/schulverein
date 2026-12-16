import { afterEach, describe, expect, it } from 'vitest';
import { hashSecret } from '../lib/secret.js';
import {
  envMailApiSecrets,
  mailApiAuthorized,
  mailApiAuthorizedSync,
  readBearerToken,
} from '../lib/mail-api-auth.mjs';

const secret = 'a'.repeat(32);
const other = 'b'.repeat(32);

afterEach(() => {
  delete process.env.MAIL_API_TOKEN;
  delete process.env.INBOX_READ_TOKEN;
  globalThis.__pg.query.mockReset();
  globalThis.__pg.query.mockResolvedValue({ rows: [], rowCount: 0 });
});

describe('mail api auth', () => {
  it('reads bearer tokens and env secrets', () => {
    expect(readBearerToken()).toBe('');
    expect(readBearerToken('Bearer  abc  ')).toBe('abc');
    expect(readBearerToken(secret)).toBe(secret);
    expect(envMailApiSecrets()).toEqual([]);
    process.env.MAIL_API_TOKEN = ` ${secret} `;
    process.env.INBOX_READ_TOKEN = 'kurz';
    expect(envMailApiSecrets()).toEqual([secret]);
    process.env.INBOX_READ_TOKEN = other;
    expect(envMailApiSecrets()).toEqual([secret, other]);
  });

  it('accepts matching env secrets synchronously', () => {
    expect(mailApiAuthorizedSync()).toBe(false);
    expect(mailApiAuthorizedSync(`Bearer ${secret}`, [secret])).toBe(true);
    expect(mailApiAuthorizedSync(secret, [secret])).toBe(true);
    expect(mailApiAuthorizedSync(`Bearer ${other}`, [secret])).toBe(false);
    expect(mailApiAuthorizedSync('kurz', [secret])).toBe(false);
    process.env.MAIL_API_TOKEN = secret;
    expect(mailApiAuthorizedSync(`Bearer ${secret}`)).toBe(true);
  });

  it('falls back to the hashed settings token', async () => {
    expect(await mailApiAuthorized(`Bearer ${secret}`)).toBe(false);
    process.env.INBOX_READ_TOKEN = secret;
    expect(await mailApiAuthorized(`Bearer ${secret}`)).toBe(true);

    delete process.env.INBOX_READ_TOKEN;
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [{ mail_api_token_hash: hashSecret(secret) }],
      rowCount: 1,
    });
    expect(await mailApiAuthorized(`Bearer ${secret}`)).toBe(true);

    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [{ mail_api_token_hash: hashSecret(other) }],
      rowCount: 1,
    });
    expect(await mailApiAuthorized(`Bearer ${secret}`)).toBe(false);

    globalThis.__pg.query.mockResolvedValueOnce({ rows: [{ mail_api_token_hash: 'kurz' }], rowCount: 1 });
    expect(await mailApiAuthorized(`Bearer ${secret}`)).toBe(false);

    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [{ mail_api_token_hash: 'g'.repeat(64) }],
      rowCount: 1,
    });
    expect(await mailApiAuthorized(`Bearer ${secret}`)).toBe(false);

    globalThis.__pg.query.mockResolvedValueOnce({ rows: [{}], rowCount: 1 });
    expect(await mailApiAuthorized(`Bearer ${secret}`)).toBe(false);

    globalThis.__pg.query.mockRejectedValueOnce(new Error('db'));
    expect(await mailApiAuthorized(`Bearer ${secret}`)).toBe(false);

    expect(await mailApiAuthorized('kurz')).toBe(false);
    expect(await mailApiAuthorized(null)).toBe(false);
  });
});
