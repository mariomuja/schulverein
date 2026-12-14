import { createHash, createHmac } from 'crypto';

export const sessionDays = 30;

export function hashSecret(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

function rateKey() {
  const decoded = Buffer.from(process.env.MEMBER_DATA_KEY ?? '', 'base64');
  if (decoded.length !== 32) throw new Error('MEMBER_DATA_KEY fehlt');
  return decoded;
}

/** HMAC for IP and email rate-limit identifiers. Distinct from unsalted token hashes. */
export function rateHash(value) {
  return createHmac('sha256', rateKey())
    .update(`rate:${String(value)}`)
    .digest('hex');
}
