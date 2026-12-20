import { beforeEach, describe, expect, it } from 'vitest';
import {
  acceptMandatePhoto,
  hasDigitalMandate,
  mandatePhotoNames,
  readMandatePhoto,
  saveMandatePhoto,
} from '../lib/member-mandate.mjs';
import { encryptSecretBytes } from '../lib/member-secret.js';

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
const pdf = Buffer.from('%PDF-1.4');

function file(name, bytes, type = '') {
  return { name, size: bytes.length, type };
}

beforeEach(() => {
  globalThis.__pg.query.mockReset();
  globalThis.__pg.query.mockResolvedValue({ rows: [], rowCount: 0 });
  globalThis.__pg.clientQuery.mockImplementation(async (text, params) => {
    if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK')
      return { rows: [], rowCount: 0 };
    return globalThis.__pg.query(text, params);
  });
});

describe('member mandate photos', () => {
  it('erkennt ein digitales Mandat und nimmt nur Fotos an', () => {
    expect(hasDigitalMandate(null)).toBe(false);
    expect(hasDigitalMandate({ mandateText: 'Text' })).toBe(false);
    expect(hasDigitalMandate({ mandateAcceptedAt: '2026-01-01' })).toBe(false);
    expect(hasDigitalMandate({ mandateAcceptedAt: '2026-01-01', mandateText: 'Text' })).toBe(true);
    expect(hasDigitalMandate({ mandateAcceptedAt: '2026-01-01', mandateText: '  ' })).toBe(false);
    expect(acceptMandatePhoto(file('mandat.jpg', jpeg), jpeg)).toEqual({
      name: 'mandat.jpg',
      type: 'image/jpeg',
    });
    expect(acceptMandatePhoto(file('mandat.pdf', pdf), pdf)).toBeNull();
    expect(acceptMandatePhoto(file('mandat.jpg', pdf), pdf)).toBeNull();
    expect(acceptMandatePhoto(null, jpeg)).toBeNull();
  });

  it('liest vorhandene Fotos und speichert ein neues', async () => {
    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text);
      if (sql.includes('SELECT member_id, file_name')) {
        return {
          rows: [
            { member_id: 4, file_name: 'erklaerung.jpg' },
            { member_id: 5, file_name: null },
          ],
          rowCount: 2,
        };
      }
      if (sql.includes('SELECT id FROM members')) return { rows: [{ id: 4 }], rowCount: 1 };
      if (sql.includes('SELECT 1 FROM member_mandate_files')) return { rows: [], rowCount: 0 };
      if (sql.includes('INSERT INTO member_mandate_files')) return { rows: [], rowCount: 1 };
      if (sql.includes('SELECT file_name, content_type, content')) {
        return {
          rows: [
            {
              file_name: 'erklaerung.jpg',
              content_type: 'image/jpeg',
              content: encryptSecretBytes(jpeg),
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    });
    expect(await mandatePhotoNames()).toEqual(
      new Map([
        [4, 'erklaerung.jpg'],
        [5, ''],
      ])
    );
    expect(
      await saveMandatePhoto(4, { name: 'erklaerung.jpg', type: 'image/jpeg', bytes: jpeg }, 1)
    ).toBe(true);
    const photo = await readMandatePhoto(4);
    expect(photo.name).toBe('erklaerung.jpg');
    expect(photo.type).toBe('image/jpeg');
    expect(Buffer.from(photo.bytes)).toEqual(jpeg);
  });

  it('lehnt fehlende Mitglieder und vorhandene Fotos ab', async () => {
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes('SELECT id FROM members')) return { rows: [], rowCount: 0 };
      return { rows: [], rowCount: 0 };
    });
    expect(await saveMandatePhoto(9, { name: 'a.jpg', type: 'image/jpeg', bytes: jpeg }, 1)).toBe(
      false
    );

    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text);
      if (sql.includes('SELECT id FROM members')) return { rows: [{ id: 4 }], rowCount: 1 };
      if (sql.includes('SELECT 1 FROM member_mandate_files')) return { rows: [{}], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });
    expect(await saveMandatePhoto(4, { name: 'a.jpg', type: 'image/jpeg', bytes: jpeg }, 1)).toBe(
      false
    );
    expect(await readMandatePhoto(4)).toBeNull();
  });

  it('laedt die Mitgliederliste auch ohne Fototabelle', async () => {
    const missing = new Error('missing');
    missing.code = '42P01';
    globalThis.__pg.query.mockRejectedValueOnce(missing);
    expect(await mandatePhotoNames()).toEqual(new Map());
    globalThis.__pg.query.mockRejectedValueOnce(new Error('down'));
    await expect(mandatePhotoNames()).rejects.toThrow(/down/);
  });
});
