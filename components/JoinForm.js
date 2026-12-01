"use client"

import { useEffect, useId, useRef, useState } from "react"
import { useFormStatus } from "react-dom"
import { usePathname, useRouter } from "next/navigation"
import { lookupBank, submitJoin } from "../app/actions"
import { cleanIban, germanIbanParts, validGermanIban } from "../lib/iban.mjs"
import { parseEuroToCents } from "../lib/money"
import { validEmail } from "../lib/patterns.mjs"
import { splitListedName } from "../lib/names"
import { isDisposableEmail } from "../lib/disposable-mail.mjs"
import FieldHelp from "./FieldHelp"
import TurnstileCheck from "./TurnstileCheck"

const messages = {
  angaben: "Bitte Name, Vorname, E-Mail-Adresse, Beitrag und IBAN prüfen.",
  nameform: "Der Vorname konnte nicht gelesen werden. Bitte als Name, Vorname eintragen, zum Beispiel Müller, Anna.",
  email: "Bitte eine gültige E-Mail-Adresse eingeben.",
  iban: "Die IBAN ist keine gültige deutsche IBAN. Sie beginnt mit DE und hat danach 20 Ziffern.",
  bank: "Zu dieser IBAN ist keine Bank im Verzeichnis hinterlegt.",
  warte: "Bitte lies den Hinweis zur IBAN und sende das Formular danach erneut.",
  alt: "Das Formular war zu lange offen. Bitte lade die Seite neu.",
  mail: "Die Bestätigungsmail konnte nicht gesendet werden. Bitte versuche es später erneut.",
  rate: "Es wurden zu viele Anfragen gesendet. Bitte versuche es später erneut.",
  wegwerf: "Bitte eine dauerhafte E-Mail-Adresse verwenden. Kurzlebige Wegwerfadressen können nicht bestätigt werden.",
  mindest: "Bitte gib einen Betrag größer oder gleich 25 EUR ein. Der Betrag wird jährlich abgebucht.",
  mensch: "Die Prüfung, ob ein Mensch das Formular sendet, ist fehlgeschlagen. Bitte lade die Seite neu und versuche es erneut.",
  abgelehnt: "Die eingegebenen Daten konnten nicht gespeichert werden. Bitte sende uns unten etwas Feedback und deine E-Mail-Adresse oder Telefonnummer.",
  pruefung: "Die Angaben werden noch geprüft. Bitte einen Moment warten und dann erneut senden.",
}

const sentText =
  "Wir haben eine E-Mail an die angegebene Adresse geschickt. Öffne den Link darin. Dort bestätigst du die Adresse und das Lastschriftmandat und siehst deine Rechte. Der Link gilt 48 Stunden. Schau auch im Spam-Ordner nach."

function SubmitButton({ ready, busy }) {
  const { pending } = useFormStatus()
  const waiting = busy || pending
  return (
    <button className="btn btn-primary" type="submit" disabled={!ready || waiting} aria-busy={waiting}>
      {waiting ? "Wird gesendet…" : "Angaben senden"}
    </button>
  )
}

