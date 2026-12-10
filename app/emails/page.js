import { redirect } from "next/navigation"
import SectionTabs from "../../components/SectionTabs"
import SentMailList from "../../components/SentMailList"
import { canReadSentMails } from "../../lib/access"
import { boardUser } from "../../lib/auth"
import { inboxLimit, readInbox } from "../../lib/inbox.mjs"
import { readSentMailbox, sentMailLimit } from "../../lib/sent-mail.mjs"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "eMails · Schulverein Gymnasium Heidberg",
}

function emailsHref(sentCount, inboxCount) {
  const params = new URLSearchParams()
  if (sentCount > 10) params.set("anzahl", String(sentCount))
  if (inboxCount > 10) params.set("eingang", String(inboxCount))
  const query = params.toString()
  return query ? `/emails?${query}` : "/emails"
}

export default async function SentMailsPage({ searchParams } = {}) {
  const user = await boardUser()
  if (!user || !canReadSentMails(user)) redirect("/")
  const params = searchParams ? await searchParams : {}
  const requested = Array.isArray(params.anzahl) ? params.anzahl[0] : params.anzahl
  const requestedInbox = Array.isArray(params.eingang) ? params.eingang[0] : params.eingang
  const visible = sentMailLimit(requested)
  const inboxVisible = inboxLimit(requestedInbox)
  const loaded = await readSentMailbox(visible)
  const inbox = await readInbox(inboxVisible)
  const next = sentMailLimit(visible + 10)
  const inboxNext = inboxLimit(inboxVisible + 10)
  const moreHref = loaded.more && next > visible ? emailsHref(next, inboxVisible) : ""
  const inboxMoreHref = inbox.more && inboxNext > inboxVisible ? emailsHref(visible, inboxNext) : ""

  return (
    <>
      <SectionTabs active="emails" />
      {loaded.error === "abruf" ? (
        <div className="alert alert-warning" role="status">
          Die gesendeten Mails konnten gerade nicht abgerufen werden.
        </div>
      ) : null}
      {loaded.error === "konfiguration" ? (
        <div className="alert alert-warning" role="status">
          Gesendete Mails können noch nicht abgerufen werden.
        </div>
      ) : null}
      <SentMailList mails={loaded.mails} moreHref={moreHref} />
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
          moreHref={inboxMoreHref}
          caption="Posteingang"
          emptyText="Im Posteingang liegen keine Mails."
          whenLabel="Empfangen"
        />
      </div>
    </>
  )
}
