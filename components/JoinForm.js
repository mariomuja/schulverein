'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { useRouter } from 'next/navigation';
import { reportJoinFailure, submitJoin } from '../app/actions';
import { joinMailText } from '../lib/join-i18n.mjs';
import { ibanEntryState, sepaIbanParts } from '../lib/iban.mjs';
import { validBic, validEmail } from '../lib/patterns.mjs';
import { readAccountHolder } from '../lib/names';
import { isDisposableEmail } from '../lib/disposable-mail.mjs';
import {
  joinAccountState,
  joinContributionState,
  joinFormReady,
  joinIbanState,
  joinMailState,
} from '../lib/join-form.mjs';
import AltchaCheck from './AltchaCheck';
import FieldHelp from './FieldHelp';
import useJoinBankLookup from './useJoinBankLookup';

export function JoinResendButton({ label, busy }) {
  const { pending } = useFormStatus();
  return (
    <button
      className="btn btn-outline-primary btn-sm"
      type="submit"
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? busy : label}
    </button>
  );
}

function SubmitButton({ ready, busy, idle, waitingLabel }) {
  const { pending } = useFormStatus();
  const waiting = busy || pending;
  return (
    <button
      className="btn btn-primary"
      type="submit"
      disabled={!ready || waiting}
      aria-busy={waiting}
    >
      {waiting ? waitingLabel : idle}
    </button>
  );
}

