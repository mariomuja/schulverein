import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/backup-restore.mjs', () => ({
  createBackupSnapshot: vi.fn(async () => ({
    pathname: 'schulverein-backups/x.zip',
    tableCount: 1,
  })),
  restoreBackupSnapshot: vi.fn(async () => ({ ok: true, tableCount: 1 })),
  listBackupSnapshots: vi.fn(async () => []),
}));

vi.mock('../lib/backup-blob.mjs', async () => {
  const actual = await vi.importActual('../lib/backup-blob.mjs');
  return {
    ...actual,
    blobConfigured: vi.fn(() => true),
  };
});

vi.mock('../lib/auth.js', () => ({
  getUser: vi.fn(async () => ({ id: 1, name: 'Mario', role_label: 'Vorsitzende' })),
  boardUser: vi.fn(async () => ({ id: 1, name: 'Mario', role_label: 'Vorsitzende' })),
}));

import { createBoardSnapshot, restoreBoardSnapshot } from '../app/actions/backup.js';
import { createBackupSnapshot, restoreBackupSnapshot } from '../lib/backup-restore.mjs';
import { blobConfigured } from '../lib/backup-blob.mjs';
import { getUser } from '../lib/auth.js';

function form(data) {
  return {
    get(name) {
      return data[name];
    },
  };
}

beforeEach(() => {
  globalThis.__next.cookies.clear();
  globalThis.__next.revalidated.length = 0;
  createBackupSnapshot.mockClear();
  restoreBackupSnapshot.mockClear();
  blobConfigured.mockReturnValue(true);
  getUser.mockResolvedValue({ id: 1, name: 'Mario', role_label: 'Vorsitzende' });
});

describe('backup actions', () => {
  it('creates and restores snapshots for the chair', async () => {
    await expect(createBoardSnapshot()).resolves.toEqual({ ok: true, flash: 'backup-ok' });
    expect(globalThis.__next.revalidated).toContain('/backup');

    await expect(
      restoreBoardSnapshot(form({ pathname: 'schulverein-backups/x.zip' }))
    ).resolves.toEqual({ ok: true, flash: 'backup-restored' });
    expect(globalThis.__next.revalidated).toContain('/backup');
  });

  it('guards rights, blob config and restore failures', async () => {
    getUser.mockResolvedValueOnce({
      id: 2,
      name: 'Ada',
      role_label: 'Beisitzer',
      backup_access: 'none',
    });
    await expect(createBoardSnapshot()).resolves.toEqual({ ok: false, flash: 'recht' });

    getUser.mockResolvedValueOnce({
      id: 2,
      name: 'Ada',
      role_label: 'Beisitzer',
      backup_access: 'read',
    });
    await expect(createBoardSnapshot()).resolves.toEqual({ ok: false, flash: 'recht' });

    getUser.mockResolvedValue({
      id: 2,
      name: 'Ada',
      role_label: 'Beisitzer',
      backup_access: 'write',
    });
    await expect(createBoardSnapshot()).resolves.toEqual({ ok: true, flash: 'backup-ok' });

    getUser.mockResolvedValue({ id: 1, name: 'Mario', role_label: 'Vorsitzende' });
    blobConfigured.mockReturnValueOnce(false);
    await expect(createBoardSnapshot()).resolves.toEqual({ ok: false, flash: 'backup-blob' });

    blobConfigured.mockReturnValue(true);
    getUser.mockResolvedValueOnce({
      id: 2,
      name: 'Ada',
      role_label: 'Beisitzer',
      backup_access: 'none',
    });
    await expect(
      restoreBoardSnapshot(form({ pathname: 'schulverein-backups/x.zip' }))
    ).resolves.toEqual({ ok: false, flash: 'recht' });

    getUser.mockResolvedValue({ id: 1, name: 'Mario', role_label: 'Vorsitzende' });
    blobConfigured.mockReturnValueOnce(false);
    await expect(
      restoreBoardSnapshot(form({ pathname: 'schulverein-backups/x.zip' }))
    ).resolves.toEqual({ ok: false, flash: 'backup-blob' });

    blobConfigured.mockReturnValue(true);
    restoreBackupSnapshot.mockResolvedValueOnce({ ok: false, error: 'snapshot' });
    await expect(
      restoreBoardSnapshot(form({ pathname: 'schulverein-backups/x.zip' }))
    ).resolves.toEqual({ ok: false, flash: 'backup-fail' });

    restoreBackupSnapshot.mockRejectedValueOnce(new Error('boom'));
    await expect(
      restoreBoardSnapshot(form({ pathname: 'schulverein-backups/x.zip' }))
    ).resolves.toEqual({ ok: false, flash: 'backup-fail' });

    createBackupSnapshot.mockRejectedValueOnce(new Error('nope'));
    await expect(createBoardSnapshot()).resolves.toEqual({ ok: false, flash: 'backup-fail' });

    restoreBackupSnapshot.mockClear();
    await expect(restoreBoardSnapshot(form({ pathname: null }))).resolves.toEqual({
      ok: false,
      flash: 'backup-fail',
    });
    expect(restoreBackupSnapshot).not.toHaveBeenCalled();

    await expect(restoreBoardSnapshot('schulverein-backups/x.zip')).resolves.toEqual({
      ok: true,
      flash: 'backup-restored',
    });
    expect(restoreBackupSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: 'schulverein-backups/x.zip' })
    );

    await expect(restoreBoardSnapshot({ pathname: 'schulverein-backups/y.zip' })).resolves.toEqual({
      ok: true,
      flash: 'backup-restored',
    });
    expect(restoreBackupSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: 'schulverein-backups/y.zip' })
    );

    await expect(restoreBoardSnapshot(undefined)).resolves.toEqual({
      ok: false,
      flash: 'backup-fail',
    });
  });
});
