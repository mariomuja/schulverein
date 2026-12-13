'use client';

import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';

export default function SentMailList({
  mails = [],
  moreHref = '',
  caption = 'Gesendete Mails',
  emptyText = 'Im Ordner Gesendet liegen keine Mails.',
  whenLabel = 'Gesendet',
  onDelete,
}) {
  const [selected, setSelected] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const titleId = useId();
  const confirmTitleId = useId();
  const rows = Array.isArray(mails) ? mails : [];

  useEffect(() => {
    if (!selected && !pendingDelete) return undefined;
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      if (pendingDelete) setPendingDelete(null);
      else setSelected(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected, pendingDelete]);

  if (!rows.length) {
    return <p className="text-secondary small mb-0">{emptyText}</p>;
  }

  const open = (mail) => setSelected(mail);
  const attachments = Array.isArray(selected?.attachments) ? selected.attachments : [];
  const askDelete = (event, mail) => {
    event.stopPropagation();
    setDeleteError('');
    setPendingDelete(mail);
  };
  const confirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const result = await onDelete(pendingDelete);
      if (result?.ok) {
        setPendingDelete(null);
        return;
      }
      setDeleteError('Die Mail konnte nicht gelöscht werden.');
    } catch {
      setDeleteError('Die Mail konnte nicht gelöscht werden.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="table-responsive">
        <table className="table table-hover table-sm bg-white mb-0 small">
          {caption ? <caption className="caption-top text-body">{caption}</caption> : null}
          <thead>
            <tr>
              <th>{whenLabel}</th>
              <th>Betreff</th>
              <th className="member-delete-col">
                <span className="visually-hidden">Löschen</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((mail) => (
              <tr
                key={mail.id}
                className="sent-mail-row"
                tabIndex={0}
                onClick={() => open(mail)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    open(mail);
                  }
                }}
              >
                <td className="text-nowrap small">{mail.sentAt || '—'}</td>
                <td>{mail.subject || '(ohne Betreff)'}</td>
                <td className="member-delete-col text-end">
                  <button
                    type="button"
                    className="member-delete"
                    aria-label="Mail löschen"
                    onClick={(event) => askDelete(event, mail)}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    <i className="bi bi-x-lg" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {moreHref ? (
        <p className="small mb-0 mt-2">
          <Link href={moreHref}>Weitere Mails laden</Link>
        </p>
      ) : null}
      {selected
        ? createPortal(
            <>
              <div
                className="modal-backdrop fade show member-delete-backdrop"
                onClick={() => setSelected(null)}
              />
              <div
                className="modal fade show d-block member-delete-modal"
                role="presentation"
                onClick={() => setSelected(null)}
              >
                <div
                  className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={titleId}
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="modal-content">
                    <div className="modal-header">
                      <h2 className="modal-title h5" id={titleId}>
                        {selected.subject || '(ohne Betreff)'}
                      </h2>
                      <button
                        className="btn-close"
                        type="button"
                        aria-label="Schließen"
                        onClick={() => setSelected(null)}
                      />
                    </div>
                    <div className="modal-body">
                      <p className="mb-1">
                        <span className="text-secondary">{whenLabel}: </span>
                        {selected.sentAt || '—'}
                      </p>
                      <p className="mb-1">
                        <span className="text-secondary">Von: </span>
                        {selected.sender || '—'}
                      </p>
                      <p className="mb-1">
                        <span className="text-secondary">An: </span>
                        {selected.recipient || '—'}
                      </p>
                      {selected.copyTo ? (
                        <p className="mb-1">
                          <span className="text-secondary">CC: </span>
                          {selected.copyTo}
                        </p>
                      ) : null}
                      {attachments.length ? (
                        <p className="mb-1">
                          <span className="text-secondary">Anhänge: </span>
                          {attachments.join(', ')}
                        </p>
                      ) : null}
                      <pre className="sent-mail-body mb-0 mt-3">
                        {selected.body || 'Diese Mail hat keinen Text.'}
                      </pre>
                    </div>
                  </div>
                </div>
              </div>
            </>,
            document.body
          )
        : null}
      {pendingDelete
        ? createPortal(
            <>
              <div
                className="modal-backdrop fade show member-delete-backdrop"
                onClick={() => setPendingDelete(null)}
              />
              <div
                className="modal fade show d-block member-delete-modal"
                role="presentation"
                onClick={() => setPendingDelete(null)}
              >
                <div
                  className="modal-dialog modal-dialog-centered"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={confirmTitleId}
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="modal-content">
                    <div className="modal-header">
                      <h2 className="modal-title h5" id={confirmTitleId}>
                        Mail löschen
                      </h2>
                      <button
                        className="btn-close"
                        type="button"
                        aria-label="Schließen"
                        onClick={() => setPendingDelete(null)}
                      />
                    </div>
                    <div className="modal-body">
                      <p className="mb-0">
                        <strong>{pendingDelete.subject || '(ohne Betreff)'}</strong> wirklich
                        löschen? Die Mail wird aus dem Ordner entfernt.
                      </p>
                      {deleteError ? (
                        <div className="alert alert-warning mt-3 mb-0" role="status">
                          {deleteError}
                        </div>
                      ) : null}
                    </div>
                    <div className="modal-footer">
                      <button
                        className="btn btn-outline-secondary"
                        type="button"
                        onClick={() => setPendingDelete(null)}
                      >
                        Abbrechen
                      </button>
                      <button
                        className="btn btn-danger"
                        type="button"
                        onClick={confirmDelete}
                        disabled={deleting}
                      >
                        Löschen
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </>,
            document.body
          )
        : null}
    </>
  );
}
