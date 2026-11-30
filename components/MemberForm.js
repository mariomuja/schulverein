"use client"

import { useEffect, useId, useState } from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import { saveMember, updateMember, resendMemberConfirmation } from "../app/actions"
import { formatEuro } from "../lib/money"
import { listedName, splitListedName } from "../lib/names"

const nameFormMessage = "Der Vorname konnte nicht gelesen werden. Bitte als Name, Vorname eintragen, zum Beispiel Müller, Anna."

const empty = {
  memberNumber: "",
  fullName: "",
  email: "",
  contribution: "",
  joinedOn: "",
  mandateId: "",
  bic: "",
  bankName: "",
  iban: "",
}

function Field({ id, label, name, value, onChange, type = "text", required = false, hint = "" }) {
  return (
    <div className="col-12 col-md-6">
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
    }
  }
  return {
    memberNumber: member.memberNumber ?? "",
    fullName: listedName(member.familyName, member.givenName),
    email: member.email ?? "",
    contribution:
      member.contributionCents === 2200
        ? "22"
        : member.contributionCents === 2500
          ? "25"
          : member.contributionCents
            ? formatEuro(member.contributionCents)
            : "",
    joinedOn: member.joinedOn ?? "",
    mandateId: member.mandateId ?? "",
    bic: "",
    bankName: "",
    iban: "",
  }
}

const bankFields = new Set(["bic", "bankName", "iban"])

export default function MemberForm({ member = null, letter = "", startOpen = false, usedFields = null, nextNumber = "" }) {
  const titleId = useId()
  const router = useRouter()
  const [open, setOpen] = useState(Boolean(member) || startOpen)
  const [mounted, setMounted] = useState(false)
  const [fields, setFields] = useState(() => fromMember(member, nextNumber))
  const [mailAsk, setMailAsk] = useState("")
  const asksForMail = !member && fields.email.trim() !== ""
  const nameInvalid = fields.fullName.trim() !== "" && !splitListedName(fields.fullName)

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
    if (name === "familyName" || name === "givenName" || name === "contribution") return true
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
                  if (splitListedName(fields.fullName)) return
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
                    {showField("memberNumber") ? <Field id={`${titleId}-number`} label="Nr." name="memberNumber" value={fields.memberNumber} onChange={(value) => setField("memberNumber", value)} /> : null}
                    {showField("joinedOn") ? <Field id={`${titleId}-joined`} label="Eintritt" name="joinedOn" type="date" value={fields.joinedOn} onChange={(value) => setField("joinedOn", value)} /> : null}
                    <div className="col-12">
                      <label className="form-label" htmlFor={`${titleId}-name`}>
                        Name, Vorname
                      </label>
                      <input
                        id={`${titleId}-name`}
                        className={`form-control${nameInvalid ? " is-invalid" : ""}`}
                        name="fullName"
                        value={fields.fullName}
                        required
                        maxLength={162}
                        autoComplete="name"
                        aria-invalid={nameInvalid || undefined}
                        aria-describedby={nameInvalid ? `${titleId}-name-form` : undefined}
                        onChange={(event) => setField("fullName", event.target.value)}
                      />
                      {nameInvalid ? (
                        <div className="alert alert-warning mt-2 mb-0" id={`${titleId}-name-form`} role="alert">
                          {nameFormMessage}
                        </div>
                      ) : null}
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
                      <div className="d-flex flex-wrap gap-3">
                        {[
                          ["22", "22 €"],
                          ["25", "25 €"],
                          ["custom", "Anderer Betrag"],
                        ].map(([choice, label]) => (
                          <div className="form-check" key={choice}>
                            <input
                              className="form-check-input"
                              type="radio"
                              name="contributionChoice"
                              id={`${titleId}-choice-${choice}`}
                              checked={(fields.contribution === "22" ? "22" : fields.contribution === "25" ? "25" : "custom") === choice}
                              onChange={() => {
                                if (choice === "22" || choice === "25") setField("contribution", choice)
                                else if (fields.contribution === "22" || fields.contribution === "25") setField("contribution", "")
                              }}
                            />
                            <label className="form-check-label" htmlFor={`${titleId}-choice-${choice}`}>
                              {label}
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                    {fields.contribution !== "22" && fields.contribution !== "25" ? (
                      <Field id={`${titleId}-amount`} label="Betrag in Euro" name="contribution" value={fields.contribution} onChange={(value) => setField("contribution", value)} required />
                    ) : (
                      <input type="hidden" name="contribution" value={fields.contribution} />
                    )}
                    {showField("mandateId") ? <Field id={`${titleId}-mandate`} label="Mandatsreferenz" name="mandateId" value={fields.mandateId} onChange={(value) => setField("mandateId", value)} /> : null}
                    {showField("bic") ? <Field id={`${titleId}-bic`} label="BIC" name="bic" value={fields.bic} onChange={(value) => setField("bic", value)} hint="Nur bei der Erfassung. Danach wird die BIC nicht mehr angezeigt." /> : null}
                    {showField("bankName") ? <Field id={`${titleId}-bank`} label="Name der Bank" name="bankName" value={fields.bankName} onChange={(value) => setField("bankName", value)} /> : null}
                    {showField("iban") ? <Field id={`${titleId}-iban`} label="IBAN" name="iban" value={fields.iban} onChange={(value) => setField("iban", value)} hint="Das Konto muss auf den eingetragenen Namen laufen. Nur bei der Erfassung. Danach wird die IBAN nicht mehr angezeigt." /> : null}
                  </div>
                </div>
                <div className="modal-footer">
                  <button className="btn btn-outline-secondary" type="button" onClick={close}>
                    Abbrechen
                  </button>
                  <button
                    className="btn btn-primary"
                    type={asksForMail ? "button" : "submit"}
                    disabled={nameInvalid}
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
