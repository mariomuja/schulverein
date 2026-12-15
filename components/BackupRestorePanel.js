'use client';

import { useMemo, useState } from 'react';
import Dialog from './Dialog';
import { RESTORE_CONFIRM_WORD } from '../lib/backup-constants.mjs';
import { createBoardSnapshot, restoreBoardSnapshot } from '../app/actions/backup';

export default function BackupRestorePanel({
  snapshots = [],
  blobReady = true,
  blobStatus = null,
  canWrite = true,
}) {
  const [pathname, setPathname] = useState(snapshots[0]?.pathname || '');
  const [confirm, setConfirm] = useState('');
  const [open, setOpen] = useState(false);

  const selected = useMemo(
    () => snapshots.find((item) => item.pathname === pathname) || null,
    [snapshots, pathname]
  );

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
      <section className="mb-4">
        <h2 className="h5">Snapshot</h2>
        <p className="text-secondary small mb-2">
          Es wird ein ZIP aller öffentlichen Tabellen in privatem Vercel Blob gespeichert. Die
          letzten 10 Snapshots bleiben erhalten.
        </p>
        {canWrite ? (
          <form action={createBoardSnapshot}>
            <button className="btn btn-primary" type="submit">
              Snapshot erstellen
            </button>
          </form>
        ) : (
          <p className="text-secondary small mb-0">
            Nur Leserecht — Snapshots können nicht erstellt werden.
          </p>
        )}
      </section>

      <section>
        <h2 className="h5">Wiederherstellung</h2>
        <p className="text-secondary small mb-2">
          Fehlende Datensätze aus dem gewählten Snapshot werden ergänzt (Mitglieder, Förderanträge
          und alle anderen Tabellen). Vorhandene Datensätze bleiben unverändert. Der Snapshot wird
          nur als Ganzes verarbeitet; einzelne Tabellen können nicht ausgewählt werden. Die
          Einfügereihenfolge folgt den Fremdschlüssel-Abhängigkeiten.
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
              disabled={!canWrite}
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
                  className="btn btn-outline-danger"
                  type="button"
                  disabled={!selected}
                  onClick={() => {
                    setConfirm('');
                    setOpen(true);
                  }}
                >
                  Wiederherstellen
                </button>
                <div className="alert alert-warning mt-3 mb-0" role="note">
                  Beim Wiederherstellen werden keine Daten gelöscht. Es werden lediglich verlorene
                  Daten aus dem ausgewählten Snapshot wiederhergestellt. Existierende Daten in der
                  Datenbank werden nicht angetastet.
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
                onClick={() => setOpen(false)}
              />
            </div>
            <div className="modal-body">
              <p id="backup-restore-help">
                Aus dem Snapshot <strong>{selected?.label || pathname}</strong> werden nur fehlende
                Datensätze eingefügt. Bestehende Daten bleiben erhalten und werden nicht
                überschrieben oder gelöscht.
              </p>
              <label className="form-label" htmlFor="backup-confirm">
                Zur Bestätigung <code>{RESTORE_CONFIRM_WORD}</code> eingeben
              </label>
              <input
                id="backup-confirm"
                className="form-control"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() => setOpen(false)}
              >
                Abbrechen
              </button>
              <form action={restoreBoardSnapshot}>
                <input type="hidden" name="pathname" value={pathname} />
                <input type="hidden" name="confirm" value={confirm} />
                <button
                  className="btn btn-danger"
                  type="submit"
                  disabled={confirm.trim() !== RESTORE_CONFIRM_WORD}
                >
                  Wiederherstellen
                </button>
              </form>
            </div>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
