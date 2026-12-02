"use client"

import { useEffect, useId, useState } from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import { saveMember, updateMember, resendMemberConfirmation } from "../app/actions"
import { sepaIbanParts } from "../lib/iban.mjs"
import { formatEuro, parseEuroToCents } from "../lib/money"
import { validBic } from "../lib/patterns.mjs"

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
  }
}

const bankFields = new Set(["bankName", "iban", "bic"])

export default function MemberForm({ member = null, letter = "", startOpen = false, usedFields = null, nextNumber = "" }) {
  const titleId = useId()
  const router = useRouter()
  const [open, setOpen] = useState(Boolean(member) || startOpen)
  const [mounted, setMounted] = useState(false)
  const [fields, setFields] = useState(() => fromMember(member, nextNumber))
  const [mailAsk, setMailAsk] = useState("")
  const asksForMail = !member && fields.email.trim() !== ""
  const choice = fields.contribution === "25" ? "25" : "custom"
  const customCents = parseEuroToCents(fields.contribution)
  const belowMinimum = !member && choice === "custom" && fields.contribution.trim() !== "" && (customCents == null || customCents < 2500)
  const contributionOk = choice === "25" || (customCents != null && customCents > 0 && customCents <= 100000 && (member || customCents >= 2500))
  const holderMissing = fields.accountHolder.trim() === ""
  const ibanInfo = sepaIbanParts(fields.iban)
  const ibanBad = fields.iban.trim() !== "" && !ibanInfo
  const needsBic = Boolean(ibanInfo && !ibanInfo.eea)
  const bicBad = needsBic && !validBic(fields.bic)
  const accountOk = !ibanBad && !bicBad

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
    if (member || !usedFields) return true
    if (name === "contribution" || name === "memberNumber" || name === "joinedOn") return true
    return Boolean(usedFields[name])
  }

  function setField(key, value) {
    setFields((current) => ({ ...current, [key]: value }))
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
                  if (!holderMissing && contributionOk && accountOk && mailAsk !== "save") return
                  if (asksForMail && mailAsk === "save" && !holderMissing && contributionOk && accountOk) return
                  event.preventDefault()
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
                    {showField("memberNumber") ? (
                      <Field
                        id={`${titleId}-number`}
                        label="Nr."
                        name="memberNumber"
                        value={fields.memberNumber}
                        columns="col-4"
                        onChange={(value) => setField("memberNumber", value)}
                      />
                    ) : null}
                    {showField("joinedOn") ? (
                      <Field
                        id={`${titleId}-joined`}
                        label="Eintritt"
                        name="joinedOn"
                        type="date"
                        value={fields.joinedOn}
                        columns="col-8"
                        onChange={(value) => setField("joinedOn", value)}
                      />
                    ) : null}
                    <div className="col-12">
                      <label className="form-label" htmlFor={`${titleId}-name`}>
                        Kontoinhaber
                      </label>
                      <input
                        id={`${titleId}-name`}
                        className="form-control"
                        name="accountHolder"
                        value={fields.accountHolder}
                        required
                        maxLength={170}
                        autoComplete="off"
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
                            className="form-control"
                            name="email"
                            type="email"
                            value={fields.email}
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
                        {!member ? (
                          <div className="form-text">
                            Nach dem Speichern geht eine Bestätigungsmail an eine eingetragene Adresse. Bis zur Bestätigung bleibt das Mitglied ein Entwurf.
                          </div>
                        ) : null}
                        {member?.confirmationNote ? (
                          <div className="form-text text-warning">{member.confirmationNote}</div>
                        ) : null}
                        {mailAsk === "save" ? (
                          <div className="alert alert-warning mt-2 mb-0" role="status">
                            <p className="mb-2">
                              Bestätigungsmail an {fields.email.trim()} senden? Das Mitglied bleibt Entwurf, bis die Adresse bestätigt ist.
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
                              onChange={() => {
                                if (fields.contribution === "25") setField("contribution", "")
                              }}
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
                    {showField("bankName") ? <Field id={`${titleId}-bank`} label="Name der Bank" name="bankName" value={fields.bankName} onChange={(value) => setField("bankName", value)} /> : null}
                    {showField("iban") ? (
                      <Field
                        id={`${titleId}-iban`}
                        label="IBAN"
                        name="iban"
                        value={fields.iban}
                        onChange={(value) => setField("iban", value)}
                        hint="SEPA-Konten, die die VR Bank in Holstein per Lastschrift einzieht. Das Konto muss auf den eingetragenen Namen laufen. Nur bei der Erfassung. Danach wird die IBAN nicht mehr angezeigt."
                      />
                    ) : null}
                    {showField("iban") && ibanBad ? (
                      <div className="col-12">
                        <div className="alert alert-warning mb-0" role="alert">
                          Diese IBAN ist ungültig oder gehört nicht zu einem SEPA-Land, das die Bank in der Lastschrift verarbeitet.
                        </div>
                      </div>
                    ) : null}
                    {showField("iban") && needsBic ? (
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
                    disabled={holderMissing || !contributionOk || !accountOk}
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
