import { redirect } from "next/navigation"
import SectionTabs from "../../components/SectionTabs"
import SentMailList from "../../components/SentMailList"
import { canReadSentMails } from "../../lib/access"
import { boardUser } from "../../lib/auth"
import { listSentMails, syncSentMailbox } from "../../lib/sent-mail.mjs"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "eMails · Schulverein Gymnasium Heidberg",
}

export default async function SentMailsPage() {
  const user = await boardUser()
  if (!user || !canReadSentMails(user)) redirect("/")
  const synced = await syncSentMailbox()
  const mails = await listSentMails()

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
      <SentMailList mails={mails} />
    </>
  )
}
