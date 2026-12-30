'use client';

import { useId, useRef, useState } from 'react';
import Dialog from './Dialog';
import { createPortal } from 'react-dom';
import { sendAssemblyInvitation } from '../app/actions/mail';
import { invitationBatchSize } from '../lib/invitation-constants.mjs';
import { validEmail } from '../lib/patterns.mjs';
import { smileys } from '../lib/smileys.mjs';
import { useClientMounted } from './useClientMounted';

export default function InvitationDialog({ subject, body, recipientCount }) {
  const formRef = useRef(null);
  const bodyRef = useRef(null);
  const [open, setOpen] = useState(false);
  const mounted = useClientMounted();
  const [confirmAll, setConfirmAll] = useState(false);
  const [draftSubject, setDraftSubject] = useState(subject);
  const [draftBody, setDraftBody] = useState(body);
  const [addressError, setAddressError] = useState('');
  const [pending, setPending] = useState(false);
  const [state, setState] = useState(null);
  const [progress, setProgress] = useState(null);
  const titleId = useId();
  const fileId = useId();
  const testAddressId = useId();
  const bccId = useId();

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

  function insertSmiley(smiley) {
    const field = bodyRef.current;
    if (!field) {
      setDraftBody((current) => `${current}${smiley}`.slice(0, 8000));
      return;
    }
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    const next = `${field.value.slice(0, start)}${smiley}${field.value.slice(end)}`.slice(0, 8000);
    setDraftBody(next);
    requestAnimationFrame(() => {
      field.focus();
      const pos = Math.min(start + smiley.length, next.length);
      field.setSelectionRange(pos, pos);
    });
  }

  async function runTest(form) {
    const problem = testAddressProblem(form);
    if (problem) {
      setAddressError(problem);
      return;
    }
    setPending(true);
    setState(null);
    setProgress(null);
    try {
      const data = new FormData(form);
      data.set('mode', 'test');
      const result = await sendAssemblyInvitation(null, data);
      setState(result);
    } finally {
      setPending(false);
    }
  }

  async function runAllBatches(form) {
    setPending(true);
    setState(null);
    setProgress({ completed: 0, total: recipientCount, batch: 0, batches: 0 });
    try {
      let batchIndex = 0;
      let last = null;
      for (;;) {
        const data = new FormData(form);
        data.set('mode', 'all');
        data.set('batchIndex', String(batchIndex));
        if (batchIndex === 0) data.set('purgeSent', '1');
        last = await sendAssemblyInvitation(null, data);
        if (last?.progress) setProgress(last.progress);
        setState(last);
        if (last?.error || last?.done) break;
        batchIndex += 1;
        if (batchIndex > 500) {
          setState({ error: 'Der Versand wurde abgebrochen (zu viele Batches).' });
          break;
        }
      }
    } finally {
      setPending(false);
    }
  }

  const percent =
    progress && progress.total > 0
      ? Math.min(100, Math.round((100 * progress.completed) / progress.total))
      : null;

  return (
    <>
      <button className="btn btn-sm btn-primary" type="button" onClick={() => setOpen(true)}>
        Mail an alle
      </button>
      {open && mounted
        ? createPortal(
            <>
              <Dialog
                onClose={close}
                titleId={titleId}
                className="modal-dialog modal-lg modal-dialog-scrollable"
                closeOnEscape={!pending}
                dismissable={!pending}
              >
                <form
                  ref={formRef}
                  className="modal-content"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const submitter = event.nativeEvent?.submitter;
                    const mode = submitter?.value;
                    if (mode === 'test') {
                      rejectTestAddress(event, event.currentTarget);
                      if (testAddressProblem(event.currentTarget)) return;
                      void runTest(event.currentTarget);
                      return;
                    }
                    if (mode === 'all') {
                      void runAllBatches(event.currentTarget);
                    }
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
                    {pending && progress ? (
                      <div className="alert alert-info" role="status">
                        <div className="d-flex justify-content-between gap-2 mb-2">
                          <span>Versand läuft …</span>
                          <span>
                            {progress.completed}/{progress.total}
                            {progress.batches
                              ? ` (Batch ${progress.batch}/${progress.batches})`
                              : ''}
                          </span>
                        </div>
                        <div
                          className="progress"
                          role="progressbar"
                          aria-valuenow={percent ?? 0}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className="progress-bar progress-bar-striped progress-bar-animated"
                            style={{ width: `${percent ?? 0}%` }}
                          />
                        </div>
                        <div className="form-text mt-2 mb-0">
                          Es werden jeweils höchstens {invitationBatchSize} Adressen per BCC in
                          einer Mail versendet — keine Einzelmails.
                        </div>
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
                        disabled={pending}
                        onChange={(event) => setDraftSubject(event.target.value)}
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label" htmlFor={bccId}>
                        BCC (zusätzlich)
                      </label>
                      <input
                        id={bccId}
                        className="form-control"
                        name="bcc"
                        type="text"
                        autoComplete="off"
                        disabled={pending}
                        placeholder="weitere@example.de, noch@example.de"
                      />
                      <div className="form-text">
                        Mitglieder erhalten die Mail immer im BCC (je {invitationBatchSize} Adressen
                        pro Mail). Hier kannst du weitere BCC-Adressen ergänzen.
                      </div>
                    </div>
                    <div className="mb-3">
                      <label className="visually-hidden" htmlFor="invite-body">
                        Text
                      </label>
                      <textarea
                        id="invite-body"
                        ref={bodyRef}
                        className="form-control"
                        name="body"
                        rows={14}
                        maxLength={8000}
                        value={draftBody}
                        disabled={pending}
                        onChange={(event) => setDraftBody(event.target.value)}
                      />
                      <div className="board-chat-smileys mt-2" aria-label="Emoticons">
                        {smileys.map((smiley) => (
                          <button
                            key={smiley}
                            className="btn btn-sm btn-light"
                            type="button"
                            aria-label={smiley}
                            disabled={pending}
                            onClick={() => insertSmiley(smiley)}
                          >
                            {smiley}
                          </button>
                        ))}
                      </div>
                      <div className="form-text">
                        Platzhalter: {'{Verein}'}. Die Anrede lautet „Liebes Mitglied“. Änderungen
                        gelten für diesen Versand. Keine Kopie an die Vereinsadresse; Anhänge
                        behalten ihren Dateinamen.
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
                        disabled={pending}
                      />
                      <div className="form-text">
                        Die Datei wird der E-Mail angehängt (Originalname). Bei einem fortgesetzten
                        Versand nach Teilzustellung heißt der Anhang{' '}
                        <code>werde-mitglied-im-schulverein.pdf</code>.
                      </div>
                    </div>
                    {confirmAll ? (
                      <div className="alert alert-warning mt-3 mb-0" role="status">
                        <p className="mb-2">
                          Die Einladung wirklich an {recipientCount} Mitglieder senden? Es gehen
                          BCC- Sammelmails (max. {invitationBatchSize} Empfänger), keine
                          Einzelmails. Zuvor versendete Einzelmails mit demselben Betreff werden aus
                          „Gesendet“ entfernt.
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
                            onClick={(event) => rejectTestAddress(event, event.currentTarget.form)}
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
              </Dialog>
            </>,
            document.body
          )
        : null}
    </>
  );
}
