'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { sendDebitNotice } from '../app/actions';

export default function SepaDownload({ subject = '', body = '' }) {
  const titleId = useId();
  const confirmTitleId = useId();
  const dialogRef = useRef(null);
  const confirmRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    (confirming ? confirmRef : dialogRef).current?.focus();
    document.body.classList.add('modal-open');
    function onKeyDown(event) {
      if (event.key !== 'Escape' || pending) return;
      if (confirming) {
        setConfirming(false);
        return;
      }
      setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('modal-open');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, confirming, pending]);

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
          <div className="modal-backdrop fade show" onClick={close} />
          <div className="modal fade show d-block" role="presentation" onClick={close}>
            <div
              ref={dialogRef}
              className="modal-dialog modal-dialog-centered modal-dialog-scrollable"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              onClick={(event) => event.stopPropagation()}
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
                  <p className="mb-0">
                    Möchtest du jetzt eine Vorankündigung an alle Mitglieder senden?
                  </p>
                </div>
                <div className="modal-footer d-flex flex-wrap gap-2">
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={() => setConfirming(true)}
                    disabled={pending}
                  >
                    Vorankündigung senden
                  </button>
                  <a className="btn btn-outline-primary" href="/mitglieder/sepa">
                    SEPA-Liste herunterladen
                  </a>
                </div>
              </div>
            </div>
          </div>
          {confirming ? (
            <>
              <div
                className="modal-backdrop fade show"
                onClick={() => {
                  if (!pending) setConfirming(false);
                }}
              />
              <div
                className="modal fade show d-block"
                role="presentation"
                onClick={() => {
                  if (!pending) setConfirming(false);
                }}
              >
                <div
                  ref={confirmRef}
                  className="modal-dialog modal-dialog-centered"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={confirmTitleId}
                  tabIndex={-1}
                  onClick={(event) => event.stopPropagation()}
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
                </div>
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </>
  );
}
