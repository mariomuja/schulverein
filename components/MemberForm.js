"use client"

import { useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import { lookupBank, saveMember, updateMember, resendMemberConfirmation } from "../app/actions"
import { germanIbanParts, ibanEntryState, sepaIbanParts } from "../lib/iban.mjs"
import { formatEuro, parseEuroToCents } from "../lib/money"
import { validBic, validEmail } from "../lib/patterns.mjs"
import { isDisposableEmail } from "../lib/disposable-mail.mjs"
import { readAccountHolder } from "../lib/names"

const minimumMessage = "Bitte gib einen Betrag größer oder gleich 25 EUR ein. Der Betrag wird jährlich abgebucht."

function todayInBerlin() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
}

const empty = {
  memberNumber: "",
  accountHolder: "",
  email: "",
  contribution: "25",
  joinedOn: "",
  bankName: "",
  iban: "",
  bic: "",
}

function Field({ id, label, name, value, onChange, type = "text", required = false, hint = "", columns = "col-12 col-md-6" }) {
  return (
    <div className={columns}>
      <label className="form-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="form-control"
        name={name}
        type={type}
        value={value}
        required={required}
        style={type === "date" ? { minWidth: 0 } : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? <div className="form-text">{hint}</div> : null}
    </div>
  )
}

function fromMember(member, nextNumber = "") {
  if (!member) {
    return {
      ...empty,
      memberNumber: String(nextNumber ?? "").trim(),
      joinedOn: todayInBerlin(),
    }
  }
  return {
    memberNumber: member.memberNumber ?? "",
    accountHolder: String(member.accountHolder ?? "").trim() || [member.givenName, member.familyName].filter(Boolean).join(" "),
    email: member.email ?? "",
    contribution: member.contributionCents === 2500 ? "25" : member.contributionCents ? formatEuro(member.contributionCents) : "25",
    joinedOn: member.joinedOn ?? "",
    bankName: "",
    iban: "",
    bic: "",
  }
}

const bankFields = new Set(["bankName", "iban", "bic"])
const joinFields = new Set(["email", "iban", "bic"])

