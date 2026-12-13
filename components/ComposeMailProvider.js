'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useActionState,
} from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import { sendBoardMail } from '../app/actions';
import { storeComposeRequest, takeComposeRequest } from '../lib/compose-mail-storage';
import { composeTextGap, maxComposeAttachments } from '../lib/mail-compose.mjs';
import { maxReceiptBytes } from '../lib/receipts';

const ComposeMailContext = createContext(null);

export function useComposeMail() {
  return useContext(ComposeMailContext);
}

const emptyDraft = { to: '', cc: '', bcc: '', subject: '', body: '' };
const composeTextMessage = 'Bitte Betreff und Text ausfüllen.';

function ComposeConfirm({ address, onYes, onNo, titleId }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onNo();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onNo]);
  if (!mounted) return null;
  return createPortal(
    <>
      <div className="modal-backdrop fade show" onClick={onNo} />
      <div className="modal fade show d-block" role="presentation" onClick={onNo}>
        <div
          className="modal-dialog modal-dialog-centered"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title h5" id={titleId}>
                Mail schreiben
              </h2>
              <button className="btn-close" type="button" aria-label="Schließen" onClick={onNo} />
            </div>
            <div className="modal-body d-flex flex-column gap-3">
              <p className="mb-0">
                Möchtest Du eine Mail an <span className="text-break">{address}</span> schreiben?
              </p>
              <div className="d-flex flex-wrap gap-2">
                <button className="btn btn-outline-secondary" type="button" onClick={onNo}>
                  Nein
                </button>
                <button className="btn btn-primary" type="button" onClick={onYes}>
                  Ja
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>,
    document.body
  );
}

