import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';

/** Binary envelope for password-protected backup snapshots (AES-256-GCM). */
export const BACKUP_ZIP_MAGIC = Buffer.from('SVBZ1');

const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;
const KEY_LEN = 32;

/**
 * Prefer BACKUP_ZIP_PASSWORD; otherwise reuse MEMBER_DATA_KEY (already required in production).
 */
export function backupZipPasswordConfigured() {
  return Boolean(resolvePasswordMaterial());
}

function resolvePasswordMaterial() {
  const dedicated = String(process.env.BACKUP_ZIP_PASSWORD || '').trim();
  if (dedicated) return dedicated;
  const memberKey = String(process.env.MEMBER_DATA_KEY || '').trim();
  if (memberKey) return `backup-zip:${memberKey}`;
  return '';
}

function passwordBytes() {
  const password = resolvePasswordMaterial();
  if (!password) throw new Error('BACKUP_ZIP_PASSWORD fehlt');
  return password;
}

function deriveKey(password, salt) {
  return scryptSync(password, salt, KEY_LEN);
}

export function isEncryptedBackupZip(buffer) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  if (bytes.length < BACKUP_ZIP_MAGIC.length) return false;
  return bytes.subarray(0, BACKUP_ZIP_MAGIC.length).equals(BACKUP_ZIP_MAGIC);
}

/**
 * Encrypt a ZIP buffer. Output: magic | salt | iv | tag | ciphertext.
 * @param {Buffer} zipBuffer
 * @returns {Buffer}
 */
export function encryptBackupZip(zipBuffer) {
  const plain = Buffer.from(zipBuffer || []);
  const salt = randomBytes(SALT_LEN);
  const iv = randomBytes(IV_LEN);
  const key = deriveKey(passwordBytes(), salt);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([BACKUP_ZIP_MAGIC, salt, iv, tag, encrypted]);
}

/**
 * Decrypt an encrypted snapshot, or return the buffer unchanged for legacy plain ZIPs.
 * @param {Buffer} stored
 * @returns {Buffer}
 */
export function decryptBackupZip(stored) {
  const bytes = Buffer.from(stored || []);
  if (!isEncryptedBackupZip(bytes)) return bytes;
  const min = BACKUP_ZIP_MAGIC.length + SALT_LEN + IV_LEN + TAG_LEN;
  if (bytes.length < min) throw new Error('Verschlüsselter Snapshot ist beschädigt');
  let offset = BACKUP_ZIP_MAGIC.length;
  const salt = bytes.subarray(offset, offset + SALT_LEN);
  offset += SALT_LEN;
  const iv = bytes.subarray(offset, offset + IV_LEN);
  offset += IV_LEN;
  const tag = bytes.subarray(offset, offset + TAG_LEN);
  offset += TAG_LEN;
  const encrypted = bytes.subarray(offset);
  const key = deriveKey(passwordBytes(), salt);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}