export default function JoinForm({ ticket, challenge = null, copy, lang = 'de' }) {
  const messages = {
    angaben: copy.angaben,
    nameform: copy.nameform,
    email: copy.emailInvalid,
    iban: copy.ibanInvalid,
    bank: copy.bankMissing,
    bic: copy.bicInvalid,
    mail: copy.mailFail,
    rate: copy.rate,
    wegwerf: copy.disposable,
    mindest: copy.minimum,
    mensch: copy.human,
    abgelehnt: copy.rejected,
    pruefung: copy.checking,
  };
  const router = useRouter();
  const titleId = useId();
  const { bank, looking, bankMissing, setBankMissing, resolveBank } = useJoinBankLookup();
  const [ready, setReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState('');
  const [emailInvalid, setEmailInvalid] = useState(false);
  const [ibanInvalid, setIbanInvalid] = useState(false);
  const [accountHolder, setAccountHolder] = useState('');
  const [email, setEmail] = useState('');
  const [amount, setAmount] = useState('');
  const [iban, setIban] = useState('');
  const [bic, setBic] = useState('');
  const [bicInvalid, setBicInvalid] = useState(false);
  const [choice, setChoice] = useState('25');
  const [seal, setSeal] = useState(ticket);
  const [altchaPayload, setAltchaPayload] = useState('');
  const [humanKey, setHumanKey] = useState(0);
  const attempt = useRef({ claimed: false, reported: false });

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(() => {
    setSeal(ticket);
  }, [ticket]);

  const { belowMinimum, contributionOk } = joinContributionState(choice, amount);
  const { holder, nameInvalid } = joinAccountState(accountHolder, bank?.name);
  const { disposable, emailOk } = joinMailState(email);
  const humanReady = !challenge || altchaPayload !== '';
  const { ibanInfo, needsBic, bankOk } = joinIbanState(iban, bic, bank, looking);
  const complete = joinFormReady({
    holder,
    emailOk,
    contributionOk,
    ibanInfo,
    bankOk,
    looking,
    disposable,
    nameInvalid,
    humanReady,
  });

  function openAttempt() {
    if (attempt.current.claimed) return;
    attempt.current = { claimed: true, reported: false };
    queueMicrotask(() => {
      attempt.current = { claimed: false, reported: false };
    });
  }

  function decorate(formData) {
    const feedbackForm = document.querySelector("form[id^='join-feedback-']");
    if (feedbackForm) {
      const extra = new FormData(feedbackForm);
      const feedback = String(extra.get('feedback') ?? '').trim();
      const reply = String(extra.get('email') ?? '').trim();
      if (feedback) formData.set('feedback', feedback);
      if (reply) formData.set('feedbackEmail', reply);
    }
    if (bank?.name) formData.set('bankName', bank.name);
    return formData;
  }

  function reportOnce(formData, code) {
    openAttempt();
    if (attempt.current.reported) return;
    attempt.current.reported = true;
    decorate(formData);
    formData.set('failureCode', code);
    void Promise.resolve(reportJoinFailure(formData)).catch(() => {});
  }

  function fieldCode(formData) {
    const emailBad = !validEmail(formData.get('email'));
    const info = sepaIbanParts(formData.get('iban'));
    const ibanBad = !info;
    const bankBad = info?.country === 'DE' && !bank?.name;
    const bicBad = Boolean(info && !info.eea && !validBic(formData.get('bic')));
    setEmailInvalid(emailBad);
    setIbanInvalid(ibanBad);
    setBankMissing(bankBad);
    setBicInvalid(bicBad);
    if (emailBad) return 'email';
    if (ibanBad) return 'iban';
    if (bicBad) return 'bic';
    if (bankBad) return 'bank';
    return '';
  }

  function shownCode(formData) {
    if (nameInvalid) return 'nameform';
    if (disposable) return 'wegwerf';
    if (!humanReady) return 'mensch';
    if (looking) return 'pruefung';
    return fieldCode(formData);
  }

  function guard(event) {
    if (sending || sent) {
      event.preventDefault();
      return;
    }
    openAttempt();
    const data = new FormData(event.currentTarget);
    const code = shownCode(data);
    if (code) {
      event.preventDefault();
      setMessage(messages[code] ?? '');
      reportOnce(data, code);
      return;
    }
    setSending(true);
    setMessage('');
  }

  function stopSending(text) {
    setSending(false);
    if (text) setMessage(text);
  }

  async function send(formData) {
    setMessage('');
    decorate(formData);
    const blocked = !readAccountHolder(String(formData.get('accountHolder') ?? ''))
      ? 'nameform'
      : isDisposableEmail(String(formData.get('email') ?? ''))
        ? 'wegwerf'
        : challenge && !String(formData.get('altcha') ?? '').trim()
          ? 'mensch'
          : fieldCode(formData);
    if (blocked) {
      stopSending(messages[blocked] ?? '');
      reportOnce(formData, blocked);
      return;
    }
    openAttempt();
    attempt.current.reported = true;
    let result;
    try {
      result = await submitJoin(formData);
    } catch {
      stopSending(messages.angaben);
      return;
    }
    if (result?.ok) {
      setSent(true);
      setSending(false);
      const next = new URLSearchParams();
      next.set('hinweis', 'gesendet');
      const sentTo = String(formData.get('email') ?? '').trim();
      if (validEmail(sentTo)) next.set('email', sentTo);
      if (lang !== 'de') next.set('sprache', lang);
      router.replace(`/beitritt?${next}`);
      return;
    }
    setSending(false);
    if (result?.reload) router.refresh();
    if (result?.error === 'email') setEmailInvalid(true);
    if (result?.error === 'iban') setIbanInvalid(true);
    if (result?.error === 'bic') setBicInvalid(true);
    if (result?.error === 'bank') setBankMissing(true);
    if (result?.error === 'mensch') {
      setAltchaPayload('');
      setHumanKey((value) => value + 1);
    }
    setMessage(messages[result?.error] ?? messages.angaben);
  }

  if (sent) {
    return (
      <div className="alert alert-success" role="status">
        {joinMailText(copy.sent, copy.sentAddress, email)}
      </div>
    );
  }

  return (
    <form
      action={send}
      className="card shadow-sm position-relative h-100 d-flex flex-column"
      autoComplete="on"
      onSubmit={guard}
    >
      <div className="card-body flex-grow-1">
        <noscript>
          <div className="alert alert-warning" role="alert">
            {copy.javascript}
          </div>
        </noscript>
        <div className="join-honeypot" aria-hidden="true">
          <label htmlFor={`${titleId}-fax`}>Fax</label>
          <input id={`${titleId}-fax`} name="fax" type="text" tabIndex={-1} autoComplete="off" />
        </div>
        <input type="hidden" name="issued" value={seal.issued} />
        <input type="hidden" name="nonce" value={seal.nonce} />
        <input type="hidden" name="seal" value={seal.seal} />
        {ready ? <input type="hidden" name="client" value="1" /> : null}
        {message ? (
          <div className="alert alert-warning" role="alert">
            {message}
          </div>
        ) : null}
        <div className="row g-3">
          <div className="col-12">
            <label className="form-label" htmlFor={`${titleId}-name`}>
              {copy.accountHolder}
            </label>
            <input
              id={`${titleId}-name`}
              className={`form-control${nameInvalid ? ' is-invalid' : ''}`}
              name="accountHolder"
              required
              minLength={5}
              maxLength={170}
              autoComplete="name"
              value={accountHolder}
              aria-invalid={nameInvalid || undefined}
              aria-describedby={nameInvalid ? `${titleId}-name-form` : undefined}
              onChange={(event) => setAccountHolder(event.target.value)}
            />
            <div className="form-text">{copy.accountHolderHint}</div>
            {nameInvalid ? (
              <div
                className="alert alert-warning mt-2 mb-0"
                id={`${titleId}-name-form`}
                role="alert"
              >
                {messages.nameform}
              </div>
            ) : null}
          </div>
          <div className="col-12">
            <label className="form-label" htmlFor={`${titleId}-email`}>
              {copy.email}
            </label>
            <input
              id={`${titleId}-email`}
              className={`form-control${emailInvalid || disposable ? ' is-invalid' : ''}`}
              name="email"
              type="email"
              required
              maxLength={240}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              inputMode="email"
              aria-invalid={emailInvalid || disposable}
              aria-describedby={disposable ? `${titleId}-email-temp` : `${titleId}-email-hint`}
              value={email}
              onChange={(event) => {
                const value = event.target.value;
                setEmail(value);
                setEmailInvalid(false);
                const reply = document.querySelector(
                  "form[id^='join-feedback-'] input[name='email']"
                );
                if (reply && reply.dataset.touched !== '1') reply.value = value;
              }}
              onBlur={(event) => {
                setEmailInvalid(
                  event.target.value.trim() !== '' && !validEmail(event.target.value)
                );
              }}
            />
            <div className="form-text" id={`${titleId}-email-hint`}>
              {copy.emailHint}
            </div>
            {emailInvalid ? <div className="invalid-feedback d-block">{messages.email}</div> : null}
            {disposable ? (
              <div
                className="alert alert-warning mt-2 mb-0"
                id={`${titleId}-email-temp`}
                role="alert"
              >
                {messages.wegwerf}
              </div>
            ) : null}
          </div>
          <div className="col-12">
            <span className="form-label d-block">{copy.contribution}</span>
            <div className="d-flex flex-wrap align-items-center gap-3">
              <div className="form-check mb-0">
                <input
                  className="form-check-input"
                  type="radio"
                  name="contributionChoice"
                  id={`${titleId}-choice-25`}
                  checked={choice === '25'}
                  onChange={() => setChoice('25')}
                  required
                />
                <label className="form-check-label" htmlFor={`${titleId}-choice-25`}>
                  25 €
                </label>
              </div>
              <div className="d-flex align-items-center gap-2">
                <div className="form-check mb-0">
                  <input
                    className="form-check-input"
                    type="radio"
                    name="contributionChoice"
                    id={`${titleId}-choice-custom`}
                    checked={choice === 'custom'}
                    onChange={() => setChoice('custom')}
                    required
                  />
                  <label className="form-check-label" htmlFor={`${titleId}-choice-custom`}>
                    {copy.otherAmount}
                  </label>
                </div>
                {choice === 'custom' ? (
                  <input
                    id={`${titleId}-amount`}
                    className={`form-control${belowMinimum ? ' is-invalid' : ''}`}
                    style={{ width: '8rem' }}
                    aria-invalid={belowMinimum || undefined}
                    aria-describedby={belowMinimum ? `${titleId}-minimum` : undefined}
                    name="contribution"
                    aria-label={copy.amountLabel}
                    inputMode="decimal"
                    required
                    maxLength={12}
                    autoComplete="off"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                  />
                ) : (
                  <input type="hidden" name="contribution" value="25" />
                )}
              </div>
            </div>
            {belowMinimum ? (
              <div className="invalid-feedback d-block" id={`${titleId}-minimum`} role="alert">
                {messages.mindest}
              </div>
            ) : null}
          </div>
          <div className="col-12">
            <div className="d-flex align-items-center gap-2 mb-1 join-field-label">
              <label className="form-label mb-0" htmlFor={`${titleId}-iban`}>
                IBAN
              </label>
              <FieldHelp label={copy.ibanHelpLabel} text={copy.ibanHelp} />
            </div>
            <input
              id={`${titleId}-iban`}
              className={`form-control${ibanInvalid ? ' is-invalid' : ''}`}
              name="iban"
              required
              maxLength={42}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={ibanInvalid || undefined}
              aria-describedby={[
                `${titleId}-iban-hint`,
                ibanInvalid ? `${titleId}-iban-error` : '',
                bank?.name ? `${titleId}-bank` : '',
              ]
                .filter(Boolean)
                .join(' ')}
              value={iban}
              onChange={(event) => {
                const next = event.target.value;
                setIban(next);
                setIbanInvalid(ibanEntryState(next) === 'invalid');
                resolveBank(next);
              }}
              onBlur={(event) => {
                const state = ibanEntryState(event.target.value);
                setIbanInvalid(state === 'invalid' || state === 'partial');
              }}
            />
            <div className="form-text" id={`${titleId}-iban-hint`}>
              {copy.ibanHint}
            </div>
            {ibanInvalid ? (
              <div className="invalid-feedback d-block" id={`${titleId}-iban-error`} role="alert">
                {messages.iban}
              </div>
            ) : null}
            {ibanInfo?.country === 'DE' && (looking || bank?.name || bankMissing) ? (
              <div className="mt-2" aria-live="polite">
                {looking ? <div className="form-text mb-0">{copy.bankLooking}</div> : null}
                {bank?.name ? (
                  <p className="mb-0" id={`${titleId}-bank`}>
                    <span className="d-block small text-secondary">{copy.bank}</span>
                    <span>{bank.name}</span>
                  </p>
                ) : null}
                {bankMissing ? (
                  <div className="invalid-feedback d-block">{messages.bank}</div>
                ) : null}
              </div>
            ) : null}
          </div>
          {needsBic ? (
            <div className="col-12">
              <label className="form-label" htmlFor={`${titleId}-bic`}>
                {copy.bicLabel}
              </label>
              <input
                id={`${titleId}-bic`}
                className={`form-control${bicInvalid ? ' is-invalid' : ''}`}
                name="bic"
                required
                maxLength={11}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={bicInvalid || undefined}
                aria-describedby={`${titleId}-bic-hint`}
                value={bic}
                onChange={(event) => {
                  setBic(event.target.value);
                  setBicInvalid(false);
                }}
                onBlur={(event) => {
                  setBicInvalid(event.target.value.trim() !== '' && !validBic(event.target.value));
                }}
              />
              <div className="form-text" id={`${titleId}-bic-hint`}>
                {copy.bicHint}
              </div>
              {bicInvalid ? <div className="invalid-feedback d-block">{messages.bic}</div> : null}
            </div>
          ) : null}
        </div>
        <div className="mt-3">
          <AltchaCheck
            challenge={challenge}
            resetKey={humanKey}
            lang={lang}
            failedText={copy.human}
            onPayload={setAltchaPayload}
          />
          <input type="hidden" name="altcha" value={altchaPayload} />
        </div>
      </div>
      <div className="card-footer bg-white join-form-actions d-flex align-items-start justify-content-end">
        <SubmitButton
          ready={ready && complete}
          busy={sending}
          idle={copy.submit}
          waitingLabel={copy.submitting}
        />
      </div>
    </form>
  );
}
