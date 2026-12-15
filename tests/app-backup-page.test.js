import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/auth.js', () => ({
  boardUser: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock('../lib/backup-restore.mjs', () => ({
  listBackupSnapshots: vi.fn(async () => [
    {
      pathname: 'schulverein-backups/a.zip',
      label: 'A',
      uploadedAt: '2026-12-15T12:00:00.000Z',
      url: 'memory://a',
    },
  ]),
  backupZipPasswordConfigured: vi.fn(() => true),
}));

vi.mock('../lib/backup-blob.mjs', async () => {
  const actual = await vi.importActual('../lib/backup-blob.mjs');
  return {
    ...actual,
    blobConfigured: vi.fn(() => true),
    blobConfigStatus: vi.fn(() => ({ hasToken: true, hasStoreId: true, onVercel: true })),
  };
});

import BackupPage from '../app/(board)/backup/page.js';
import { boardUser } from '../lib/auth.js';
import { blobConfigured } from '../lib/backup-blob.mjs';
import { backupZipPasswordConfigured, listBackupSnapshots } from '../lib/backup-restore.mjs';

async function redirected(run) {
  try {
    await run();
    return '';
  } catch (error) {
    return error.url || '';
  }
}

beforeEach(() => {
  boardUser.mockReset();
  blobConfigured.mockReturnValue(true);
  backupZipPasswordConfigured.mockReturnValue(true);
  listBackupSnapshots.mockClear();
});

describe('backup page', () => {
  it('redirects guests and renders the panel for board users with backup access', async () => {
    boardUser.mockResolvedValueOnce(null);
    expect(await redirected(() => BackupPage())).toBe('/');

    boardUser.mockResolvedValueOnce({ id: 2, role_label: 'Beisitzer', backup_access: 'none' });
    expect(await redirected(() => BackupPage())).toBe('/');

    boardUser.mockResolvedValueOnce({ id: 2, role_label: 'Beisitzer' });
    const beisitz = await BackupPage();
    expect(beisitz.type?.name || beisitz.type?.displayName).toMatch(/BackupRestorePanel/);

    boardUser.mockResolvedValueOnce({ id: 1, name: 'Mario', role_label: 'Vorsitzende' });
    const page = await BackupPage();
    expect(page.props.canWrite).toBe(true);
    expect(page.props.zipPasswordReady).toBe(true);
    expect(page.props.snapshots).toHaveLength(1);

    backupZipPasswordConfigured.mockReturnValueOnce(false);
    boardUser.mockResolvedValueOnce({ id: 1, name: 'Mario', role_label: 'Vorsitzende' });
    const noPassword = await BackupPage();
    expect(noPassword.props.zipPasswordReady).toBe(false);

    blobConfigured.mockReturnValueOnce(false);
    boardUser.mockResolvedValueOnce({ id: 1, name: 'Mario', role_label: 'Vorsitzende' });
    const blocked = await BackupPage();
    expect(blocked.props.blobReady).toBe(false);

    blobConfigured.mockReturnValue(true);
    listBackupSnapshots.mockRejectedValueOnce(new Error('list'));
    boardUser.mockResolvedValueOnce({ id: 1, name: 'Mario', role_label: 'Vorsitzende' });
    const failedList = await BackupPage();
    expect(failedList.props.snapshots).toEqual([]);
  });
});