function ComposeDialog({ open, draft, focusSubject, onClose, onSent }) {
  const [mounted, setMounted] = useState(false);
  const [textGap, setTextGap] = useState(null);
  const [state, action, pending] = useActionState(sendBoardMail, null);
  const titleId = useId();
  const subjectId = useId();
  const toId = useId();
  const subjectRef = useRef(null);
  const toRef = useRef(null);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return undefined;
    document.body.classList.add('modal-open');
    function onKeyDown(event) {
      if (event.key === 'Escape' && !pending) onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('modal-open');
    };
  }, [open, pending, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const timer = window.setTimeout(() => {
      const target = focusSubject ? subjectRef.current : toRef.current;
      target?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, focusSubject, draft.to]);

  useEffect(() => {
    if (state?.ok) {
      onSent();
      onClose();
    }
  }, [state, onClose, onSent]);

  function rejectEmptyText(event, form) {
    const gap = composeTextGap(form.elements.subject.value, form.elements.body.value);
    if (!gap) {
      setTextGap(null);
      return;
    }
    event.preventDefault();
    setTextGap(gap);
  }

  if (!open || !mounted) return null;

  const attachHint = `Fotos oder PDF bis ${Math.round(maxReceiptBytes / (1024 * 1024))} MB, höchstens ${maxComposeAttachments} Dateien.`;
  const showTextError = Boolean(textGap) || state?.error === 'text';

  return createPortal(
    <>
      <div
        className="modal-backdrop fade show"
        onClick={() => {
          if (!pending) onClose();
        }}
      />
      <div
        className="modal fade show d-block"
        role="presentation"
        onClick={() => {
          if (!pending) onClose();
        }}
      >
        <div
          className="modal-dialog modal-lg modal-dialog-scrollable compose-mail-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(event) => event.stopPropagation()}
        >
          <form
            action={action}
            className="modal-content"
            encType="multipart/form-data"
            onSubmit={(event) => rejectEmptyText(event, event.currentTarget)}
          >
            <div className="modal-header">
              <h2 className="modal-title h5" id={titleId}>
                Neue Mail
              </h2>
              <button
                className="btn-close"
                type="button"
                aria-label="Schließen"
                disabled={pending}
                onClick={onClose}
              />
            </div>
            <div className="modal-body d-flex flex-column gap-3">
              {state?.error === 'recht' ? (
                <div className="alert alert-warning mb-0" role="status">
                  Dafür fehlt die Berechtigung.
                </div>
              ) : null}
              {state?.error === 'angaben' ? (
                <div className="alert alert-warning mb-0" role="status">
                  Bitte An, Betreff und Text prüfen.
                </div>
              ) : null}
              {state?.error === 'anhang' ? (
                <div className="alert alert-warning mb-0" role="status">
                  Der Anhang konnte nicht gelesen werden.
                </div>
              ) : null}
              {state?.error === 'versand' ? (
                <div className="alert alert-warning mb-0" role="status">
                  Die Mail konnte nicht gesendet werden.
                </div>
              ) : null}
              {state?.message ? (
                <div className="alert alert-success mb-0" role="status">
                  {state.message}
                </div>
              ) : null}
              <div className="compose-mail-line">
                <label className="compose-mail-line-label" htmlFor={toId}>
                  An
                </label>
                <input
                  id={toId}
                  ref={toRef}
                  className="form-control form-control-sm compose-mail-field"
                  name="to"
                  type="text"
                  autoComplete="email"
                  defaultValue={draft.to}
                  key={`to-${draft.to}`}
                />
              </div>
              <div className="compose-mail-line">
                <label className="compose-mail-line-label" htmlFor="compose-cc">
                  CC
                </label>
                <input
                  id="compose-cc"
                  className="form-control form-control-sm compose-mail-field"
                  name="cc"
                  type="text"
                  autoComplete="off"
                  defaultValue={draft.cc}
                />
              </div>
              <div className="compose-mail-line">
                <label className="compose-mail-line-label" htmlFor="compose-bcc">
                  BCC
                </label>
                <input
                  id="compose-bcc"
                  className="form-control form-control-sm compose-mail-field"
                  name="bcc"
                  type="text"
                  autoComplete="off"
                  defaultValue={draft.bcc}
                />
              </div>
              <div className="compose-mail-line">
                <label className="compose-mail-line-label" htmlFor={subjectId}>
                  Betreff
                </label>
                <input
                  id={subjectId}
                  ref={subjectRef}
                  className={`form-control form-control-sm compose-mail-field${textGap?.subject ? ' is-invalid' : ''}`}
                  name="subject"
                  type="text"
                  maxLength={200}
                  defaultValue={draft.subject}
                  aria-invalid={textGap?.subject ? true : undefined}
                  key={`subject-${draft.subject}-${draft.to}`}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="compose-body">
                  Text
                </label>
                <textarea
                  id="compose-body"
                  className={`form-control form-control-sm compose-mail-field${textGap?.body ? ' is-invalid' : ''}`}
                  name="body"
                  rows={10}
                  maxLength={8000}
                  defaultValue={draft.body}
                  aria-invalid={textGap?.body ? true : undefined}
                />
              </div>
              {showTextError ? (
                <div className="alert alert-danger mb-0 text-break" role="alert">
                  {composeTextMessage}
                </div>
              ) : null}
              <div>
                <label className="form-label" htmlFor="compose-attachments">
                  Anhang
                </label>
                <input
                  id="compose-attachments"
                  className="form-control"
                  name="attachments"
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/gif,.pdf,application/pdf"
                />
                <div className="form-text">{attachHint}</div>
              </div>
              <button
                className="btn btn-primary w-100"
                type="submit"
                disabled={pending}
                onClick={(event) => rejectEmptyText(event, event.currentTarget.form)}
              >
                {pending ? 'Wird gesendet …' : 'Senden'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>,
    document.body
  );
}

export default function ComposeMailProvider({ enabled = false, children }) {
  const router = useRouter();
  const pathname = usePathname();
  const confirmTitleId = useId();
  const [confirmAddress, setConfirmAddress] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);
  const [focusSubject, setFocusSubject] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [draftKey, setDraftKey] = useState(0);

  const openCompose = useCallback((next = emptyDraft, focus = false) => {
    setDraft({ ...emptyDraft, ...next });
    setDraftKey((value) => value + 1);
    setFocusSubject(focus);
    setComposeOpen(true);
  }, []);

  const beginFromRequest = useCallback(() => {
    const request = takeComposeRequest();
    if (!request) return;
    openCompose(request.to ? { to: request.to } : emptyDraft, Boolean(request.to));
  }, [openCompose]);

  useEffect(() => {
    if (!enabled) return undefined;
    if (pathname === '/emails') beginFromRequest();
    return undefined;
  }, [enabled, pathname, beginFromRequest]);

  const goCompose = useCallback(
    (to, focus = false) => {
      if (!enabled) return;
      if (pathname === '/emails') {
        openCompose({ to }, focus);
        return;
      }
      storeComposeRequest(to);
      router.push('/emails');
    },
    [enabled, openCompose, pathname, router]
  );

  const ask = useCallback(
    (address) => {
      const text = String(address ?? '').trim();
      if (!enabled || !text) return;
      setConfirmAddress(text);
    },
    [enabled]
  );

  const context = enabled
    ? {
        enabled: true,
        openNew: () => {
          if (pathname !== '/emails') {
            storeComposeRequest('');
            router.push('/emails');
            return;
          }
          openCompose(emptyDraft, false);
        },
        ask,
      }
    : { enabled: false, openNew: () => {}, ask: () => {} };

  return (
    <ComposeMailContext.Provider value={context}>
      {children}
      {confirmAddress ? (
        <ComposeConfirm
          address={confirmAddress}
          titleId={confirmTitleId}
          onNo={() => setConfirmAddress('')}
          onYes={() => {
            const address = confirmAddress;
            setConfirmAddress('');
            goCompose(address, true);
          }}
        />
      ) : null}
      <ComposeDialog
        key={draftKey}
        open={composeOpen}
        draft={draft}
        focusSubject={focusSubject}
        onClose={() => setComposeOpen(false)}
        onSent={() => {
          if (typeof window !== 'undefined') window.dispatchEvent(new Event('sv-mailbox-refresh'));
        }}
      />
    </ComposeMailContext.Provider>
  );
}
