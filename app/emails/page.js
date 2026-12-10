import { redirect } from "next/navigation"
import SectionTabs from "../../components/SectionTabs"
import SentMailList from "../../components/SentMailList"
import { canReadSentMails } from "../../lib/access"
import { boardUser } from "../../lib/auth"
import { listSentMails, sentMailLimit, syncSentMailbox } from "../../lib/sent-mail.mjs"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "eMails · Schulverein Gymnasium Heidberg",
}

export default async function SentMailsPage({ searchParams } = {}) {
  const user = await boardUser()
  if (!user || !canReadSentMails(user)) redirect("/")
  const params = searchParams ? await searchParams : {}
  const requested = Array.isArray(params.anzahl) ? params.anzahl[0] : params.anzahl
  const visible = sentMailLimit(requested)
  const synced = await syncSentMailbox()
  const loaded = await listSentMails(visible)
  const next = sentMailLimit(visible + 10)
  const moreHref = loaded.more && next > visible ? `/emails?anzahl=${next}` : ""

  return (
    <>
      <SectionTabs active="emails" />
      {synced.error === "abruf" ? (
        <div className="alert alert-warning" role="status">
          Die gesendeten Mails konnten gerade nicht abgerufen werden.
        </div>
      ) : null}
      {synced.error === "konfiguration" ? (
        <div className="alert alert-warning" role="status">
          Gesendete Mails können noch nicht abgerufen werden.
        </div>
      ) : null}
      <SentMailList mails={loaded.mails} moreHref={moreHref} />
    </>
  )
}
