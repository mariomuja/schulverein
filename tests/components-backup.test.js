/** @vitest-environment happy-dom */
import { createElement as h } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installBrowser } from './components-support.js';
import BackupRestorePanel from '../components/BackupRestorePanel.js';

vi.mock('../app/actions/backup.js', () => ({
  createBoardSnapshot: vi.fn(async () => ({ ok: true, flash: 'backup-ok' })),
  restoreBoardSnapshot: vi.fn(async (formData) => {
    formData.get('pathname');
    return { ok: true, flash: 'backup-restored' };
  }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

import { createBoardSnapshot, restoreBoardSnapshot } from '../app/actions/backup.js';

let restoreBrowser = () => {};

beforeEach(() => {
  restoreBrowser = installBrowser();
  createBoardSnapshot.mockClear();
  restoreBoardSnapshot.mockClear();
});

afterEach(() => {
  cleanup();
  restoreBrowser();
});

describe('BackupRestorePanel', () => {
  it('shows blob warning and snapshot controls', async () => {
    const user = userEvent.setup();
    const missingBare = render(h(BackupRestorePanel, { snapshots: [], blobReady: false }));
    expect(screen.getByText(/BLOB_READ_WRITE_TOKEN/)).toBeTruthy();
    expect(screen.queryByText(/Status:/)).toBeNull();
    missingBare.unmount();

    const missingYes = render(
      h(BackupRestorePanel, {
        snapshots: [],
        blobReady: false,
        blobStatus: { hasToken: true, hasStoreId: true, onVercel: false },
      })
    );
    expect(screen.getByText(/Token ja/)).toBeTruthy();
    expect(screen.getByText(/Store-ID ja/)).toBeTruthy();
    expect(screen.getByText(/Vercel nein/)).toBeTruthy();
    missingYes.unmount();

    const missingNo = render(
      h(BackupRestorePanel, {
        snapshots: [],
        blobReady: false,
        blobStatus: { hasToken: false, hasStoreId: false, onVercel: true },
      })
    );
    expect(screen.getByText(/Token nein/)).toBeTruthy();
    expect(screen.getByText(/Store-ID nein/)).toBeTruthy();
    expect(screen.getByText(/Vercel ja/)).toBeTruthy();
    missingNo.unmount();

    const empty = render(h(BackupRestorePanel, { snapshots: [], blobReady: true }));
    expect(screen.getByText(/Noch keine Snapshots/)).toBeTruthy();
    expect(screen.getByText(/Erstelle nach größeren Änderungen ein Snapshot/)).toBeTruthy();
    expect(screen.getByText(/verschlüsseltes ZIP/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Snapshot erstellen' })).toBeTruthy();
    empty.unmount();

    const readonly = render(
      h(BackupRestorePanel, {
        snapshots: [{ pathname: 'schulverein-backups/a.zip', label: 'Snap A' }],
        blobReady: true,
        canWrite: false,
      })
    );
    expect(screen.getByText(/Nur Leserecht — Snapshots können nicht erstellt/)).toBeTruthy();
    expect(screen.getByText(/Wiederherstellen ist nicht freigeschaltet/)).toBeTruthy();
    readonly.unmount();

    const snapshots = [
      { pathname: 'schulverein-backups/a.zip', label: 'Snap A' },
      { pathname: 'schulverein-backups/b.zip', label: '' },
    ];
    render(h(BackupRestorePanel, { snapshots, blobReady: true }));
    expect(screen.getByLabelText('Snapshot')).toBeTruthy();
    expect(
      screen.getByText(/Beim Wiederherstellen werden keine Daten gelöscht oder geändert/)
    ).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Snapshot'), 'schulverein-backups/b.zip');
    await user.click(screen.getByRole('button', { name: 'Wiederherstellen' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/nur fehlende Datensätze/)).toBeTruthy();
    expect(screen.getByText(/schulverein-backups\/b\.zip/)).toBeTruthy();
    const buttons = screen.getAllByRole('button', { name: 'Wiederherstellen' });
    expect(buttons.at(-1).disabled).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Wiederherstellen' }));
    await user.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Wiederherstellen' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();

    let resolveCreate;
    createBoardSnapshot.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        })
    );
    await user.click(screen.getByRole('button', { name: 'Snapshot erstellen' }));
    expect(
      await screen.findByText(/Snapshot wird erstellt … Das kann einige Minuten/)
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Snapshot wird erstellt …' }).disabled).toBe(true);
    resolveCreate({ ok: true, flash: 'backup-ok' });
    expect(await screen.findByText(/Snapshot wurde gespeichert/)).toBeTruthy();

    let resolveRestore;
    let restoreArg;
    restoreBoardSnapshot.mockImplementationOnce(
      (formData) =>
        new Promise((resolve) => {
          restoreArg = formData;
          resolveRestore = resolve;
        })
    );
    await user.click(screen.getByRole('button', { name: 'Wiederherstellen' }));
    await user.click(screen.getAllByRole('button', { name: 'Wiederherstellen' }).at(-1));
    expect(
      await screen.findByText(/Wiederherstellung läuft … Das kann einige Minuten/)
    ).toBeTruthy();
    expect(restoreArg).toBeInstanceOf(FormData);
    expect(restoreArg.get('pathname')).toBe('schulverein-backups/b.zip');
    resolveRestore({ ok: true, flash: 'backup-restored' });
    expect(await screen.findByText(/wiederhergestellt/i)).toBeTruthy();

    createBoardSnapshot.mockRejectedValueOnce(new Error('network'));
    await user.click(screen.getByRole('button', { name: 'Snapshot erstellen' }));
    expect(
      await screen.findByText(/Backup oder Wiederherstellung ist fehlgeschlagen/)
    ).toBeTruthy();

    createBoardSnapshot.mockRejectedValueOnce(
      Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })
    );
    await user.click(screen.getByRole('button', { name: 'Snapshot erstellen' }));
    expect(await screen.findByText(/abgebrochen \(Zeitlimit\)/)).toBeTruthy();

    createBoardSnapshot.mockRejectedValueOnce(
      Object.assign(new Error('aborted'), { name: 'AbortError' })
    );
    await user.click(screen.getByRole('button', { name: 'Snapshot erstellen' }));
    expect(await screen.findByText(/abgebrochen \(Zeitlimit\)/)).toBeTruthy();

    createBoardSnapshot.mockRejectedValueOnce(new Error('request timed out'));
    await user.click(screen.getByRole('button', { name: 'Snapshot erstellen' }));
    expect(await screen.findByText(/abgebrochen \(Zeitlimit\)/)).toBeTruthy();

    createBoardSnapshot.mockRejectedValueOnce('aborted');
    await user.click(screen.getByRole('button', { name: 'Snapshot erstellen' }));
    expect(await screen.findByText(/abgebrochen \(Zeitlimit\)/)).toBeTruthy();

    createBoardSnapshot.mockRejectedValueOnce(null);
    await user.click(screen.getByRole('button', { name: 'Snapshot erstellen' }));
    expect(
      await screen.findByText(/Backup oder Wiederherstellung ist fehlgeschlagen/)
    ).toBeTruthy();

    createBoardSnapshot.mockResolvedValueOnce({ ok: false });
    await user.click(screen.getByRole('button', { name: 'Snapshot erstellen' }));
    expect(
      await screen.findByText(/Backup oder Wiederherstellung ist fehlgeschlagen/)
    ).toBeTruthy();
    expect(screen.getByRole('status').className).toContain('alert-danger');

    createBoardSnapshot.mockResolvedValueOnce({ ok: true });
    await user.click(screen.getByRole('button', { name: 'Snapshot erstellen' }));
    expect(await screen.findByText(/Snapshot wurde gespeichert/)).toBeTruthy();
  });
});
