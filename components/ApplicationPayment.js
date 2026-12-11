"use client"

import { useEffect, useId, useState } from "react"
import { useRouter } from "next/navigation"
import { readInvoicePayment, saveApplicationPayment } from "../app/actions"
import { cleanIban, ibanEntryState } from "../lib/iban.mjs"
import useJoinBankLookup from "./useJoinBankLookup"
import { FilePreview } from "./StoredFiles"

const ibanInvalidText =
  "Diese IBAN ist ungültig oder gehört nicht zu einem SEPA-Land, das die Bank in der Lastschrift verarbeitet."

function invoiceNotice(error) {
  if (error === "beleg") return "Es ist kein Beleg angehängt."
  if (error === "ocr") return "Die Rechnung konnte nicht gelesen werden."
  return "In den Belegen wurde keine IBAN erkannt."
}

function tail(iban) {
  const clean = cleanIban(iban)
  return clean.length >= 4 ? clean.slice(-4) : ""
}

export default function ApplicationPayment({ application, canEdit }) {
  const titleId = useId()
  const router = useRouter()
  const { bank, looking, bankMissing, resolveBank } = useJoinBankLookup()
  const [target, setTarget] = useState(application.payment_target === "account" || application.payment_target === "supplier" ? application.payment_target : "")
  const [holder, setHolder] = useState(application.payment_holder ?? "")
  const [iban, setIban] = useState(application.payment_iban ?? "")
  const [ibanInvalid, setIbanInvalid] = useState(false)
  const [masked, setMasked] = useState(Boolean(String(application.payment_iban ?? "").trim()))
  const [copied, setCopied] = useState(false)
  const [reading, setReading] = useState(false)
  const [snippetOpen, setSnippetOpen] = useState(false)
  const [notice, setNotice] = useState("")
  const storedKey = `${application.id}|${application.payment_target ?? ""}|${application.payment_holder ?? ""}|${application.payment_iban ?? ""}`

  useEffect(() => {
    const nextTarget = application.payment_target === "account" || application.payment_target === "supplier" ? application.payment_target : ""
    setTarget(nextTarget)
    setHolder(application.payment_holder ?? "")
    setIban(application.payment_iban ?? "")
    setMasked(Boolean(String(application.payment_iban ?? "").trim()))
    setIbanInvalid(false)
    if (application.payment_iban) resolveBank(application.payment_iban)
  }, [storedKey])

  async function save(next) {
    if (!canEdit) return
    const result = await saveApplicationPayment(next)
    if (result?.error === "iban") setIbanInvalid(true)
    else if (result?.error) setNotice("Die Zahlung konnte nicht gespeichert werden.")
    else setNotice("")
  }

  function payload(nextTarget, nextHolder, nextIban) {
    const data = new FormData()
    data.set("applicationId", String(application.id))
    data.set("paymentTarget", nextTarget)
    data.set("accountHolder", nextHolder)
    data.set("iban", nextIban)
    return data
  }

  function choose(nextTarget) {
    setTarget(nextTarget)
    const state = ibanEntryState(iban)
    const stored = state === "valid" || state === "empty" ? iban : (application.payment_iban ?? "")
    save(payload(nextTarget, holder, stored))
  }

  const shownIban = masked && ibanEntryState(iban) === "valid" ? `•••• ${tail(iban)}` : iban
  const bankText = looking ? "Bank wird geprüft …" : (bank?.name ?? "")

  return (
    <fieldset className="border-0 m-0 min-w-0 p-0">
      <legend className="visually-hidden">Zahlung</legend>
      <div className="form-check mb-2">
        <input
          className="form-check-input"
          type="radio"
          name={`payment-${application.id}`}
          id={`${titleId}-supplier`}
          checked={target === "supplier"}
          disabled={!canEdit}
          onChange={() => choose("supplier")}
        />
        <label className="form-check-label" htmlFor={`${titleId}-supplier`}>
          auf das Konto des Lieferanten (siehe Rechnung)
        </label>
      </div>
      <div className="form-check mb-2">
        <input
          className="form-check-input"
          type="radio"
          name={`payment-${application.id}`}
          id={`${titleId}-account`}
          checked={target === "account"}
          disabled={!canEdit}
          onChange={() => choose("account")}
        />
        <label className="form-check-label" htmlFor={`${titleId}-account`}>
          auf dieses Konto:
        </label>
      </div>
      {target === "account" ? (
        <div className="d-flex flex-column gap-2">
          {canEdit ? (
            <button
              className="btn btn-outline-primary w-100 text-wrap"
              type="button"
              disabled={reading}
              onClick={async () => {
                setReading(true)
                setNotice("")
                try {
                  const result = await readInvoicePayment(application.id)
                  if (!result?.ok || !result.iban) {
                    setNotice(invoiceNotice(result?.error))
                    return
                  }
                  const nextHolder = result.holder ? String(result.holder).slice(0, 170) : holder
                  setHolder(nextHolder)
                  setIban(result.iban)
                  setMasked(true)
                  setIbanInvalid(false)
                  setCopied(false)
                  resolveBank(result.iban)
                  if (result.several) setNotice("Mehrere Konten gefunden. Eingetragen ist das erste.")
                  else if (!result.holder) setNotice("Der Kontoinhaber wurde nicht erkannt.")
                  await save(payload("account", nextHolder, result.iban))
                  router.refresh()
                } finally {
                  setReading(false)
                }
              }}
            >
              {reading ? "Beleg wird gelesen …" : "aus Beleg entnehmen"}
            </button>
          ) : null}
          {application.has_payment_snippet ? (
            <button
              className="btn btn-link payment-snippet p-0 text-start"
              type="button"
              onClick={() => setSnippetOpen(true)}
            >
              Bankverbindung
            </button>
          ) : null}
          {snippetOpen ? (
            <FilePreview
              file={{ id: application.id, name: "Bankverbindung.png" }}
              href={`/beleg/zahlung/${application.id}`}
              loupeHint="Zum Vergrößern mit der Maus über den Beleg fahren."
              onClose={() => setSnippetOpen(false)}
            />
          ) : null}
          <div>
            <label className="form-label" htmlFor={`${titleId}-holder`}>
              Kontoinhaber
            </label>
            <input
              id={`${titleId}-holder`}
              className="form-control"
              value={holder}
              disabled={!canEdit}
              maxLength={170}
              autoComplete="off"
              onChange={(event) => setHolder(event.target.value)}
              onBlur={() => {
                const state = ibanEntryState(iban)
                if (state === "invalid" || state === "partial") return
                save(payload("account", holder, iban))
              }}
            />
          </div>
          <div>
            <label className="form-label" htmlFor={`${titleId}-iban`}>
              IBAN
            </label>
            <div className="input-group payment-iban-group">
              <input
                id={`${titleId}-iban`}
                className={`form-control${ibanInvalid ? " is-invalid" : ""}`}
                value={shownIban}
                disabled={!canEdit}
                maxLength={42}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={ibanInvalid || undefined}
                onFocus={() => setMasked(false)}
                onChange={(event) => {
                  const next = event.target.value
                  setIban(next)
                  setMasked(false)
                  setIbanInvalid(ibanEntryState(next) === "invalid")
                  resolveBank(next)
                }}
                onBlur={(event) => {
                  const next = masked ? iban : event.target.value
                  const state = ibanEntryState(next)
                  setIban(next)
                  setIbanInvalid(state === "invalid" || state === "partial")
                  if (state === "valid") setMasked(true)
                  if (state === "valid" || state === "empty") save(payload("account", holder, next))
                }}
              />
              <button
                className="btn btn-outline-secondary payment-copy"
                type="button"
                aria-label="IBAN kopieren"
                disabled={!cleanIban(iban)}
                onClick={async () => {
                  const full = cleanIban(iban)
                  if (!full) return
                  try {
                    await navigator.clipboard.writeText(full)
                    setCopied(true)
                  } catch {
                    setCopied(false)
                  }
                }}
              >
                <i className="bi bi-clipboard" aria-hidden="true" />
              </button>
            </div>
            {ibanInvalid ? (
              <div className="invalid-feedback d-block" role="alert">{ibanInvalidText}</div>
            ) : null}
            {copied ? <div className="form-text mb-0">IBAN kopiert.</div> : null}
          </div>
          <div>
            <label className="form-label" htmlFor={`${titleId}-bank`}>
              Bank
            </label>
            <input
              id={`${titleId}-bank`}
              className="form-control payment-bank"
              value={bankText}
              readOnly
              tabIndex={-1}
              aria-invalid={bankMissing || undefined}
            />
            {bankMissing ? (
              <div className="invalid-feedback d-block">Zu dieser deutschen IBAN ist keine Bank hinterlegt.</div>
            ) : null}
          </div>
        </div>
      ) : null}
      {notice ? <div className="alert alert-warning mt-2 mb-0 py-2" role="alert">{notice}</div> : null}
    </fieldset>
  )
}
