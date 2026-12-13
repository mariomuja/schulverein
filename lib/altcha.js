import { createChallenge, randomInt } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/sha';
import { create, deriveHmacKeySecret } from 'altcha-lib/frameworks/nextjs';

let cached = null;

function hmacSecret() {
  const secret = String(process.env.ALTCHA_HMAC_KEY ?? '').trim();
  return secret.length > 0 ? secret : null;
}

async function secrets() {
  const secret = hmacSecret();
  if (!secret) return null;
  if (cached && cached.secret === secret) return cached;
  cached = { secret, key: await deriveHmacKeySecret(secret) };
  return cached;
}

export async function createJoinChallenge(nonce) {
  const keys = await secrets();
  if (!keys) return null;
  return createChallenge({
    algorithm: 'SHA-256',
    cost: 1,
    counter: randomInt(40000, 10000),
    data: { challengeId: String(nonce) },
    deriveKey,
    expiresAt: new Date(Date.now() + 20 * 60 * 1000),
    hmacKeySignatureSecret: keys.key,
    hmacSignatureSecret: keys.secret,
  });
}

export async function verifyAltcha(payload, nonce) {
  const keys = await secrets();
  if (!keys) return { ok: true, skipped: true };
  const text = String(payload ?? '').trim();
  if (!text || text.length > 8192) return { ok: false };
  const altcha = create({
    deriveKey,
    hmacKeySignatureSecret: keys.key,
    hmacSignatureSecret: keys.secret,
  });
  const result = await altcha.verify(text, deriveKey, keys.secret, keys.key);
  if (!result.verification || result.verification.verified !== true) return { ok: false };
  const id = String(result.payload.challenge.parameters.data.challengeId);
  if (id !== String(nonce ?? '')) return { ok: false };
  return { ok: true };
}
