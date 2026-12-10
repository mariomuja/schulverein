"use server"

import { canReadSentMails } from "../../lib/access"
import { boardUser } from "../../lib/auth"
import { readInbox } from "../../lib/inbox.mjs"
import { mailboxHold } from "../../lib/mailbox-view.mjs"
import { readSentMailbox } from "../../lib/sent-mail.mjs"

const empty = { mails: [], more: false, error: "" }

export async function loadMailbox() {
  const user = await boardUser()
  if (!user || !canReadSentMails(user)) return { sent: empty, inbox: empty }
  try {
    const sent = await readSentMailbox(mailboxHold)
    const inbox = await readInbox(mailboxHold)
    return { sent, inbox }
  } catch {
    return {
      sent: { mails: [], more: false, error: "abruf" },
      inbox: { mails: [], more: false, error: "abruf" },
    }
  }
}
