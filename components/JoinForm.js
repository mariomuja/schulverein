"use client"

import { useEffect, useId, useRef, useState } from "react"
import { useFormStatus } from "react-dom"
import { usePathname, useRouter } from "next/navigation"
import { lookupBank, submitJoin } from "../app/actions"
import { germanIbanParts, sepaIbanParts, validSepaIban } from "../lib/iban.mjs"
import { parseEuroToCents } from "../lib/money"
import { validBic, validEmail } from "../lib/patterns.mjs"
import { readAccountHolder } from "../lib/names"
import { isDisposableEmail } from "../lib/disposable-mail.mjs"
import FieldHelp from "./FieldHelp"
import TurnstileCheck from "./TurnstileCheck"

function SubmitButton({ ready, busy, idle, waitingLabel }) {
  const { pending } = useFormStatus()
  const waiting = busy || pending
  return (
    <button className="btn btn-primary" type="submit" disabled={!ready || waiting} aria-busy={waiting}>
      {waiting ? waitingLabel : idle}
    </button>
  )
}

export default function JoinForm({ ticket, siteKey = "", copy, lang = "de" }) {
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
  }
  const pathname = usePathname()
  const router = useRouter()
  const titleId = useId()
  const lookupSeq = useRef(0)
  const [ready, setReady] = useState(false)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [message, setMessage] = useState("")
  const [emailInvalid, setEmailInvalid] = useState(false)
  const [ibanInvalid, setIbanInvalid] = useState(false)
  const [bankMissing, setBankMissing] = useState(false)
  const [looking, setLooking] = useState(false)
  const [accountHolder, setAccountHolder] = useState("")
  const [email, setEmail] = useState("")
  const [amount, setAmount] = useState("")
  const [iban, setIban] = useState("")
  const [bic, setBic] = useState("")
  const [bicInvalid, setBicInvalid] = useState(false)
  const [bank, setBank] = useState(null)
  const [choice, setChoice] = useState("25")
  const [seal, setSeal] = useState(ticket)
  const [turnstileToken, setTurnstileToken] = useState("")
  const [humanKey, setHumanKey] = useState(0)

  useEffect(() => {
    setReady(true)
  }, [])

  useEffect(() => {
    setSeal(ticket)
  }, [ticket])

  const customCents = parseEuroToCents(amount)
  const belowMinimum = choice === "custom" && amount.trim() !== "" && (customCents == null || customCents < 2500)
  const contributionOk = choice === "25" || (choice === "custom" && customCents != null && customCents >= 2500 && customCents <= 100000)
  const holder = readAccountHolder(accountHolder)
  const nameInvalid = accountHolder.trim() !== "" && !holder
  const disposable = isDisposableEmail(email)
  const humanReady = !siteKey || turnstileToken !== ""
  const ibanInfo = sepaIbanParts(iban)
  const needsBic = Boolean(ibanInfo && !ibanInfo.eea)
  const complete = Boolean(holder)
    && validEmail(email)
    && contributionOk
    && Boolean(ibanInfo)
    && (ibanInfo?.country === "DE" ? Boolean(bank?.name) : true)
    && (!needsBic || validBic(bic))
    && !looking
    && !disposable
    && humanReady

  async function resolveBank(value) {
    const seq = ++lookupSeq.current
    const parts = germanIbanParts(value)
    if (!parts || parts.country !== "DE") {
      setBank(null)
      setBankMissing(false)
      setLooking(false)
      return
    }
    setLooking(true)
    setBank(null)
    setBankMissing(false)
    try {
      const found = await lookupBank(parts.bankCode)
      if (seq !== lookupSeq.current) return
      setBank(found)
      setBankMissing(!found)
    } catch {
      if (seq !== lookupSeq.current) return
      setBank(null)
      setBankMissing(true)
    } finally {
      if (seq === lookupSeq.current) setLooking(false)
    }
  }

  function checkFields(formData) {
    const emailBad = !validEmail(formData.get("email"))
    const info = sepaIbanParts(formData.get("iban"))
    const ibanBad = !info
    const bankBad = info?.country === "DE" && !bank?.name
    const bicBad = Boolean(info && !info.eea && !validBic(formData.get("bic")))
    setEmailInvalid(emailBad)
    setIbanInvalid(ibanBad)
    setBankMissing(bankBad)
    setBicInvalid(bicBad)
    if (!emailBad && !ibanBad && !bankBad && !bicBad) return ""
    if (emailBad) return messages.email
    if (ibanBad) return messages.iban
    if (bicBad) return messages.bic
    return messages.bank
  }

  function guard(event) {
    if (sending || sent) {
      event.preventDefault()
      return
    }
    if (nameInvalid || disposable || looking || !humanReady) {
      event.preventDefault()
      if (nameInvalid) setMessage(messages.nameform)
      else if (disposable) setMessage(messages.wegwerf)
      else if (!humanReady) setMessage(messages.mensch)
      else setMessage(messages.pruefung)
      return
    }
    const problem = checkFields(new FormData(event.currentTarget))
    if (problem) {
      event.preventDefault()
      setMessage(problem)
      return
    }
    setSending(true)
    setMessage("")
  }

  function stopSending(text) {
    setSending(false)
    if (text) setMessage(text)
  }

  async function send(formData) {
    setMessage("")
    if (!readAccountHolder(String(formData.get("accountHolder") ?? ""))) {
      stopSending(messages.nameform)
      return
    }
    if (isDisposableEmail(String(formData.get("email") ?? ""))) {
      stopSending(messages.wegwerf)
      return
    }
    if (siteKey && !String(formData.get("turnstileToken") ?? "").trim()) {
      stopSending(messages.mensch)
      return
    }
    const problem = checkFields(formData)
    if (problem) {
      stopSending(problem)
      return
    }
    let result
    try {
      result = await submitJoin(formData)
    } catch {
      stopSending(messages.angaben)
      return
    }
    if (result?.ok) {
      setSent(true)
      setSending(false)
      const next = new URLSearchParams()
      next.set("hinweis", "gesendet")
      if (lang !== "de") next.set("sprache", lang)
      router.replace(`${pathname}?${next}`)
      return
    }
    setSending(false)
    if (result?.reload) router.refresh()
    if (result?.error === "email") setEmailInvalid(true)
    if (result?.error === "iban") setIbanInvalid(true)
    if (result?.error === "bic") setBicInvalid(true)
    if (result?.error === "bank") setBankMissing(true)
    if (result?.error === "mensch") {
      setTurnstileToken("")
      setHumanKey((value) => value + 1)
    }
    setMessage(messages[result?.error] ?? messages.angaben)
  }

  if (sent) {
    return (
      <div className="alert alert-success" role="status">
        {copy.sent}
      </div>
    )
  }

  return (
    <form action={send} className="card shadow-sm position-relative h-100 d-flex flex-column" autoComplete="on" onSubmit={guard}>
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
              className={`form-control${nameInvalid ? " is-invalid" : ""}`}
              name="accountHolder"
              required
              maxLength={170}
              autoComplete="name"
              value={accountHolder}
              aria-invalid={nameInvalid || undefined}
              aria-describedby={nameInvalid ? `${titleId}-name-form` : undefined}
              onChange={(event) => setAccountHolder(event.target.value)}
            />
            <div className="form-text">{copy.accountHolderHint}</div>
            {nameInvalid ? (
              <div className="alert alert-warning mt-2 mb-0" id={`${titleId}-name-form`} role="alert">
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
              className={`form-control${emailInvalid || disposable ? " is-invalid" : ""}`}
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
                setEmail(event.target.value)
                setEmailInvalid(false)
              }}
              onBlur={(event) => {
                setEmailInvalid(event.target.value.trim() !== "" && !validEmail(event.target.value))
              }}
            />
            <div className="form-text" id={`${titleId}-email-hint`}>
              {copy.emailHint}
            </div>
            {emailInvalid ? <div className="invalid-feedback d-block">{messages.email}</div> : null}
            {disposable ? (
              <div className="alert alert-warning mt-2 mb-0" id={`${titleId}-email-temp`} role="alert">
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
                  checked={choice === "25"}
                  onChange={() => setChoice("25")}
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
                    checked={choice === "custom"}
                    onChange={() => setChoice("custom")}
                    required
                  />
                  <label className="form-check-label" htmlFor={`${titleId}-choice-custom`}>
                    {copy.otherAmount}
                  </label>
                </div>
                {choice === "custom" ? (
                  <input
                    id={`${titleId}-amount`}
                    className={`form-control${belowMinimum ? " is-invalid" : ""}`}
                    style={{ width: "8rem" }}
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
                  <input type="hidden" name="contribution" value={choice === "25" ? "25" : ""} />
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
              <FieldHelp
                label={copy.ibanHelpLabel}
                text={copy.ibanHelp}
              />
            </div>
            <input
              id={`${titleId}-iban`}
              className={`form-control${ibanInvalid ? " is-invalid" : ""}`}
              name="iban"
              required
              maxLength={42}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={ibanInvalid || undefined}
              aria-describedby={`${titleId}-iban-hint`}
              value={iban}
              onChange={(event) => {
                const next = event.target.value
                setIban(next)
                setIbanInvalid(false)
                resolveBank(next)
              }}
              onBlur={(event) => {
                setIbanInvalid(event.target.value.trim() !== "" && !validSepaIban(event.target.value))
              }}
            />
            <div className="form-text" id={`${titleId}-iban-hint`}>
              {copy.ibanHint}
            </div>
            {ibanInvalid ? <div className="invalid-feedback d-block">{messages.iban}</div> : null}
          </div>
          {needsBic ? (
            <div className="col-12">
              <label className="form-label" htmlFor={`${titleId}-bic`}>
                {copy.bicLabel}
              </label>
              <input
                id={`${titleId}-bic`}
                className={`form-control${bicInvalid ? " is-invalid" : ""}`}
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
                  setBic(event.target.value)
                  setBicInvalid(false)
                }}
                onBlur={(event) => {
                  setBicInvalid(event.target.value.trim() !== "" && !validBic(event.target.value))
                }}
              />
              <div className="form-text" id={`${titleId}-bic-hint`}>
                {copy.bicHint}
              </div>
              {bicInvalid ? <div className="invalid-feedback d-block">{messages.bic}</div> : null}
            </div>
          ) : null}
          {ibanInfo?.country === "DE" ? (
            <>
              <div className="col-12">
                <div className="d-flex align-items-center gap-2 mb-1 join-field-label">
                  <label className="form-label mb-0" htmlFor={`${titleId}-bank`}>
                    {copy.bank}
                  </label>
                  <FieldHelp
                    label={copy.bankHelpLabel}
                    text={copy.bankHelp}
                  />
                </div>
                <input
                  id={`${titleId}-bank`}
                  className="form-control join-readonly"
                  name="bankName"
                  value={bank?.name ?? ""}
                  readOnly
                  required
                />
              </div>
              {looking || bankMissing ? (
                <div className="col-12">
                  {looking ? <div className="form-text">{copy.bankLooking}</div> : null}
                  {bankMissing ? <div className="invalid-feedback d-block">{messages.bank}</div> : null}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
        <div className="mt-3">
          <TurnstileCheck siteKey={siteKey} resetKey={humanKey} onToken={setTurnstileToken} />
          <input type="hidden" name="turnstileToken" value={turnstileToken} />
        </div>
      </div>
      <div className="card-footer bg-white join-form-actions d-flex align-items-start justify-content-end">
        <SubmitButton ready={ready && complete} busy={sending} idle={copy.submit} waitingLabel={copy.submitting} />
      </div>
    </form>
  )
}
