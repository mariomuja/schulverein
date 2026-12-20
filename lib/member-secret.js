import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

/** Ciphertext prefix for envelope v1 (AES-256-GCM with active MEMBER_DATA_KEY). */
export const MEMBER_SECRET_PREFIX = 'm1.';
const ibanMark = 'iban:';
const ibanVersioned = `${ibanMark}${MEMBER_SECRET_PREFIX}`;

function decodeKey(raw, label) {
  const decoded = Buffer.from(String(raw ?? ''), 'base64');
  if (decoded.length !== 32) {
    throw new Error(`${label} fehlt`);
  }
  return decoded;
}

function activeKey() {
  return decodeKey(process.env.MEMBER_DATA_KEY, 'MEMBER_DATA_KEY');
}

/** Optional previous key for decrypt during rotation (MEMBER_DATA_KEY_PREVIOUS). */
function previousKey() {
  const raw = process.env.MEMBER_DATA_KEY_PREVIOUS ?? '';
  if (!String(raw).trim()) return null;
  return decodeKey(raw, 'MEMBER_DATA_KEY_PREVIOUS');
}

function encryptBuffer(plaintext, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

function decryptBuffer(buffer, key) {
  const iv = buffer.subarray(0, 12);
  const tag = buffer.subarray(12, 28);
  const encrypted = buffer.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

function decryptWithRotation(buffer) {
  const keys = [activeKey()];
  const previous = previousKey();
  if (previous) keys.push(previous);
  let lastError = new Error('MEMBER_DATA_KEY fehlt');
  for (const key of keys) {
    try {
      return decryptBuffer(buffer, key);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

function encryptRaw(buffer, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

function decryptRaw(buffer, key) {
  const iv = buffer.subarray(0, 12);
  const tag = buffer.subarray(12, 28);
  const encrypted = buffer.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

function decryptRawWithRotation(buffer) {
  const keys = [activeKey()];
  const previous = previousKey();
  if (previous) keys.push(previous);
  let lastError = new Error('MEMBER_DATA_KEY fehlt');
  for (const key of keys) {
    try {
      return decryptRaw(buffer, key);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

function packVersioned(buffer) {
  return `${MEMBER_SECRET_PREFIX}${buffer.toString('base64')}`;
}

function unpackPayload(payload) {
  const text = String(payload ?? '');
  if (text.startsWith(MEMBER_SECRET_PREFIX)) {
    return Buffer.from(text.slice(MEMBER_SECRET_PREFIX.length), 'base64');
  }
  // Legacy unversioned ciphertext (pre-envelope).
  return Buffer.from(text, 'base64');
}

export function encryptMember(data) {
  const packed = encryptBuffer(JSON.stringify(data), activeKey());
  return packVersioned(packed);
}

export function decryptMember(payload) {
  const json = decryptWithRotation(unpackPayload(payload));
  return JSON.parse(json);
}

export function encryptSecretBytes(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes ?? []);
  return packVersioned(encryptRaw(buffer, activeKey()));
}

export function decryptSecretBytes(payload) {
  const text = String(payload ?? '');
  const body = text.startsWith(MEMBER_SECRET_PREFIX)
    ? text.slice(MEMBER_SECRET_PREFIX.length)
    : text;
  const buffer = Buffer.from(body, 'base64');
  if (buffer.length < 29) throw new Error('bytes');
  return decryptRawWithRotation(buffer);
}

export function encryptIban(value) {
  if (value == null || value === '') return '';
  const packed = encryptBuffer(String(value), activeKey());
  return `${ibanMark}${packVersioned(packed)}`;
}

export function decryptIban(value) {
  if (value == null || value === '') return '';
  const text = String(value);
  if (!text.startsWith(ibanMark)) return text;
  const body = text.slice(ibanMark.length);
  const buffer = body.startsWith(MEMBER_SECRET_PREFIX)
    ? Buffer.from(body.slice(MEMBER_SECRET_PREFIX.length), 'base64')
    : Buffer.from(body, 'base64');
  if (buffer.length < 29) throw new Error('iban');
  return decryptWithRotation(buffer);
}

/** True when ciphertext uses the versioned envelope prefix. */
export function isVersionedMemberSecret(payload) {
  return String(payload ?? '').startsWith(MEMBER_SECRET_PREFIX);
}

export function isVersionedIbanSecret(value) {
  return String(value ?? '').startsWith(ibanVersioned);
}
