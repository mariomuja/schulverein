import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pendingDocumentNotices, rememberDocumentNotices } from '../lib/document-notice.js';

const reader = {
  id: 2,
  name: 'Meike',
  role_label: 'Stellvertretende Vorsitzende',
  documents_access: 'write',
  join_link: false,
};

beforeEach(() => {
  globalThis.__pg.query.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('pendingDocumentNotices', () => {
  it('liefert ungelesene fremde Dokumente und bleibt ohne Leserecht still', async () => {
    expect(await pendingDocumentNotices(null)).toEqual([]);
    expect(
      await pendingDocumentNotices({ ...reader, documents_access: 'none', role_label: 'Beisitzer' })
    ).toEqual([]);
    expect(globalThis.__pg.query).not.toHaveBeenCalled();

    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [
        { id: 23, file_name: 'KSt Erklärung 2025.pdf' },
        { id: 24, file_name: 'KSt Erklärung 2025 Tätigkeitsbericht.pdf' },
      ],
    });
    expect(await pendingDocumentNotices(reader)).toEqual([
      { id: 23, name: 'KSt Erklärung 2025.pdf' },
      { id: 24, name: 'KSt Erklärung 2025 Tätigkeitsbericht.pdf' },
    ]);
    expect(globalThis.__pg.query.mock.calls[0][1]).toEqual([2]);

    globalThis.__pg.query.mockRejectedValueOnce(new Error('db'));
    expect(await pendingDocumentNotices(reader)).toEqual([]);
  });
});

describe('rememberDocumentNotices', () => {
  it('merkt nur gültige Dokumentkennungen', async () => {
    await rememberDocumentNotices(null, [23]);
    await rememberDocumentNotices({ ...reader, documents_access: 'none' }, [23]);
    await rememberDocumentNotices(reader, []);
    await rememberDocumentNotices(reader, ['x', 0, -1]);
    expect(globalThis.__pg.query).not.toHaveBeenCalled();

    globalThis.__pg.query.mockResolvedValueOnce({ rows: [], rowCount: 2 });
    await rememberDocumentNotices(reader, [23, 23, 24]);
    expect(globalThis.__pg.query.mock.calls[0][1]).toEqual([2, [23, 24]]);

    globalThis.__pg.query.mockRejectedValueOnce(new Error('db'));
    await rememberDocumentNotices(reader, [23]);
  });
});
