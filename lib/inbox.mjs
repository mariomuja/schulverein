import { createHash, timingSafeEqual } from "node:crypto"
import { reportFailure } from "./failure.js"
import { formatGermanDateTime } from "./money.js"
import { createImapSession, imapHost, imapQuote, messageFromFetch, openImap, searchUids } from "./sent-mail.mjs"

export function inboxAuthorized(authorization, secret = process.env.INBOX_READ_TOKEN) {
  const presented = String(authorization ?? "").replace(/^Bearer\s+/i, "").trim()
  const expected = String(secret ?? "").trim()
  if (presented.length < 32 || expected.length < 32) return false
  const left = createHash("sha256").update(presented).digest()
  const right = createHash("sha256").update(expected).digest()
  return timingSafeEqual(left, right)
}

export function inboxLimit(value) {
  const count = Number(value)
  if (!Number.isInteger(count) || count < 10) return 10
  return Math.min(count, 1000)
}

function presentInbox(message) {
  return {
    id: message.uid,
    sentAt: formatGermanDateTime(message.sentAt),
    subject: message.subject,
    sender: message.sender,
    recipient: message.recipient,
    copyTo: message.copyTo,
    body: message.body.slice(0, 2000),
    attachments: message.attachments,
  }
}

function stamp(message) {
  const time = Date.parse(message.sentAt ?? "")
  return Number.isFinite(time) ? time : 0
}

function byNewest(left, right) {
  const delta = stamp(right) - stamp(left)
  if (delta !== 0) return delta
  return right.uid - left.uid
}

export async function readInbox(limit = 20, open = openImap) {
  const size = inboxLimit(limit)
  const user = String(process.env.MAIL_USER ?? "").trim()
  const password = String(process.env.MAIL_PASSWORD ?? "")
  const host = imapHost()
  if (!user || !password || !host) return { mails: [], more: false, error: "konfiguration" }
  let socket
  try {
    socket = await open(host)
    const session = createImapSession(socket)
    const greeting = await session.line()
    if (!greeting || !/\bOK\b/i.test(greeting)) throw new Error("IMAP-Begrüßung fehlt")
    await session.command(`LOGIN ${imapQuote(user)} ${imapQuote(password)}`)
    await session.command(`SELECT ${imapQuote("INBOX")}`)
    const uids = searchUids(await session.command("UID SEARCH ALL")).sort((left, right) => left - right)
    const messages = []
    for (const uid of uids.slice(-size)) {
      const fetched = await session.command(`UID FETCH ${uid} (BODY.PEEK[HEADER] BODYSTRUCTURE BODY.PEEK[1])`)
      const message = messageFromFetch(uid, fetched, "INBOX")
      if (message) messages.push(message)
    }
    try {
      await session.command("LOGOUT")
    } catch {
      // Der Ordner ist bereits gelesen.
    }
    messages.sort(byNewest)
    return { mails: messages.map(presentInbox), more: uids.length > size, error: "" }
  } catch (error) {
    await reportFailure("posteingang", error)
    return { mails: [], more: false, error: "abruf" }
  } finally {
    if (typeof socket?.end === "function") socket.end()
  }
}