export default function JoinForm({ ticket, siteKey = "" }) {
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
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [amount, setAmount] = useState("")
  const [iban, setIban] = useState("")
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
  const listed = splitListedName(fullName)
  const nameInvalid = fullName.trim() !== "" && !listed
  const disposable = isDisposableEmail(email)
  const humanReady = !siteKey || turnstileToken !== ""
  const complete = Boolean(listed)
    && validEmail(email)
    && contributionOk
    && validGermanIban(iban)
    && Boolean(bank?.bic)
    && Boolean(bank?.name)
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
    const ibanBad = !validGermanIban(formData.get("iban"))
    const bankBad = !ibanBad && (!bank?.bic || !bank?.name)
    setEmailInvalid(emailBad)
    setIbanInvalid(ibanBad)
    setBankMissing(bankBad)
    if (!emailBad && !ibanBad && !bankBad) return ""
    if (emailBad) return messages.email
    if (ibanBad) return messages.iban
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
    if (!splitListedName(String(formData.get("fullName") ?? ""))) {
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
      router.replace(`${pathname}?hinweis=gesendet`)
      return
    }
    setSending(false)
    if (result?.reload) router.refresh()
    if (result?.error === "email") setEmailInvalid(true)
    if (result?.error === "iban") setIbanInvalid(true)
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
        {sentText}
      </div>
    )
  }

  return (
    <form action={send} className="card shadow-sm position-relative h-100 d-flex flex-column" autoComplete="on" onSubmit={guard}>
      <div className="card-body flex-grow-1">
        <noscript>
          <div className="alert alert-warning" role="alert">
            Bitte JavaScript aktivieren, damit das Formular gesendet werden kann.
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
              Name, Vorname
            </label>
            <input
              id={`${titleId}-name`}
              className={`form-control${nameInvalid ? " is-invalid" : ""}`}
              name="fullName"
              required
              maxLength={162}
              autoComplete="name"
              value={fullName}
              aria-invalid={nameInvalid || undefined}
              aria-describedby={nameInvalid ? `${titleId}-name-form` : undefined}
              onChange={(event) => setFullName(event.target.value)}
            />
            {nameInvalid ? (
              <div className="alert alert-warning mt-2 mb-0" id={`${titleId}-name-form`} role="alert">
                {messages.nameform}
              </div>
            ) : null}
          </div>
          <div className="col-12">
            <label className="form-label" htmlFor={`${titleId}-email`}>
              E-Mail-Adresse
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
              An diese Adresse schicken wir den Link zur Bestätigung.
            </div>
            {emailInvalid ? <div className="invalid-feedback d-block">{messages.email}</div> : null}
            {disposable ? (
              <div className="alert alert-warning mt-2 mb-0" id={`${titleId}-email-temp`} role="alert">
                {messages.wegwerf}
              </div>
            ) : null}
          </div>
          <div className="col-12">
            <span className="form-label d-block">Beitrag pro Schuljahr</span>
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
                    Anderer Betrag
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
                    aria-label="Betrag in Euro"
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
                label="Erklärung der IBAN"
                text="Die IBAN ist die internationale Kontonummer. In Deutschland beginnt sie mit DE. Sie steht auf der Bankkarte, auf dem Kontoauszug und im Online-Banking."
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
                setIbanInvalid(event.target.value.trim() !== "" && !validGermanIban(event.target.value))
              }}
            />
            <div className="form-text" id={`${titleId}-iban-hint`}>
              Das Konto muss auf den eingetragenen Namen laufen. Bitte Zeichen für Zeichen mit der Bankkarte vergleichen. Eine deutsche IBAN beginnt mit DE und hat danach 20 Ziffern.
            </div>
            {ibanInvalid ? <div className="invalid-feedback d-block">{messages.iban}</div> : null}
          </div>
          <div className="col-12 col-md-6">
            <div className="d-flex align-items-center gap-2 mb-1 join-field-label">
              <label className="form-label mb-0" htmlFor={`${titleId}-bank`}>
                Bank
              </label>
              <FieldHelp
                label="Erklärung der Bank"
                text="Der Name der Bank wird aus der IBAN ermittelt."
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
          <div className="col-12 col-md-6">
            <div className="d-flex align-items-center gap-2 mb-1 join-field-label">
              <label className="form-label mb-0" htmlFor={`${titleId}-bic`}>
                BIC
              </label>
              <FieldHelp
                label="Erklärung der BIC"
                text="Die BIC ist die Kennung der Bank. Sie wird aus der IBAN ermittelt und steht auch auf der Bankkarte neben der IBAN."
              />
            </div>
            <input
              id={`${titleId}-bic`}
              className="form-control join-readonly"
              name="bic"
              value={bank?.bic ?? ""}
              readOnly
              required
            />
          </div>
          <div className="col-12">
            {looking ? <div className="form-text">Bank wird ermittelt…</div> : null}
            {bankMissing ? <div className="invalid-feedback d-block">{messages.bank}</div> : null}
            {!looking && !bankMissing ? (
              <div className="form-text">Bank und BIC werden aus der IBAN ermittelt.</div>
            ) : null}
          </div>
        </div>
        <div className="mt-3">
          <TurnstileCheck siteKey={siteKey} resetKey={humanKey} onToken={setTurnstileToken} />
          <input type="hidden" name="turnstileToken" value={turnstileToken} />
        </div>
      </div>
      <div className="card-footer bg-white join-form-actions d-flex align-items-start justify-content-end">
        <SubmitButton ready={ready && complete} busy={sending} />
      </div>
    </form>
  )
}
