'use client';

import { useActionState, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { sendAssemblyInvitation } from '../app/actions';
import { validEmail } from '../lib/patterns.mjs';

export default function InvitationDialog({ subject, body, recipientCount }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [draftSubject, setDraftSubject] = useState(subject);
  const [draftBody, setDraftBody] = useState(body);
  const [addressError, setAddressError] = useState('');
  const [state, action, pending] = useActionState(sendAssemblyInvitation, null);
  const titleId = useId();
  const fileId = useId();
  const testAddressId = useId();

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape' && !pending) setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, pending]);

  function close() {
    if (!pending) setOpen(false);
  }

  function testAddressProblem(form) {
    const address = String(form?.elements.testAddress?.value ?? '').trim();
    if (!address) return 'Bitte eine E-Mail-Adresse für die Testnachricht eingeben.';
    if (!validEmail(address)) return 'Bitte eine gültige E-Mail-Adresse eingeben.';
    return '';
  }

  function rejectTestAddress(event, form) {
    const problem = testAddressProblem(form);
    if (!problem) {
      setAddressError('');
      return;
    }
    event.preventDefault();
    setAddressError(problem);
  }

  return (
    <>
      <button className="btn btn-sm btn-primary" type="button" onClick={() => setOpen(true)}>
        Mail an alle
      </button>
      {open && mounted
        ? createPortal(
            <>
              <div className="modal-backdrop fade show" onClick={close} />
              <div className="modal fade show d-block" role="presentation" onClick={close}>
                <div
                  className="modal-dialog modal-lg modal-dialog-scrollable"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={titleId}
                  onClick={(event) => event.stopPropagation()}
                >
                  <form
                    action={action}
                    className="modal-content"
                    onSubmit={(event) => {
                      if (event.nativeEvent?.submitter?.value !== 'test') return;
                      rejectTestAddress(event, event.currentTarget);
                    }}
                  >
                    <div className="modal-header">
                      <h2 className="modal-title h5" id={titleId}>
                        Mail an alle Mitglieder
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
                      {state?.message ? (
                        <div className="alert alert-success" role="status">
                          {state.message}
                        </div>
                      ) : null}
                      {state?.error ? (
                        <div className="alert alert-warning" role="status">
                          {state.error}
                        </div>
                      ) : null}
                      <div className="mb-3">
                        <label className="form-label" htmlFor="invite-subject">
                          Betreff
                        </label>
                        <input
                          id="invite-subject"
                          className="form-control"
                          name="subject"
                          value={draftSubject}
                          maxLength={200}
                          onChange={(event) => setDraftSubject(event.target.value)}
                        />
                      </div>
                      <div className="mb-3">
                        <label className="visually-hidden" htmlFor="invite-body">
                          Text
                        </label>
                        <textarea
                          id="invite-body"
                          className="form-control"
                          name="body"
                          rows={14}
                          maxLength={8000}
                          value={draftBody}
                          onChange={(event) => setDraftBody(event.target.value)}
                        />
                        <div className="form-text">
                          Platzhalter: {'{Verein}'}. Die Anrede lautet „Liebes Mitglied“. Änderungen
                          gelten für diesen Versand.
                        </div>
                      </div>
                      <div>
                        <label className="form-label" htmlFor={fileId}>
                          Einladung als PDF
                        </label>
                        <input
                          id={fileId}
                          className="form-control"
                          name="agenda"
                          type="file"
                          accept="application/pdf,.pdf"
                        />
                        <div className="form-text">Die Datei wird der E-Mail angehängt.</div>
                      </div>
                      {confirmAll ? (
                        <div className="alert alert-warning mt-3 mb-0" role="status">
                          <p className="mb-2">
                            Die Einladung wirklich an {recipientCount} Mitglieder senden?
                          </p>
                          <div className="d-flex flex-wrap gap-2">
                            <button
                              className="btn btn-outline-secondary btn-sm"
                              type="button"
                              onClick={() => setConfirmAll(false)}
                              disabled={pending}
                            >
                              Abbrechen
                            </button>
                            <button
                              className="btn btn-primary btn-sm"
                              type="submit"
                              name="mode"
                              value="all"
                              disabled={pending || recipientCount < 1}
                            >
                              {pending ? 'Wird gesendet …' : 'Senden'}
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                    {confirmAll ? null : (
                      <div className="modal-footer flex-column align-items-stretch gap-3 flex-md-row align-items-md-center">
                        <div className="w-100 flex-md-grow-1">
                          <label className="form-label" htmlFor={testAddressId}>
                            E-Mail-Adresse
                          </label>
                          <div className="d-grid gap-2 d-md-flex">
                            <input
                              id={testAddressId}
                              className={`form-control invite-test-address${addressError ? ' is-invalid' : ''}`}
                              type="email"
                              name="testAddress"
                              placeholder="name@example.de"
                              inputMode="email"
                              autoComplete="email"
                              autoCapitalize="none"
                              maxLength={240}
                              spellCheck={false}
                              disabled={pending}
                              aria-invalid={addressError ? true : undefined}
                              aria-describedby={addressError ? `${testAddressId}-error` : undefined}
                              onChange={() => setAddressError('')}
                              onBlur={(event) => {
                                const address = event.target.value.trim();
                                if (address && !validEmail(address)) {
                                  setAddressError('Bitte eine gültige E-Mail-Adresse eingeben.');
                                }
                              }}
                            />
                            <button
                              className="btn btn-outline-primary text-nowrap"
                              type="submit"
                              name="mode"
                              value="test"
                              disabled={pending}
                              formNoValidate
                              onClick={(event) =>
                                rejectTestAddress(event, event.currentTarget.form)
                              }
                            >
                              {pending ? 'Wird gesendet …' : 'Test an diese Mail-Adresse'}
                            </button>
                          </div>
                          {addressError ? (
                            <div
                              className="invalid-feedback d-block"
                              id={`${testAddressId}-error`}
                              role="status"
                            >
                              {addressError}
                            </div>
                          ) : null}
                        </div>
                        <button
                          className="btn btn-primary"
                          type="button"
                          disabled={pending || recipientCount < 1}
                          onClick={() => setConfirmAll(true)}
                        >
                          An alle Mitglieder senden
                        </button>
                      </div>
                    )}
                  </form>
                </div>
              </div>
            </>,
            document.body
          )
        : null}
    </>
  );
}
