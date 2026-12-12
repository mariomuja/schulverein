"use server"

import { canReadSentMails } from "../../../lib/access"
import { boardUser } from "../../../lib/auth"
import { readInbox } from "../../../lib/inbox.mjs"
import { deleteImapMessage, readSentMailbox } from "../../../lib/sent-mail.mjs"

const empty = { mails: [], more: false, error: "" }

export async function loadMailbox(sentLimit = 5, inboxLimit = 5) {
  const user = await boardUser()
  if (!user || !canReadSentMails(user)) return { sent: empty, inbox: empty }
  try {
    const [sent, inbox] = await Promise.all([
      readSentMailbox(sentLimit),
      readInbox(inboxLimit),
    ])
    return { sent, inbox }
  } catch {
    return {
      sent: { mails: [], more: false, error: "abruf" },
      inbox: { mails: [], more: false, error: "abruf" },
    }
  }
}

export async function deleteMailboxMail(folder, uid) {
  const user = await boardUser()
  if (!user || !canReadSentMails(user)) return { ok: false, error: "verboten" }
  return deleteImapMessage(folder, uid)
}
