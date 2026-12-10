import { EventEmitter } from "node:events"
import { afterEach, describe, expect, it, vi } from "vitest"
import tls from "node:tls"
import { inboxAuthorized, inboxLimit, readInbox } from "../lib/inbox.mjs"

function clearMail() {
  for (const key of ["MAIL_HOST", "MAIL_USER", "MAIL_PASSWORD", "MAIL_IMAP_HOST", "MAIL_IMAP_PORT", "INBOX_READ_TOKEN"]) {
    delete process.env[key]
  }
}

afterEach(() => {
  clearMail()
  vi.restoreAllMocks()
})

function scripted(replyFor) {
  const sock = new EventEmitter()
  const early = []
  let listening = false
  const original = sock.on.bind(sock)
  sock.on = (event, handler) => {
    const result = original(event, handler)
    if (event === "data" && !listening) {
      listening = true
      for (const chunk of early.splice(0)) handler(chunk)
    }
    return result
  }
  sock.emitData = (text) => {
    const chunk = Buffer.from(text)
    if (listening) sock.emit("data", chunk)
    else early.push(chunk)
  }
  sock.write = (text) => {
    const id = String(text).split(" ")[0]
    const command = String(text).slice(id.length + 1).replace(/\r\n$/, "")
    const reply = replyFor(command, id)
    if (reply) sock.emitData(reply)
  }
  sock.end = vi.fn()
  return sock
}

function replies({ search = "5 7 9", logout = "OK", skip = new Set() } = {}) {
  return (command, id) => {
    if (command.startsWith("LOGIN")) return `${id} OK\r\n`
    if (command.startsWith("SELECT")) {
      const count = search.trim() ? search.trim().split(/\s+/).length : 0
      return `* ${count} EXISTS\r\n${id} OK\r\n`
    }
    if (command.startsWith("FETCH ")) {
      const [from, to] = command.split(/\s+/)[1].split(":").map(Number)
      const uids = search.trim() ? search.trim().split(/\s+/).map(Number) : []
      const dated = new Map([
        [5, "Tue, 09 Dec 2026 22:36:00 +0000"],
        [7, "Wed, 10 Dec 2026 10:00:00 +0000"],
        [8, "Tue, 09 Dec 2026 22:36:00 +0000"],
        [9, "not-a-date"],
      ])
      const structure = '("TEXT" "PLAIN" ("CHARSET" "UTF-8") NIL NIL "8BIT" 4 1)'
      const parts = ["* FLAGS (\\Seen)\r\n", "* 1 FETCH (FLAGS (\\Seen))\r\n"]
      for (let seq = from; seq <= to; seq += 1) {
        const uid = uids[seq - 1]
        if (!uid || skip.has(uid)) continue
        const when = dated.get(uid) ?? "Tue, 09 Dec 2026 22:36:00 +0000"
        const body = uid === 5 ? "Siehe" : "Text"
        const head = [`Date: ${when}`, `Subject: Mail ${uid}`, "From: Verein", "", ""].join("\r\n")
        parts.push(`* ${uid} FETCH (UID ${uid} BODY[HEADER] {${Buffer.byteLength(head)}}\r\n${head} BODYSTRUCTURE ${structure} BODY[1] {${Buffer.byteLength(body)}}\r\n${body})\r\n`)
      }
      return `${parts.join("")}${id} OK\r\n`
    }
    if (command.startsWith("LOGOUT")) return `${id} ${logout} bye\r\n`
    return `${id} OK\r\n`
  }
}

function openWith(options) {
  return async () => {
    const sock = scripted(replies(options))
    sock.emitData("* OK ready\r\n")
    return sock
  }
}

describe("inbox access", () => {
  it("accepts only a matching bearer secret", () => {
    const secret = "a".repeat(32)
    expect(inboxAuthorized()).toBe(false)
    expect(inboxAuthorized(null, "")).toBe(false)
    expect(inboxAuthorized(`Bearer ${secret}`, "kurz")).toBe(false)
    expect(inboxAuthorized("Bearer kurz", secret)).toBe(false)
    expect(inboxAuthorized(`Bearer ${secret}`, secret)).toBe(true)
    expect(inboxAuthorized(secret, `  ${secret}  `)).toBe(true)
    expect(inboxAuthorized(`Bearer ${"b".repeat(32)}`, secret)).toBe(false)
    process.env.INBOX_READ_TOKEN = secret
    expect(inboxAuthorized(`Bearer ${secret}`)).toBe(true)
    expect(inboxLimit(undefined)).toBe(5)
    expect(inboxLimit(0)).toBe(5)
    expect(inboxLimit(1.5)).toBe(5)
    expect(inboxLimit("nein")).toBe(5)
    expect(inboxLimit(1)).toBe(5)
    expect(inboxLimit(5)).toBe(5)
    expect(inboxLimit(40)).toBe(40)
    expect(inboxLimit(41)).toBe(41)
    expect(inboxLimit(1001)).toBe(1000)
  })

  it("reads the newest inbox messages", async () => {
    process.env.MAIL_USER = "mailer"
    process.env.MAIL_PASSWORD = "secret"
    process.env.MAIL_IMAP_HOST = "imap.example.test"
    const listed = await readInbox(4, openWith({ search: "4 6 8 9", skip: new Set([6]) }))
    expect(listed.error).toBe("")
    expect(listed.mails.map((mail) => mail.subject)).toEqual(["Mail 8", "Mail 4", "Mail 9"])
    expect(listed.mails[0].sentAt).toMatch(/10\.12\.2026/)
    expect(listed.mails[0].sender).toBe("Verein")
    expect(listed.mails[0].body).toBe("Text")
    expect(listed.more).toBe(false)

    const quiet = await readInbox(1, openWith({ search: "5", logout: "NO" }))
    expect(quiet.mails).toHaveLength(1)
    expect(quiet.mails[0].body).toBe("Siehe")
    expect(quiet.error).toBe("")

    const many = await readInbox(10, openWith({ search: "1 2 3 4 5 6 7 8 9 10 11" }))
    expect(many.more).toBe(true)
    expect(many.mails).toHaveLength(10)

    const none = await readInbox(5, openWith({ search: "" }))
    expect(none).toEqual({ mails: [], more: false, error: "" })
  })

  it("reports a missing configuration and a failed fetch", async () => {
    expect(await readInbox()).toEqual({ mails: [], more: false, error: "konfiguration" })
    process.env.MAIL_USER = "mailer"
    expect(await readInbox()).toEqual({ mails: [], more: false, error: "konfiguration" })
    process.env.MAIL_PASSWORD = "secret"
    expect(await readInbox()).toEqual({ mails: [], more: false, error: "konfiguration" })

    process.env.MAIL_IMAP_HOST = "imap.example.test"
    expect(await readInbox(20, async () => {
      throw new Error("tcp")
    })).toEqual({ mails: [], more: false, error: "abruf" })

    const bye = await readInbox(20, async () => {
      const sock = scripted(() => "")
      sock.emitData("* BYE\r\n")
      return sock
    })
    expect(bye.error).toBe("abruf")

    vi.spyOn(tls, "connect").mockImplementation((options, done) => {
      expect(options.port).toBe(993)
      const sock = scripted(replies({ search: "9" }))
      sock.emitData("* OK ready\r\n")
      done()
      return sock
    })
    const direct = await readInbox()
    expect(direct.error).toBe("")
    expect(direct.mails[0].sentAt).toBe("")
    expect(direct.mails[0].subject).toBe("Mail 9")
  })
})
