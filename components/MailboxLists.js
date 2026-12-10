"use client"

import { useContext } from "react"
import { emailsHref, mailboxSlice } from "../lib/mailbox-view.mjs"
import SentMailList from "./SentMailList"
import { MailboxContext } from "./MailboxProvider"

export default function MailboxLists({ sentCount = 5, inboxCount = 5 }) {
  const mailbox = useContext(MailboxContext)
  const snapshot = mailbox?.snapshot
  if (!snapshot) {
    return <p className="text-secondary mb-0">Die Mails werden abgerufen.</p>
  }
  const sent = mailboxSlice(snapshot.sent, sentCount)
  const inbox = mailboxSlice(snapshot.inbox, inboxCount)
  const sentHref = sent.more ? emailsHref(sent.next, inboxCount) : ""
  const inboxHref = inbox.more ? emailsHref(sentCount, inbox.next) : ""

  return (
    <>
      <div className="d-flex justify-content-between align-items-baseline gap-3 mb-2">
        <span className="text-body">Gesendete Mails</span>
        <button
          className="btn btn-outline-secondary btn-sm py-0 px-2 small"
          type="button"
          onClick={mailbox.reload}
          disabled={mailbox.pending}
        >
          Aktualisieren
        </button>
      </div>
      {sent.error === "abruf" ? (
        <div className="alert alert-warning" role="status">
          Die gesendeten Mails konnten gerade nicht abgerufen werden.
        </div>
      ) : null}
      {sent.error === "konfiguration" ? (
        <div className="alert alert-warning" role="status">
          Gesendete Mails können noch nicht abgerufen werden.
        </div>
      ) : null}
      <SentMailList mails={sent.mails} moreHref={sentHref} caption="" />
      {inbox.error === "abruf" ? (
        <div className="alert alert-warning mt-4" role="status">
          Der Posteingang konnte gerade nicht abgerufen werden.
        </div>
      ) : null}
      {inbox.error === "konfiguration" ? (
        <div className="alert alert-warning mt-4" role="status">
          Der Posteingang kann noch nicht abgerufen werden.
        </div>
      ) : null}
      <div className="mt-4">
        <SentMailList
          mails={inbox.mails}
          moreHref={inboxHref}
          caption="Posteingang"
          emptyText="Im Posteingang liegen keine Mails."
          whenLabel="Empfangen"
        />
      </div>
    </>
  )
}
