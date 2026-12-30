'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import Dialog from './Dialog';
import { sendDebitNotice } from '../app/actions/mail';

export default function SepaDownload({
  subject = '',
  body = '',
  canExport = true,
  canSend = true,
}) {
  const titleId = useId();
  const confirmTitleId = useId();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState(null);

  function close() {
    if (pending) return;
    setConfirming(false);
    setOpen(false);
  }

  async function send() {
    setPending(true);
    try {
      setResult(await sendDebitNotice());
      setConfirming(false);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1"
        type="button"
        onClick={() => {
          setResult(null);
          setOpen(true);
        }}
      >
        <i className="bi bi-download" aria-hidden="true" />
        SEPA
      </button>
      {open ? (
        <>
          <Dialog
            onClose={close}
            titleId={titleId}
            className="modal-dialog modal-dialog-centered modal-dialog-scrollable"
          >
            <div className="modal-content">
              <div className="modal-header">
                <h2 className="modal-title h5" id={titleId}>
                  Vorankündigung
                </h2>
                <button
                  className="btn-close"
                  type="button"
                  aria-label="Schließen"
                  onClick={close}
                  disabled={pending}
                />
              </div>
              <div className="modal-body">
                {result?.message ? (
                  <div className="alert alert-success" role="status">
                    {result.message}
                  </div>
                ) : null}
                {result?.error ? (
                  <div className="alert alert-warning" role="status">
                    {result.error}
                  </div>
                ) : null}
                <p>
                  Vor der Abbuchung sollte eine E-Mail an alle Mitglieder als Vorankündigung
                  gesendet werden, um die Zahl der Rückläufer klein zu halten.
                </p>
                {subject || body ? (
                  <div className="mb-3">
                    <div className="form-label">Vorschau</div>
                    <div className="border rounded p-3 bg-light">
                      {subject ? <div className="fw-semibold mb-2">{subject}</div> : null}
                      {body ? <div className="mail-preview mb-0">{body}</div> : null}
                    </div>
                  </div>
                ) : null}
                {canSend ? (
                  <p className="mb-0">
                    Möchtest du jetzt eine Vorankündigung an alle Mitglieder senden?
                  </p>
                ) : null}
              </div>
              <div className="modal-footer d-flex flex-wrap gap-2">
                {canSend ? (
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={() => setConfirming(true)}
                    disabled={pending}
                  >
                    Vorankündigung senden
                  </button>
                ) : null}
                {canExport ? (
                  <Link className="btn btn-outline-primary" href="/mitglieder/sepa">
                    SEPA-Liste herunterladen
                  </Link>
                ) : null}
              </div>
            </div>
          </Dialog>
          {confirming ? (
            <>
              <Dialog
                onClose={() => {
                  if (!pending) setConfirming(false);
                }}
                titleId={confirmTitleId}
                className="modal-dialog modal-dialog-centered"
              >
                <div className="modal-content">
                  <div className="modal-header">
                    <h2 className="modal-title h5" id={confirmTitleId}>
                      Vorankündigung senden
                    </h2>
                    <button
                      className="btn-close"
                      type="button"
                      aria-label="Schließen"
                      onClick={() => setConfirming(false)}
                      disabled={pending}
                    />
                  </div>
                  <div className="modal-body">
                    <p className="mb-0">
                      Wenn du Senden drückst, wird eine Vorankündigung der Abbuchung an alle
                      Mitglieder versendet.
                    </p>
                  </div>
                  <div className="modal-footer">
                    <button
                      className="btn btn-primary"
                      type="button"
                      onClick={send}
                      disabled={pending}
                    >
                      {pending ? 'Wird gesendet …' : 'Senden'}
                    </button>
                  </div>
                </div>
              </Dialog>
            </>
          ) : null}
        </>
      ) : null}
    </>
  );
}