export default function MemberForm({ member = null, letter = "", startOpen = false, usedFields = null, nextNumber = "" }) {
  const titleId = useId()
  const router = useRouter()
  const lookupSeq = useRef(0)
  const [open, setOpen] = useState(Boolean(member) || startOpen)
  const [mounted, setMounted] = useState(false)
  const [fields, setFields] = useState(() => fromMember(member, nextNumber))
  const [mailAsk, setMailAsk] = useState("")
  const [bank, setBank] = useState(null)
  const [looking, setLooking] = useState(false)
  const [bankMissing, setBankMissing] = useState(false)
  const creating = !member
  const asksForMail = creating
  const choice = fields.contribution === "25" ? "25" : "custom"
  const customCents = parseEuroToCents(fields.contribution)
  const belowMinimum = creating && choice === "custom" && fields.contribution.trim() !== "" && (customCents == null || customCents < 2500)
  const contributionOk = choice === "25" || (customCents != null && customCents > 0 && customCents <= 100000 && (member || customCents >= 2500))
  const holder = readAccountHolder(fields.accountHolder)
  const holderMissing = !holder
  const nameInvalid = fields.accountHolder.trim() !== "" && !holder
  const disposable = creating && isDisposableEmail(fields.email)
  const emailOk = !creating || (validEmail(fields.email) && !disposable)
  const ibanInfo = sepaIbanParts(fields.iban)
  const ibanBad = fields.iban.trim() !== "" && !ibanInfo
  const needsBic = Boolean(ibanInfo && !ibanInfo.eea)
  const bicBad = needsBic && !validBic(fields.bic)
  const bankOk = !creating || !ibanInfo || ibanInfo.country !== "DE" || Boolean(bank?.name)
  const accountOk = !ibanBad && !bicBad && bankOk && !looking
  const joinReady = !creating || (emailOk && Boolean(ibanInfo) && bankOk && !looking && !disposable && !nameInvalid)

  useEffect(() => {
    setMounted(true)
  }, [])

  function close() {
    setOpen(false)
    if (!member) return
    const params = new URLSearchParams(window.location.search)
    if (!params.has("bearbeiten")) return
    params.delete("bearbeiten")
    const query = params.toString()
    router.replace(query ? `/mitglieder?${query}` : "/mitglieder", { scroll: false })
  }

  useEffect(() => {
    if (!open) return undefined
    document.body.classList.add("modal-open")
    function onKeyDown(event) {
      if (event.key === "Escape") close()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.classList.remove("modal-open")
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [open])

  function showField(name) {
    if (member && bankFields.has(name)) return false
    if (creating && joinFields.has(name)) return name === "bic" ? needsBic : true
    if (creating && name === "bankName") return false
    if (member || !usedFields) return true
    return Boolean(usedFields[name])
  }

  function setField(key, value) {
    setFields((current) => ({ ...current, [key]: value }))
  }

  async function resolveBank(value) {
    if (!creating) return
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

  const dialog =
    open && mounted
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
                action={member ? updateMember : saveMember}
                className="modal-content"
                onSubmit={(event) => {
                  if (holderMissing || !contributionOk || !accountOk || !joinReady) {
                    event.preventDefault()
                    return
                  }
                  if (asksForMail && mailAsk !== "save") {
                    event.preventDefault()
                    setMailAsk("save")
                  }
                }}
              >
                <div className="modal-header">
                  <h2 className="modal-title h5" id={titleId}>
                    {member ? "Mitglied ändern" : "Neues Mitglied"}
                  </h2>
                  <button className="btn-close" type="button" aria-label="Schließen" onClick={close} />
                </div>
                <div className="modal-body">
                  <div className="row g-3">
                    {member ? <input type="hidden" name="memberId" value={member.id} /> : null}
                    <input type="hidden" name="letter" value={letter} />
                    {creating && bank?.name ? <input type="hidden" name="bankName" value={bank.name} /> : null}
                    {creating && bank?.bic && !needsBic ? <input type="hidden" name="bic" value={bank.bic} /> : null}
                    <Field
                      id={`${titleId}-number`}
                      label="Nr."
                      name="memberNumber"
                      value={fields.memberNumber}
                      columns="col-4"
                      onChange={(value) => setField("memberNumber", value)}
                    />
                    <Field
                      id={`${titleId}-joined`}
                      label="Eintritt"
                      name="joinedOn"
                      type="date"
                      value={fields.joinedOn}
                      columns="col-8"
                      onChange={(value) => setField("joinedOn", value)}
                    />
                    <div className="col-12">
                      <label className="form-label" htmlFor={`${titleId}-name`}>
                        Kontoinhaber
                      </label>
                      <input
                        id={`${titleId}-name`}
                        className={`form-control${nameInvalid ? " is-invalid" : ""}`}
                        name="accountHolder"
                        value={fields.accountHolder}
                        required
                        maxLength={170}
                        autoComplete="off"
                        aria-invalid={nameInvalid || undefined}
                        onChange={(event) => setField("accountHolder", event.target.value)}
                      />
                      <div className="form-text">Genau so schreiben, wie die Bank den Kontoinhaber führt.</div>
                    </div>
                    {showField("email") ? (
                      <div className="col-12">
                        <label className="form-label" htmlFor={`${titleId}-email`}>
                          E-Mail-Adresse
                        </label>
                        <div className="d-flex flex-column flex-sm-row gap-2">
                          <input
                            id={`${titleId}-email`}
                            className={`form-control${disposable ? " is-invalid" : ""}`}
                            name="email"
                            type="email"
                            value={fields.email}
                            required={creating}
                            maxLength={240}
                            autoComplete="email"
                            autoCapitalize="none"
                            spellCheck={false}
                            inputMode="email"
                            aria-invalid={disposable || undefined}
                            onChange={(event) => setField("email", event.target.value)}
                          />
                          {member?.draft ? (
                            <button
                              className="btn btn-outline-primary text-nowrap"
                              type="button"
                              onClick={() => setMailAsk("resend")}
                            >
                              E-Mail zur Bestätigung
                            </button>
                          ) : null}
                        </div>
                        {creating ? (
                          <div className="form-text">
                            Wie auf der Beitrittsseite: Nach dem Speichern geht die Bestätigungsmail. Über den Link werden E-Mail-Adresse und Lastschriftmandat bestätigt. Bis dahin bleibt das Mitglied ein Entwurf.
                          </div>
                        ) : null}
                        {disposable ? (
                          <div className="alert alert-warning mt-2 mb-0" role="alert">
                            Wegwerf-Adressen können nicht verwendet werden.
                          </div>
                        ) : null}
                        {member?.confirmationNote ? (
                          <div className="form-text text-warning">{member.confirmationNote}</div>
                        ) : null}
                        {mailAsk === "save" ? (
                          <div className="alert alert-warning mt-2 mb-0" role="status">
                            <p className="mb-2">
                              Bestätigungsmail an {fields.email.trim()} senden? Das Mitglied bleibt Entwurf, bis die Adresse und das Lastschriftmandat bestätigt sind.
                            </p>
                            <div className="d-flex flex-wrap gap-2">
                              <button className="btn btn-outline-secondary btn-sm" type="button" onClick={() => setMailAsk("")}>
                                Abbrechen
                              </button>
                              <button className="btn btn-primary btn-sm" type="submit">
                                Senden
                              </button>
                            </div>
                          </div>
                        ) : null}
                        {mailAsk === "resend" ? (
                          <div className="alert alert-warning mt-2 mb-0" role="status">
                            <p className="mb-2">Bestätigungsmail an {fields.email.trim()} erneut senden?</p>
                            <div className="d-flex flex-wrap gap-2">
                              <button className="btn btn-outline-secondary btn-sm" type="button" onClick={() => setMailAsk("")}>
                                Abbrechen
                              </button>
                              <button
                                className="btn btn-primary btn-sm"
                                type="button"
                                onClick={() => {
                                  const formData = new FormData()
                                  formData.set("memberId", String(member.id))
                                  formData.set("email", fields.email)
                                  formData.set("letter", letter)
                                  return resendMemberConfirmation(formData)
                                }}
                              >
                                Senden
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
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
                            onChange={() => setField("contribution", "25")}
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
                              onChange={() => setField("contribution", "")}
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
                              name="contribution"
                              aria-label="Betrag in Euro"
                              aria-invalid={belowMinimum || undefined}
                              aria-describedby={belowMinimum ? `${titleId}-minimum` : undefined}
                              inputMode="decimal"
                              required
                              maxLength={12}
                              autoComplete="off"
                              value={fields.contribution}
                              onChange={(event) => setField("contribution", event.target.value)}
                            />
                          ) : (
                            <input type="hidden" name="contribution" value="25" />
                          )}
                        </div>
                      </div>
                      {belowMinimum ? (
                        <div className="invalid-feedback d-block" id={`${titleId}-minimum`} role="alert">
                          {minimumMessage}
                        </div>
                      ) : null}
                    </div>
                    {showField("iban") ? (
                      <div className="col-12">
                        <label className="form-label" htmlFor={`${titleId}-iban`}>
                          IBAN
                        </label>
                        <input
                          id={`${titleId}-iban`}
                          className={`form-control${ibanBad || bankMissing ? " is-invalid" : ""}`}
                          name="iban"
                          value={fields.iban}
                          required={creating}
                          maxLength={42}
                          autoComplete="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          aria-invalid={ibanBad || bankMissing || undefined}
                          onChange={(event) => {
                            const next = event.target.value
                            setField("iban", next)
                            resolveBank(next)
                          }}
                          onBlur={(event) => {
                            const state = ibanEntryState(event.target.value)
                            if (state === "invalid" || state === "partial") setField("iban", event.target.value)
                          }}
                        />
                        <div className="form-text">
                          SEPA-Konten, die die VR Bank in Holstein per Lastschrift einzieht. Das Konto muss auf den eingetragenen Namen laufen.
                          {creating ? " Nach der Bestätigung wird die IBAN nicht mehr angezeigt." : " Nur bei der Erfassung. Danach wird die IBAN nicht mehr angezeigt."}
                        </div>
                        {ibanBad ? (
                          <div className="alert alert-warning mt-2 mb-0" role="alert">
                            Diese IBAN ist ungültig oder gehört nicht zu einem SEPA-Land, das die Bank in der Lastschrift verarbeitet.
                          </div>
                        ) : null}
                        {creating && ibanInfo?.country === "DE" && (looking || bank?.name || bankMissing) ? (
                          <div className="mt-2" aria-live="polite">
                            {looking ? <div className="form-text mb-0">Bank wird geprüft …</div> : null}
                            {bank?.name ? (
                              <p className="mb-0">
                                <span className="d-block small text-secondary">Bank</span>
                                <span>{bank.name}</span>
                              </p>
                            ) : null}
                            {bankMissing ? (
                              <div className="invalid-feedback d-block">
                                Zu dieser deutschen IBAN ist keine Bank hinterlegt.
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    {showField("bic") ? (
                      <Field
                        id={`${titleId}-bic`}
                        label="BIC"
                        name="bic"
                        value={fields.bic}
                        onChange={(value) => setField("bic", value)}
                        required
                        hint="Für dieses Land braucht die Bank neben der IBAN den BIC. 8 oder 11 Zeichen."
                      />
                    ) : null}
                  </div>
                </div>
                <div className="modal-footer">
                  <button className="btn btn-outline-secondary" type="button" onClick={close}>
                    Abbrechen
                  </button>
                  <button
                    className="btn btn-primary"
                    type={asksForMail ? "button" : "submit"}
                    disabled={holderMissing || !contributionOk || !accountOk || !joinReady}
                    onClick={() => {
                      if (asksForMail) setMailAsk("save")
                    }}
                  >
                    Mitglied speichern
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>,
        document.body,
      )
    : null

  if (member) return dialog

  return (
    <>
      <button className="btn btn-sm btn-primary" type="button" onClick={() => setOpen(true)}>
        Neues Mitglied
      </button>
      {dialog}
    </>
  )
}
