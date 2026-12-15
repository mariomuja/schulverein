import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BACKUP_ZIP_MAGIC,
  backupZipPasswordConfigured,
  decryptBackupZip,
  encryptBackupZip,
  isEncryptedBackupZip,
} from '../lib/backup-zip-crypto.mjs';

beforeEach(() => {
  process.env.BACKUP_ZIP_PASSWORD = 'unit-test-backup-zip-password';
  delete process.env.MEMBER_DATA_KEY;
});

afterEach(() => {
  delete process.env.BACKUP_ZIP_PASSWORD;
  delete process.env.MEMBER_DATA_KEY;
});

describe('backup zip crypto', () => {
  it('encrypts and decrypts zip buffers with the configured password', () => {
    expect(backupZipPasswordConfigured()).toBe(true);
    const plain = Buffer.from('PK\x03\x04fake-zip-bytes');
    const sealed = encryptBackupZip(plain);
    expect(isEncryptedBackupZip(sealed)).toBe(true);
    expect(sealed.subarray(0, BACKUP_ZIP_MAGIC.length).equals(BACKUP_ZIP_MAGIC)).toBe(true);
    expect(decryptBackupZip(sealed).equals(plain)).toBe(true);
    expect(decryptBackupZip(plain).equals(plain)).toBe(true);
    expect(decryptBackupZip(encryptBackupZip(Uint8Array.from(plain))).equals(plain)).toBe(true);
    expect(decryptBackupZip('plain-legacy').toString()).toBe('plain-legacy');
    expect(decryptBackupZip(null).equals(Buffer.alloc(0))).toBe(true);
    expect(encryptBackupZip(null).subarray(0, 5).equals(BACKUP_ZIP_MAGIC)).toBe(true);
    expect(isEncryptedBackupZip(plain)).toBe(false);
    expect(isEncryptedBackupZip(Buffer.alloc(0))).toBe(false);
    expect(isEncryptedBackupZip(null)).toBe(false);
  });

  it('falls back to MEMBER_DATA_KEY when BACKUP_ZIP_PASSWORD is unset', () => {
    delete process.env.BACKUP_ZIP_PASSWORD;
    expect(backupZipPasswordConfigured()).toBe(false);
    process.env.MEMBER_DATA_KEY = 'AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM=';
    expect(backupZipPasswordConfigured()).toBe(true);
    const plain = Buffer.from('member-key-zip');
    const sealed = encryptBackupZip(plain);
    expect(decryptBackupZip(sealed).equals(plain)).toBe(true);
  });

  it('requires a password material for encryption and for sealed decrypt', () => {
    delete process.env.BACKUP_ZIP_PASSWORD;
    delete process.env.MEMBER_DATA_KEY;
    expect(backupZipPasswordConfigured()).toBe(false);
    expect(() => encryptBackupZip(Buffer.from('x'))).toThrow(/BACKUP_ZIP_PASSWORD/);

    process.env.BACKUP_ZIP_PASSWORD = 'unit-test-backup-zip-password';
    const sealed = encryptBackupZip(Buffer.from('secret-zip'));
    delete process.env.BACKUP_ZIP_PASSWORD;
    expect(() => decryptBackupZip(sealed)).toThrow(/BACKUP_ZIP_PASSWORD/);

    process.env.BACKUP_ZIP_PASSWORD = 'unit-test-backup-zip-password';
    const truncated = sealed.subarray(0, 10);
    expect(() => decryptBackupZip(truncated)).toThrow(/beschädigt/);

    process.env.BACKUP_ZIP_PASSWORD = 'wrong-password';
    expect(() => decryptBackupZip(sealed)).toThrow();
  });
});
