import { redirect } from "next/navigation"
import MailboxLists from "../../components/MailboxLists"
import SectionTabs from "../../components/SectionTabs"
import { canReadSentMails } from "../../lib/access"
import { boardUser } from "../../lib/auth"
import { inboxLimit } from "../../lib/inbox.mjs"
import { sentMailLimit } from "../../lib/sent-mail.mjs"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "eMails · Schulverein Gymnasium Heidberg",
}

export default async function SentMailsPage({ searchParams } = {}) {
  const user = await boardUser()
  if (!user || !canReadSentMails(user)) redirect("/")
  const params = searchParams ? await searchParams : {}
  const requested = Array.isArray(params.anzahl) ? params.anzahl[0] : params.anzahl
  const requestedInbox = Array.isArray(params.eingang) ? params.eingang[0] : params.eingang

  return (
    <>
      <SectionTabs active="emails" />
      <MailboxLists sentCount={sentMailLimit(requested)} inboxCount={inboxLimit(requestedInbox)} />
    </>
  )
}
