'use client';

import { useEffect, useId, useState } from 'react';
import { submitJoinFeedback } from '../app/actions/join';
import { validEmail } from '../lib/patterns.mjs';

const feedbackAddressError =
  'Bitte gib deine Mail-Adresse ein, damit wir dich zu deinem Feedback erreichen können.';

export default function JoinFeedback({ children, copy }) {
  const messages = {
    leer: copy.feedbackEmpty,
    lang: copy.feedbackLong,
    rate: copy.feedbackRate,
    mail: copy.feedbackMail,
    recht: copy.feedbackMail,
    adresse: feedbackAddressError,
  };
  const titleId = useId();
  const formId = `join-feedback-${titleId.replace(/:/g, '')}`;
  const mailId = `${titleId}-mail`;
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [emailInvalid, setEmailInvalid] = useState(false);

  useEffect(() => {
    const source = document.querySelector(".join-form-col input[name='email']");
    const field = document.getElementById(mailId);
    if (!source || !field || field.dataset.touched === '1') return;
    field.value = source.value;
  }, [mailId]);

  function rejectAddress() {
    setEmailInvalid(true);
    setMessage('');
    setSent(false);
    setPending(false);
  }

  function guard(event) {
    const address = new FormData(event.currentTarget).get('email');
    if (validEmail(address)) {
      setEmailInvalid(false);
      setMessage('');
      setPending(true);
      return;
    }
    event.preventDefault();
    rejectAddress();
  }

  async function send(formData) {
    if (!validEmail(formData.get('email'))) {
      rejectAddress();
      return;
    }
    setPending(true);
    setMessage('');
    setEmailInvalid(false);
    try {
      const result = await submitJoinFeedback(formData);
      if (result?.ok) {
        setSent(true);
        return;
      }
      setSent(false);
      if (result?.error === 'adresse') {
        setEmailInvalid(true);
        setMessage('');
        return;
      }
      setMessage(messages[result?.error] ?? messages.mail);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="join-side">
      <div className="join-side-main">
        {children}
        <details className="join-disclosure join-feedback border rounded bg-white p-3 mt-3 mb-0 w-100">
          <summary className="h6 mb-0" id={titleId}>
            Feedback
          </summary>
          <form className="mt-3" id={formId} action={send} noValidate onSubmit={guard}>
            <p className="mb-3">{copy.feedbackTitle}</p>
            <label className="visually-hidden" htmlFor={`${titleId}-text`}>
              {copy.feedbackLabel}
            </label>
            <textarea
              id={`${titleId}-text`}
              className="form-control"
              name="feedback"
              rows={4}
              maxLength={2000}
              required
            />
            <div className="mt-2 w-100">
              <label className="form-label" htmlFor={mailId}>
                eMail-Adresse
              </label>
              <input
                id={mailId}
                className={`form-control form-control-sm w-100${emailInvalid ? ' is-invalid' : ''}`}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={240}
                required
                aria-invalid={emailInvalid || undefined}
                aria-describedby={emailInvalid ? `${mailId}-error` : undefined}
                onChange={(event) => {
                  event.currentTarget.dataset.touched = '1';
                  setEmailInvalid(false);
                }}
              />
              {emailInvalid ? (
                <div className="invalid-feedback d-block" id={`${mailId}-error`} role="alert">
                  {messages.adresse}
                </div>
              ) : null}
            </div>
            {message ? (
              <div className="alert alert-warning mt-2 mb-0" role="alert">
                {message}
              </div>
            ) : null}
            <div className="d-flex flex-wrap align-items-start gap-2 mt-2">
              <button
                className="btn btn-primary"
                type="submit"
                disabled={pending}
                aria-busy={pending}
              >
                {pending ? copy.feedbackSending : copy.feedbackSend}
              </button>
              {sent ? (
                <div
                  className="alert alert-warning d-flex align-items-center mb-0 py-2"
                  role="status"
                >
                  {copy.feedbackThanks}
                </div>
              ) : null}
            </div>
          </form>
        </details>
      </div>
    </div>
  );
}
