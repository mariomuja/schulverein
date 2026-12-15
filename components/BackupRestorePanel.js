'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Dialog from './Dialog';
import { createBoardSnapshot, restoreBoardSnapshot } from '../app/actions/backup';
import { boardFlashMessage } from '../lib/board-i18n';

export default function BackupRestorePanel({
  snapshots = [],
  blobReady = true,
  blobStatus = null,
  canWrite = true,
}) {
  const router = useRouter();
  const [pathname, setPathname] = useState(snapshots[0]?.pathname || '');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);

  const selected = useMemo(
    () => snapshots.find((item) => item.pathname === pathname) || null,
    [snapshots, pathname]
  );
  const working = Boolean(busy);

  async function runAction(kind, action) {
    setBusy(kind);
    setNotice({
      tone: 'info',
      text:
        kind === 'create'
          ? 'Snapshot wird erstellt … Das kann einige Minuten dauern. Bitte warten.'
          : 'Wiederherstellung läuft … Das kann einige Minuten dauern. Bitte warten.',
    });
    try {
      const result = await action();
      const flash = result?.flash || (result?.ok ? 'backup-ok' : 'backup-fail');
      setNotice({
        tone: result?.ok ? 'success' : 'danger',
        text: boardFlashMessage('de', flash),
      });
      if (result?.ok) router.refresh();
    } catch (error) {
      const timedOut =
        error?.name === 'TimeoutError' ||
        error?.name === 'AbortError' ||
        /timeout|timed out|aborted/i.test(String(error?.message || error || ''));
      setNotice({
        tone: 'danger',
        text: timedOut
          ? 'Backup oder Wiederherstellung wurde abgebrochen (Zeitlimit). Bitte erneut starten — der Fortschritt bleibt erhalten.'
          : boardFlashMessage('de', 'backup-fail'),
      });
    } finally {
      setBusy('');
    }
  }

  if (!blobReady) {
    return (
      <div className="alert alert-warning" role="status">
        <p className="mb-2">
          Vercel Blob ist nicht konfiguriert. Im Blob-Store unter <strong>Projects</strong> →{' '}
          <strong>Update Project Connection</strong> den Haken{' '}
          <em>Add a read-write token env var to this connection</em> setzen (legt{' '}
          <code>BLOB_READ_WRITE_TOKEN</code> an) <strong>oder</strong> sicherstellen, dass{' '}
          <code>BLOB_STORE_ID</code> in Production gesetzt ist. Danach Production neu deployen.
        </p>
        {blobStatus ? (
          <p className="mb-0 small">
            Status: Token {blobStatus.hasToken ? 'ja' : 'nein'}, Store-ID{' '}
            {blobStatus.hasStoreId ? 'ja' : 'nein'}, Vercel {blobStatus.onVercel ? 'ja' : 'nein'}.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <>
      {notice ? (
        <div
          className={`alert alert-${notice.tone === 'info' ? 'primary' : notice.tone === 'success' ? 'success' : 'danger'}`}
          role="status"
          aria-live="polite"
        >
          {working ? (
            <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
          ) : null}
          {notice.text}
        </div>
      ) : null}

      <section className="mb-4" aria-busy={busy === 'create' || undefined}>
        <h2 className="h5">Snapshot</h2>
        <p className="text-secondary small mb-2">
          Erstelle nach größeren Änderungen ein Snapshot, um die Daten im Notfall wiederherstellen
          zu können. Es wird ein verschlüsseltes ZIP aller Tabellen gespeichert. Die letzten 10
          Snapshots bleiben erhalten.
        </p>
        {canWrite ? (
          <button
            className="btn btn-primary"
            type="button"
            disabled={working}
            aria-busy={busy === 'create' || undefined}
            onClick={() => runAction('create', () => createBoardSnapshot())}
          >
            {busy === 'create' ? 'Snapshot wird erstellt …' : 'Snapshot erstellen'}
          </button>
        ) : (
          <p className="text-secondary small mb-0">
            Nur Leserecht — Snapshots können nicht erstellt werden.
          </p>
        )}
      </section>

      <section aria-busy={busy === 'restore' || undefined}>
        <h2 className="h5">Wiederherstellung</h2>
        <p className="text-secondary small mb-2">
          Fehlende Datensätze aus dem gewählten Snapshot werden ergänzt (Mitglieder, Förderanträge
          und alle anderen Tabellen). Vorhandene Datensätze bleiben unverändert. Bei einem Zeitlimit
          einfach erneut starten — bereits übernommene Datensätze werden übersprungen.
        </p>
        {snapshots.length === 0 ? (
          <p className="text-secondary mb-0">Noch keine Snapshots vorhanden.</p>
        ) : (
          <>
            <label className="form-label" htmlFor="backup-snapshot">
              Snapshot
            </label>
            <select
              id="backup-snapshot"
              className="form-select mb-3"
              value={pathname}
              onChange={(event) => setPathname(event.target.value)}
              disabled={!canWrite || working}
            >
              {snapshots.map((item) => (
                <option key={item.pathname} value={item.pathname}>
                  {item.label}
                </option>
              ))}
            </select>
            {canWrite ? (
              <>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={!selected || working}
                  aria-busy={busy === 'restore' || undefined}
                  onClick={() => setOpen(true)}
                >
                  {busy === 'restore' ? 'Wiederherstellung läuft …' : 'Wiederherstellen'}
                </button>
                <div className="alert alert-warning mt-3 mb-0" role="note">
                  Beim Wiederherstellen werden keine Daten gelöscht oder geändert. Es werden
                  lediglich verlorene Daten aus dem ausgewählten Snapshot wiederhergestellt.
                  Existierende Daten in der Datenbank werden nicht angetastet.
                </div>
              </>
            ) : (
              <p className="text-secondary small mb-0">
                Nur Leserecht — Wiederherstellen ist nicht freigeschaltet.
              </p>
            )}
          </>
        )}
      </section>

      {open ? (
        <Dialog
          titleId="backup-restore-title"
          onClose={() => setOpen(false)}
          describedBy="backup-restore-help"
        >
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title fs-5" id="backup-restore-title">
                Verlorene Daten wiederherstellen?
              </h2>
              <button
                type="button"
                className="btn-close"
                aria-label="Schließen"
                disabled={working}
                onClick={() => setOpen(false)}
              />
            </div>
            <div className="modal-body">
              <p id="backup-restore-help" className="mb-0">
                Aus dem Snapshot <strong>{selected?.label || pathname}</strong> werden nur fehlende
                Datensätze eingefügt. Bestehende Daten bleiben erhalten und werden nicht
                überschrieben oder gelöscht.
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={working}
                onClick={() => setOpen(false)}
              >
                Abbrechen
              </button>
              <button
                className="btn btn-primary"
                type="button"
                disabled={working}
                onClick={async () => {
                  setOpen(false);
                  const formData = new FormData();
                  formData.set('pathname', pathname);
                  await runAction('restore', () => restoreBoardSnapshot(formData));
                }}
              >
                Wiederherstellen
              </button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
