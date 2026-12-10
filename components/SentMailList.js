"use client"

import { useEffect, useId, useState } from "react"
import { createPortal } from "react-dom"
import Link from "next/link"

export default function SentMailList({
  mails = [],
  moreHref = "",
  caption = "Gesendete Mails",
  emptyText = "Im Ordner Gesendet liegen keine Mails.",
  whenLabel = "Gesendet",
}) {
  const [selected, setSelected] = useState(null)
  const titleId = useId()
  const rows = Array.isArray(mails) ? mails : []

  useEffect(() => {
    if (!selected) return undefined
    const onKey = (event) => {
      if (event.key === "Escape") setSelected(null)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [selected])

  if (!rows.length) {
    return <p className="text-secondary mb-0">{emptyText}</p>
  }

  const open = (mail) => setSelected(mail)
  const attachments = Array.isArray(selected?.attachments) ? selected.attachments : []

  return (
    <>
      <div className="table-responsive">
        <table className="table table-hover table-sm bg-white mb-0">
          {caption ? <caption className="caption-top text-body">{caption}</caption> : null}
          <thead>
            <tr>
              <th>{whenLabel}</th>
              <th>Betreff</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((mail) => (
              <tr
                key={mail.id}
                className="sent-mail-row"
                role="button"
                tabIndex={0}
                onClick={() => open(mail)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault()
                    open(mail)
                  }
                }}
              >
                <td className="text-nowrap">{mail.sentAt || "—"}</td>
                <td>{mail.subject || "(ohne Betreff)"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {moreHref ? (
        <p className="mb-0 mt-2">
          <Link href={moreHref}>Weitere Mails laden</Link>
        </p>
      ) : null}
      {selected
        ? createPortal(
            <>
              <div className="modal-backdrop fade show member-delete-backdrop" onClick={() => setSelected(null)} />
              <div className="modal fade show d-block member-delete-modal" role="presentation" onClick={() => setSelected(null)}>
                <div
                  className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={titleId}
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="modal-content">
                    <div className="modal-header">
                      <h2 className="modal-title h5" id={titleId}>
                        {selected.subject || "(ohne Betreff)"}
                      </h2>
                      <button className="btn-close" type="button" aria-label="Schließen" onClick={() => setSelected(null)} />
                    </div>
                    <div className="modal-body">
                      <p className="mb-1">
                        <span className="text-secondary">{whenLabel}: </span>
                        {selected.sentAt || "—"}
                      </p>
                      <p className="mb-1">
                        <span className="text-secondary">Von: </span>
                        {selected.sender || "—"}
                      </p>
                      <p className="mb-1">
                        <span className="text-secondary">An: </span>
                        {selected.recipient || "—"}
                      </p>
                      {selected.copyTo ? (
                        <p className="mb-1">
                          <span className="text-secondary">CC: </span>
                          {selected.copyTo}
                        </p>
                      ) : null}
                      {attachments.length ? (
                        <p className="mb-1">
                          <span className="text-secondary">Anhänge: </span>
                          {attachments.join(", ")}
                        </p>
                      ) : null}
                      <pre className="sent-mail-body mb-0 mt-3">{selected.body || "Diese Mail hat keinen Text."}</pre>
                    </div>
                  </div>
                </div>
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  )
}
