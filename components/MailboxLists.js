"use client"

import { useContext } from "react"
import { emailsHref, mailboxSlice } from "../lib/mailbox-view.mjs"
import SentMailList from "./SentMailList"
import { MailboxContext } from "./MailboxProvider"

export default function MailboxLists({ sentCount = 5, inboxCount = 5 }) {
  const snapshot = useContext(MailboxContext)
  if (!snapshot) {
    return <p className="text-secondary mb-0">Die Mails werden abgerufen.</p>
  }
  const sent = mailboxSlice(snapshot.sent, sentCount)
  const inbox = mailboxSlice(snapshot.inbox, inboxCount)
  const sentHref = sent.more ? emailsHref(sent.next, inboxCount) : ""
  const inboxHref = inbox.more ? emailsHref(sentCount, inbox.next) : ""

  return (
    <>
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
      <SentMailList mails={sent.mails} moreHref={sentHref} />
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
