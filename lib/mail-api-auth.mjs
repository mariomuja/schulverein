import { createHash, timingSafeEqual } from 'node:crypto';
import { query } from './db.js';
import { hashSecret } from './secret.js';

function digestEqual(leftText, rightText) {
  const left = createHash('sha256').update(String(leftText)).digest();
  const right = createHash('sha256').update(String(rightText)).digest();
  return timingSafeEqual(left, right);
}

function hexDigestEqual(leftHex, rightHex) {
  const left = String(leftHex);
  const right = String(rightHex);
  if (!/^[0-9a-f]{64}$/i.test(left) || !/^[0-9a-f]{64}$/i.test(right)) return false;
  return timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
}

export function readBearerToken(authorization) {
  return String(authorization ?? '')
    .replace(/^Bearer\s+/i, '')
    .trim();
}

export function envMailApiSecrets() {
  const secrets = [];
  for (const key of ['MAIL_API_TOKEN', 'INBOX_READ_TOKEN']) {
    const value = String(process.env[key] ?? '').trim();
    if (value.length >= 32) secrets.push(value);
  }
  return secrets;
}

export function mailApiAuthorizedSync(authorization, secrets = envMailApiSecrets()) {
  const presented = readBearerToken(authorization);
  if (presented.length < 32) return false;
  for (const secret of secrets) {
    if (digestEqual(presented, secret)) return true;
  }
  return false;
}

/** Bearer must match MAIL_API_TOKEN, INBOX_READ_TOKEN, or settings.mail_api_token_hash. */
export async function mailApiAuthorized(authorization) {
  if (mailApiAuthorizedSync(authorization)) return true;
  const presented = readBearerToken(authorization);
  if (presented.length < 32) return false;
  try {
    const { rows } = await query(
      `SELECT mail_api_token_hash
       FROM settings
       WHERE id = 1 AND mail_api_token_hash IS NOT NULL AND length(mail_api_token_hash) = 64`
    );
    const expected = String(rows[0]?.mail_api_token_hash ?? '');
    if (!expected) return false;
    return hexDigestEqual(hashSecret(presented), expected);
  } catch {
    return false;
  }
}
