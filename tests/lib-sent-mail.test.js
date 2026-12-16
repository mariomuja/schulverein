import { EventEmitter } from "node:events"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import tls from "node:tls"
import { JOIN_FAILURE_MAIL_SUBJECT } from "../lib/join-failure-notice.mjs"
import {
  createImapSession,
  decodeMimeWords,
  decodeTransfer,
  deleteImapMessage,
  describeStructure,
  findSentSubjectsMatching,
  imapHost,
  imapQuote,
  listSentMails,
  messageFromFetch,
  openImap,
  parseImapList,
  pullSent,
  purgeSentMailsBySubject,
  purgeSentMailsMatching,
  mailboxExists,
  readHeaders,
  readSentMailbox,
  searchUids,
  sentMailboxName,
  syncSentMailbox,
  textFromPart,
} from "../lib/sent-mail.mjs"

function clearMail() {
  for (const key of ["MAIL_HOST", "MAIL_USER", "MAIL_PASSWORD", "MAIL_FROM", "MAIL_IMAP_HOST", "MAIL_IMAP_PORT"]) {
    delete process.env[key]
  }
}

beforeEach(() => {
  clearMail()
  globalThis.__next.revalidated.length = 0
})

afterEach(() => {
  clearMail()
  vi.restoreAllMocks()
  globalThis.__pg.query.mockReset()
  globalThis.__pg.query.mockResolvedValue({ rows: [], rowCount: 0 })
})

describe("sent mail parsing", () => {
  it("decodes subjects, transfers and addresses", () => {
    expect(decodeMimeWords(null)).toBe("")
    expect(decodeMimeWords("  Hallo  ")).toBe("Hallo")
    expect(decodeMimeWords("=? ")).toBe("=?")
    expect(decodeMimeWords(`=?UTF-8?b?${Buffer.from("Hallo").toString("base64")}?=`)).toBe("Hallo")
    expect(decodeMimeWords(`=?iso-8859-1?B?${Buffer.from([0xfc]).toString("base64")}?=`)).toBe("ü")
    expect(decodeMimeWords("=?UTF-8?Q?Hallo_Welt=21?=")).toBe("Hallo Welt!")
    expect(decodeMimeWords("=?iso-8859-1?Q?a=2G?=")).toBe("a=2G")
    expect(imapQuote(null)).toBe('""')
    expect(imapQuote('a"b\\c')).toBe('"a\\"b\\\\c"')
    expect(decodeTransfer(null, null)).toBe("")
    expect(decodeTransfer("Q Q==", "BASE64")).toBe("A")
    expect(decodeTransfer("a=62=\nb", "Quoted-Printable")).toBe("abb")
    expect(decodeTransfer("  hi  ", "7bit")).toBe("hi")
  })

  it("reads headers, mime parts and imap lists", () => {
    expect(readHeaders(null)).toEqual({})
    expect(readHeaders("Subject: Hal\r\n lo\r\nX-Skip\r\nFrom: A")).toEqual({ subject: "Hal lo", from: "A" })
    expect(textFromPart(null, "7bit")).toBe("")
    expect(textFromPart("hello", "7bit")).toBe("hello")
    expect(textFromPart("hello\n\nthere", "7bit")).toBe("hello\n\nthere")
    expect(textFromPart("X-Test: 1\n\nHallo", "7bit")).toBe("Hallo")
    expect(textFromPart("Content-Type: text/plain\n\nHallo", "")).toBe("Hallo")
    expect(textFromPart(`Content-Type: text/plain\nContent-Transfer-Encoding: base64\n\n${Buffer.from("Hallo").toString("base64")}`, "")).toBe("Hallo")
    expect(textFromPart("Content-Type: text/html\n\n<p>Hallo</p>", "7bit")).toBe("Hallo")
    const mixed = [
      'Content-Type: multipart/mixed; boundary="x"',
      "",
      "--x",
      "Content-Type: text/plain",
      "",
      "",
      "--x",
      "Content-Type: text/html",
      "",
      "<b>Weg</b>",
      "--x",
      "Content-Type: text/html",
      "",
      "<i>Noch</i>",
      "--x",
      "Content-Type: text/calendar",
      "",
      "BEGIN",
      "--x",
      "Content-Type: text/plain",
      "",
      "Hallo",
      "--x--",
      "",
    ].join("\n")
    expect(textFromPart(mixed, "")).toBe("Hallo")
    const htmlOnly = [
      "Content-Type: multipart/alternative; boundary=y",
      "",
      "--y",
      "",
      "--y",
      "Content-Type: text/html",
      "",
      "<p>Nur</p>",
      "--y",
      "X-Test: 1",
      "",
      "AAA",
      "--y--",
    ].join("\n")
    expect(textFromPart(htmlOnly, "")).toBe("Nur")
    expect(textFromPart(["Content-Type: multipart/mixed; boundary=z", "", "--z", "Content-Type: application/pdf", "", "AAA", "--z--"].join("\n"), "")).toBe("")
    expect(parseImapList(null)).toBe("")
    expect(parseImapList("")).toBe("")
    expect(parseImapList("NIL")).toBeNull()
    expect(parseImapList("()")).toEqual([])
    expect(parseImapList("(1)")).toEqual([1])
    expect(parseImapList("(  2)")).toEqual([2])
    expect(parseImapList("(1")).toEqual([1])
    expect(parseImapList('("abc')).toEqual(["abc"])
    expect(parseImapList('"\\')).toBe("\\")
    const quoted = '"a\\\\b\\"c"'
    expect(parseImapList(`( ${quoted} NIL NILS 12 TEXT )`)).toEqual(['a\\b"c', null, "NILS", 12, "TEXT"])
  })

  it("finds the sent folder, uids and attachment names", () => {
    expect(imapHost()).toBe("")
    process.env.MAIL_HOST = "smtp.gmail.com"
    expect(imapHost()).toBe("imap.gmail.com")
    process.env.MAIL_IMAP_HOST = " imap.example.test "
    expect(imapHost()).toBe("imap.example.test")
    delete process.env.MAIL_IMAP_HOST
    process.env.MAIL_HOST = "smtp.example.test"
    expect(imapHost()).toBe("imap.example.test")
    process.env.MAIL_HOST = "mail.example.test"
    expect(imapHost()).toBe("imap.example.test")
    process.env.MAIL_HOST = "example.test"
    expect(imapHost()).toBe("imap.example.test")

    expect(sentMailboxName(null)).toBe("")
    expect(sentMailboxName(["*", '* LIST () "/" ""', '* LIST () "/" "INBOX"', '* LIST () "/" "INBOX.Gesendet"', '* LIST () "/" "INBOX.Sent"', '* LIST (\\Sent) "/" "[Gmail]/Sent Mail"'])).toBe("[Gmail]/Sent Mail")
    expect(sentMailboxName(['* LIST () "/" INBOX.Sent'])).toBe("INBOX.Sent")
    expect(mailboxExists(null)).toBe(0)
    expect(mailboxExists(["* OK"])).toBe(0)
    expect(mailboxExists(["* 12 EXISTS"])).toBe(12)
    expect(searchUids(null)).toEqual([])
    expect(searchUids(["* FLAGS"])).toEqual([])
    expect(searchUids(["* SEARCH 4 foo 0 5"])).toEqual([4, 5])

    expect(describeStructure(null)).toEqual({ textPath: "", encoding: "7bit", attachments: [] })
    expect(describeStructure([])).toEqual({ textPath: "", encoding: "7bit", attachments: [] })
    expect(describeStructure(["TEXT", "PLAIN", null, null, null, null])).toEqual({ textPath: "1", encoding: "7bit", attachments: [] })
    expect(describeStructure([
      ["TEXT", "PLAIN", ["CHARSET", "UTF-8"], null, null, "QUOTED-PRINTABLE"],
      ["TEXT", "PLAIN", [null, "x"]],
      ["TEXT", "HTML", null, null, null, "BASE64"],
      ["TEXT", "HTML", null],
      ["TEXT", "CALENDAR", null],
      ["TEXT"],
      [null, "HTML"],
      ["APPLICATION", "OCTET", null],
      ["APPLICATION", "PDF", ["NAME", ""], null, null, "BASE64", 1, null, ["INLINE", ["FILENAME", "=?UTF-8?Q?beleg.pdf?="]]],
      ["TEXT", "PLAIN", ["NAME", "hinweis.txt"], null, null, "7BIT", 1, null, "nope", ["ATTACHMENT", ["FILENAME", "extra.txt"]]],
      ["APPLICATION", "ZIP", ["CHARSET", "UTF-8"], null, null, "BASE64", 1, null, [null, ["FILENAME", "z"]], "nope", ["ATTACHMENT", ["FILENAME", "a.zip"]]],
      "MIXED",
    ])).toEqual({ textPath: "1", encoding: "QUOTED-PRINTABLE", attachments: ["beleg.pdf", "hinweis.txt", "a.zip"] })
    expect(describeStructure([
      [["TEXT", "HTML", null, null, null, "8BIT"], "ALTERNATIVE"],
      "MIXED",
    ])).toEqual({ textPath: "1.1", encoding: "8BIT", attachments: [] })
  })

  it("reads a fetched message", () => {
    expect(messageFromFetch(1, null, null)).toBeNull()
    expect(messageFromFetch(1, ["* 1 EXPUNGE"], "INBOX")).toBeNull()
    const header = "Date: not-a-date\r\nSubject: =?UTF-8?B?SGFsbG8=?=\r\nFrom: A\r\n\r\n"
    const source = `* 1 FETCH (BODY[HEADER] {${Buffer.byteLength(header)}}\r\n${header} BODYSTRUCTURE ("TEXT" "PLAIN" ("CHARSET" "UTF-8") NIL NIL "7BIT" 5 1) BODY[1] {${Buffer.byteLength("Hallo")}}\r\nHallo)`
    const invalid = messageFromFetch(8, [source], "Sent")
    expect(invalid.sentAt).toBeNull()
    expect(invalid.subject).toBe("Hallo")
    expect(invalid.body).toBe("Hallo")
    const umlaut = "Grüße\n"
    const utf8 = `* 3 FETCH (BODY[HEADER] {${Buffer.byteLength(header)}}\r\n${header} BODYSTRUCTURE ("TEXT" "PLAIN" NIL NIL NIL "8BIT" 1 1) BODY[1] {${Buffer.byteLength(umlaut)}}\r\n${umlaut})`
    expect(messageFromFetch(3, [utf8], "Sent").body).toBe("Grüße")
    const dated = "Date: Tue, 09 Dec 2026 22:36:00 +0000\r\nTo: ada@example.test\r\nCc: kasse@example.test\r\nMessage-ID: <m@example.test>\r\n\r\n"
    const bare = messageFromFetch(9, [`* 2 FETCH (BODY[HEADER] {${Buffer.byteLength(dated)}}\r\n${dated} BODYSTRUCTURE NIL)`], "")
    expect(bare.sentAt).toBe("2026-12-09T22:36:00.000Z")
    expect(bare.subject).toBe("")
    expect(bare.recipient).toBe("ada@example.test")
    expect(bare.copyTo).toBe("kasse@example.test")
    expect(bare.messageId).toBe("<m@example.test>")
    expect(bare.body).toBe("")
    expect(bare.mailbox).toBe("")
  })
})

function socket() {
  const sock = new EventEmitter()
  sock.write = vi.fn()
  sock.end = vi.fn()
  return sock
}

function scripted(replyFor) {
  const sock = new EventEmitter()
  const early = []
  let listening = false
  const original = sock.on.bind(sock)
  sock.writes = []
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
    sock.writes.push(String(text))
    const id = String(text).split(" ")[0]
    const command = String(text).slice(id.length + 1).replace(/\r\n$/, "")
    const reply = replyFor(command, id)
    if (reply) sock.emitData(reply)
  }
  sock.end = vi.fn()
  return sock
}

function fetchReply(id, header, structure, body) {
  return `* 1 FETCH (BODY[HEADER] {${Buffer.byteLength(header)}}\r\n${header} BODYSTRUCTURE ${structure} BODY[1] {${Buffer.byteLength(body)}}\r\n${body})\r\n${id} OK\r\n`
}

const header = ["Date: Tue, 09 Dec 2026 22:36:00 +0000", "Subject: Hallo", "From: Verein <verein@example.test>", "To: ada@example.test", "Cc: kasse@example.test", "Message-ID: <m@example.test>", "", ""].join("\r\n")
const structure = '(("TEXT" "PLAIN" ("CHARSET" "UTF-8") NIL NIL "QUOTED-PRINTABLE" 11 1)("APPLICATION" "PDF" ("NAME" "beleg.pdf") NIL NIL "BASE64" 4) "MIXED")'

function liveReplies({ search, logout = "OK", sent = true, skip = new Set(), subjects = new Map() } = {}) {
  return (command, id) => {
    if (command.startsWith("LOGIN")) return `${id} OK\r\n`
    if (command.startsWith("LIST")) {
      const line = sent ? '* LIST (\\Sent) "/" "[Gmail]/Sent Mail"\r\n' : '* LIST () "/" "INBOX"\r\n'
      return `${line}${id} OK\r\n`
    }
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
      const parts = ["* FLAGS (\\Seen)\r\n", "* 1 FETCH (FLAGS (\\Seen))\r\n"]
      for (let seq = from; seq <= to; seq += 1) {
        const uid = uids[seq - 1]
        if (!uid || skip.has(uid)) continue
        const when = dated.get(uid) ?? "Tue, 09 Dec 2026 22:36:00 +0000"
        const body = uid === 5 ? "Siehe\r\n)\r\n" : "Text"
        const subject = subjects.get(uid) ?? `Mail ${uid}`
        const head = [`Date: ${when}`, `Subject: ${subject}`, "From: Verein", "To: ada@example.test", "", ""].join("\r\n")
        parts.push(`* ${uid} FETCH (UID ${uid} BODY[HEADER] {${Buffer.byteLength(head)}}\r\n${head} BODYSTRUCTURE ${structure} BODY[1] {${Buffer.byteLength(body)}}\r\n${body})\r\n`)
      }
      return `${parts.join("")}${id} OK\r\n`
    }
    if (command.startsWith("LOGOUT")) return `${id} ${logout} bye\r\n`
    return `${id} OK\r\n`
  }
}

function replies({ logout = "OK", search = "4 5 6", flagged = true } = {}) {
  return (command, id) => {
    if (command.startsWith("LOGIN")) return `${id} OK\r\n`
    if (command.startsWith("LIST")) {
      const line = flagged ? '* LIST (\\Sent) "/" "[Gmail]/Sent Mail"\r\n' : '* LIST () "/" "INBOX"\r\n'
      return `${line}${id} OK\r\n`
    }
    if (command.startsWith("SELECT")) return `${id} OK\r\n`
    if (command.startsWith("UID SEARCH")) return `* SEARCH ${search}\r\n${id} OK\r\n`
    if (command.startsWith("UID FETCH 5")) return fetchReply(id, header, structure, "Gr=C3=BC=C3=9Fe")
    if (command.startsWith("UID FETCH 6")) return `* 1 EXPUNGE\r\n${id} OK\r\n`
    if (command.startsWith("LOGOUT")) return `${id} ${logout} bye\r\n`
    return `${id} OK\r\n`
  }
}

describe("imap session", () => {
  it("collects literals, errors and commands", async () => {
    const sock = socket()
    const session = createImapSession(sock)
    sock.emit("data", "* OK {4}\r\n")
    sock.emit("data", "ab")
    sock.emit("data", "cd rest\r\n")
    expect(await session.line()).toBe("* OK {4}\r\nabcd rest")
    sock.emit("data", "* ZERO {0}\r\nrest\r\n")
    expect(await session.line()).toBe("* ZERO {0}\r\nrest")

    const waiting = session.line()
    sock.emit("data", Buffer.from("* OK ready\r\n"))
    expect(await waiting).toBe("* OK ready")

    const ended = socket()
    const endedSession = createImapSession(ended)
    ended.emit("data", "* OK queued\r\n")
    ended.emit("end")
    expect(await endedSession.line()).toBe("* OK queued")
    await expect(endedSession.line()).rejects.toThrow("Verbindung beendet")

    const failed = socket()
    const failedSession = createImapSession(failed)
    const pending = failedSession.line()
    failed.emit("error", new Error("reset"))
    await expect(pending).rejects.toThrow("reset")
    failed.emit("end")
    await expect(failedSession.line()).rejects.toThrow("reset")

    const commandSock = socket()
    const writes = []
    commandSock.write = (text) => writes.push(String(text))
    const commands = createImapSession(commandSock)
    const ok = commands.command("NOOP")
    const okId = writes[0].split(" ")[0]
    commandSock.emit("data", `* SEARCH 3\r\n${okId} OK done\r\n`)
    expect(await ok).toEqual(["* SEARCH 3"])
    const bad = commands.command("NOPE")
    const badId = writes[1].split(" ")[0]
    commandSock.emit("data", `${badId} NO nope\r\n`)
    await expect(bad).rejects.toThrow("NO")
  })

  it("pulls new sent messages and ignores a failed logout", async () => {
    const empty = scripted(() => "")
    empty.emitData("\r\n")
    await expect(pullSent(createImapSession(empty), "user", "secret", null)).rejects.toThrow("IMAP-Begrüßung")

    const bye = scripted(() => "")
    bye.emitData("* BYE\r\n")
    await expect(pullSent(createImapSession(bye), "user", "secret")).rejects.toThrow("IMAP-Begrüßung")

    const inbox = scripted(replies({ flagged: false }))
    inbox.emitData("* OK ready\r\n")
    await expect(pullSent(createImapSession(inbox), "user", "secret", undefined)).rejects.toThrow("Gesendet-Ordner")

    const sock = scripted(replies())
    sock.emitData("* OK ready\r\n")
    const messages = await pullSent(createImapSession(sock), 'a"b', "c\\d", new Set([4]))
    expect(messages).toHaveLength(1)
    expect(messages[0].subject).toBe("Hallo")
    expect(messages[0].body).toBe("Grüße")
    expect(messages[0].copyTo).toBe("kasse@example.test")
    expect(messages[0].attachments).toEqual(["beleg.pdf"])
    expect(messages[0].sentAt).toBe("2026-12-09T22:36:00.000Z")
    expect(sock.writes[0]).toContain('LOGIN "a\\"b" "c\\\\d"')

    const logout = scripted(replies({ logout: "NO", search: "5" }))
    logout.emitData("* OK ready\r\n")
    const kept = await pullSent(createImapSession(logout), "user", "secret", new Set())
    expect(kept).toHaveLength(1)
  })

  it("opens a tls socket", async () => {
    const opened = []
    vi.spyOn(tls, "connect").mockImplementation((options, done) => {
      const sock = new EventEmitter()
      opened.push({ options, sock, done })
      return sock
    })
    process.env.MAIL_IMAP_PORT = "1993"
    const pending = openImap("imap.example.test")
    expect(opened[0].options).toMatchObject({ host: "imap.example.test", port: 1993, servername: "imap.example.test" })
    opened[0].done()
    await expect(pending).resolves.toBe(opened[0].sock)

    delete process.env.MAIL_IMAP_PORT
    const failing = openImap("imap.example.test")
    expect(opened[1].options.port).toBe(993)
    opened[1].sock.emit("error", new Error("tls"))
    await expect(failing).rejects.toThrow("tls")
  })
})

describe("sent mail storage", () => {
  it("lists stored rows and survives a database error", async () => {
    globalThis.__pg.query.mockResolvedValue({
      rows: [
        { id: 1, sent_at: "2026-12-09T22:36:00.000Z", subject: null, sender: null, recipient: null, copy_to: null, body: null, attachments: null },
        { id: 2, sent_at: null, subject: "Hi", sender: "a", recipient: "b", copy_to: "", body: "Siehe (Hinweis)\n)", attachments: '["","beleg.pdf"]' },
        { id: 3, sent_at: null, subject: "", sender: "", recipient: "", copy_to: "", body: "", attachments: ["", "direkt.pdf"] },
        { id: 4, sent_at: null, subject: "", sender: "", recipient: "", copy_to: "", body: "", attachments: '{"a":1}' },
        { id: 5, sent_at: null, subject: "", sender: "", recipient: "", copy_to: "", body: "", attachments: "nope" },
      ],
      rowCount: 5,
    })
    const listed = await listSentMails()
    expect(globalThis.__pg.query.mock.calls.at(-1)[1]).toEqual([11, JOIN_FAILURE_MAIL_SUBJECT])
    expect(String(globalThis.__pg.query.mock.calls.at(-1)[0])).toContain("LIKE $2 || ';%'")
    expect(listed.more).toBe(false)
    const rows = listed.mails
    expect(rows[0].sentAt).toMatch(/09\.12\.2026/)
    expect(rows[0].sentAt).toMatch(/23:36/)
    expect(rows[0].subject).toBe("")
    expect(rows[0].attachments).toEqual([])
    expect(rows[1].attachments).toEqual(["beleg.pdf"])
    expect(rows[2].attachments).toEqual(["direkt.pdf"])
    expect(rows[3].attachments).toEqual([])
    expect(rows[4].attachments).toEqual([])
    expect(rows[1].body).toBe("Siehe (Hinweis)")

    const many = Array.from({ length: 11 }, (_, index) => ({
      id: index + 1,
      sent_at: null,
      subject: `Mail ${index + 1}`,
      sender: "",
      recipient: "",
      copy_to: "",
      body: "",
      attachments: "[]",
    }))
    globalThis.__pg.query.mockResolvedValueOnce({ rows: many, rowCount: 11 })
    const page = await listSentMails(10)
    expect(page.more).toBe(true)
    expect(page.mails).toHaveLength(10)
    expect(page.mails[0].subject).toBe("Mail 1")

    globalThis.__pg.query.mockResolvedValue({ rows: [], rowCount: 0 })
    expect((await listSentMails(25)).more).toBe(false)
    expect(globalThis.__pg.query.mock.calls.at(-1)[1]).toEqual([26, JOIN_FAILURE_MAIL_SUBJECT])
    await listSentMails(3)
    expect(globalThis.__pg.query.mock.calls.at(-1)[1]).toEqual([6, JOIN_FAILURE_MAIL_SUBJECT])
    await listSentMails(10.5)
    expect(globalThis.__pg.query.mock.calls.at(-1)[1]).toEqual([6, JOIN_FAILURE_MAIL_SUBJECT])
    await listSentMails("nein")
    expect(globalThis.__pg.query.mock.calls.at(-1)[1]).toEqual([6, JOIN_FAILURE_MAIL_SUBJECT])
    await listSentMails(1000)
    expect(globalThis.__pg.query.mock.calls.at(-1)[1]).toEqual([1001, JOIN_FAILURE_MAIL_SUBJECT])
    await listSentMails(1001)
    expect(globalThis.__pg.query.mock.calls.at(-1)[1]).toEqual([1001, JOIN_FAILURE_MAIL_SUBJECT])

    globalThis.__pg.query.mockRejectedValueOnce(new Error("db"))
    expect(await listSentMails()).toEqual({ mails: [], more: false })
  })

  it("stores new mail after a send and reports a failed fetch", async () => {
    expect(await syncSentMailbox()).toEqual({ stored: 0, error: "konfiguration" })
    process.env.MAIL_USER = "mailer"
    expect(await syncSentMailbox()).toEqual({ stored: 0, error: "konfiguration" })
    process.env.MAIL_PASSWORD = "secret"
    expect(await syncSentMailbox()).toEqual({ stored: 0, error: "konfiguration" })

    process.env.MAIL_IMAP_HOST = "imap.example.test"
    const inserted = []
    globalThis.__pg.query.mockImplementation(async (sql, params) => {
      const text = String(sql)
      if (text.includes("SELECT uid")) return { rows: [{ uid: 4 }], rowCount: 1 }
      if (text.includes("INSERT INTO sent_mails")) {
        inserted.push(params)
        return { rows: [], rowCount: 1 }
      }
      return { rows: [], rowCount: 0 }
    })
    let active
    const opened = await syncSentMailbox(async () => {
      active = scripted(replies())
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(opened).toEqual({ stored: 1, error: "" })
    expect(inserted[0][1]).toBe(5)
    expect(inserted[0][4]).toBe("Hallo")
    expect(inserted[0][9]).toBe('["beleg.pdf"]')
    expect(inserted[0][10]).toBe(false)
    expect(globalThis.__next.revalidated).toContain("/emails")
    expect(active.end).toHaveBeenCalled()

    globalThis.__next.revalidated.length = 0
    const quiet = await syncSentMailbox(async () => {
      active = scripted(replies({ search: "4" }))
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(quiet).toEqual({ stored: 0, error: "" })
    expect(globalThis.__next.revalidated).not.toContain("/emails")

    const refused = await syncSentMailbox(async () => {
      throw new Error("tcp")
    })
    expect(refused).toEqual({ stored: 0, error: "abruf" })

    const dropped = await syncSentMailbox(async () => {
      active = scripted(() => "")
      active.emitData("* BYE\r\n")
      return active
    })
    expect(dropped.error).toBe("abruf")
    expect(active.end).toHaveBeenCalled()

    globalThis.__pg.query.mockRejectedValue(new Error("db"))
    const broken = await syncSentMailbox(async () => {
      active = scripted(() => "")
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(broken.error).toBe("abruf")
    expect(active.end).toHaveBeenCalled()

    globalThis.__pg.query.mockImplementation(async (sql, params) => {
      if (String(sql).includes("INSERT INTO sent_mails")) {
        inserted.push(params)
        return { rows: [], rowCount: 1 }
      }
      return { rows: [], rowCount: 0 }
    })
    const direct = await syncSentMailbox(async () => {
      active = scripted(replies({ search: "5" }))
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(direct.stored).toBe(1)
    expect(direct.error).toBe("")

    inserted.length = 0
    const failHeader = [
      "Date: Tue, 09 Dec 2026 22:36:00 +0000",
      `Subject: ${JOIN_FAILURE_MAIL_SUBJECT}`,
      "From: Verein <verein@example.test>",
      "To: ada@example.test",
      "Message-ID: <fail@example.test>",
      "",
      "",
    ].join("\r\n")
    globalThis.__pg.query.mockImplementation(async (sql, params) => {
      const text = String(sql)
      if (text.includes("SELECT uid")) return { rows: [], rowCount: 0 }
      if (text.includes("INSERT INTO sent_mails")) {
        inserted.push(params)
        return { rows: [], rowCount: 1 }
      }
      return { rows: [], rowCount: 0 }
    })
    const hiddenNotice = await syncSentMailbox(async () => {
      active = scripted((command, id) => {
        if (command.startsWith("LOGIN")) return `${id} OK\r\n`
        if (command.startsWith("LIST")) return `* LIST (\\Sent) "/" "[Gmail]/Sent Mail"\r\n${id} OK\r\n`
        if (command.startsWith("SELECT")) return `${id} OK\r\n`
        if (command.startsWith("UID SEARCH")) return `* SEARCH 12\r\n${id} OK\r\n`
        if (command.startsWith("UID FETCH 12")) return fetchReply(id, failHeader, structure, "Hinweis")
        if (command.startsWith("LOGOUT")) return `${id} OK bye\r\n`
        return `${id} OK\r\n`
      })
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(hiddenNotice).toEqual({ stored: 1, error: "" })
    expect(inserted[0][4]).toBe(JOIN_FAILURE_MAIL_SUBJECT)
    expect(inserted[0][10]).toBe(true)
  })
})

describe("sent mailbox reading", () => {
  it("lists the newest messages from the sent folder", async () => {
    process.env.MAIL_USER = "mailer"
    process.env.MAIL_PASSWORD = "secret"
    process.env.MAIL_IMAP_HOST = "imap.example.test"
    const listed = await readSentMailbox(10, async () => {
      const sock = scripted(liveReplies({ search: "5 6 7 8 9", skip: new Set([6]) }))
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(listed.error).toBe("")
    expect(listed.more).toBe(false)
    expect(listed.mails.map((mail) => mail.subject)).toEqual(["Mail 7", "Mail 8", "Mail 5", "Mail 9"])
    expect(listed.mails[2].body).toBe("Siehe")
    expect(listed.mails[0].sentAt).toMatch(/10\.12\.2026/)
    expect(listed.mails[0].sentAt).toMatch(/11:00/)
    expect(listed.mails[3].sentAt).toBe("")
    expect(listed.mails[0].attachments).toEqual(["beleg.pdf"])

    const many = await readSentMailbox(3, async () => {
      const sock = scripted(liveReplies({ search: "1 2 3 4 5 6 7 8 9 10 11" }))
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(many.more).toBe(true)
    expect(many.mails).toHaveLength(5)
    expect(many.mails.map((mail) => mail.id)).not.toContain(1)

    const quiet = await readSentMailbox(1001, async () => {
      const sock = scripted(liveReplies({ search: "5", logout: "NO" }))
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(quiet.more).toBe(false)
    expect(quiet.mails).toHaveLength(1)
    expect(quiet.mails[0].sender).toBe("Verein")

    const none = await readSentMailbox(5, async () => {
      const sock = scripted(liveReplies({ search: "" }))
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(none).toEqual({ mails: [], more: false, error: "" })
  })

  it("reports a missing configuration and a failed fetch", async () => {
    expect(await readSentMailbox()).toEqual({ mails: [], more: false, error: "konfiguration" })
    process.env.MAIL_USER = "mailer"
    expect(await readSentMailbox()).toEqual({ mails: [], more: false, error: "konfiguration" })
    process.env.MAIL_PASSWORD = "secret"
    expect(await readSentMailbox()).toEqual({ mails: [], more: false, error: "konfiguration" })

    process.env.MAIL_IMAP_HOST = "imap.example.test"
    expect(await readSentMailbox(10, async () => {
      throw new Error("tcp")
    })).toEqual({ mails: [], more: false, error: "abruf" })

    const bye = await readSentMailbox(10, async () => {
      const sock = scripted(() => "")
      sock.emitData("* BYE\r\n")
      return sock
    })
    expect(bye.error).toBe("abruf")

    const inbox = await readSentMailbox(10, async () => {
      const sock = scripted(liveReplies({ search: "", sent: false }))
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(inbox.error).toBe("abruf")

    const direct = await readSentMailbox(10, async () => {
      const sock = scripted(liveReplies({ search: "5" }))
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(direct.error).toBe("")
    expect(direct.mails).toHaveLength(1)
  })

  it("hides join-failure self-notices from the sent folder list", async () => {
    process.env.MAIL_USER = "mailer"
    process.env.MAIL_PASSWORD = "secret"
    process.env.MAIL_IMAP_HOST = "imap.example.test"
    const listed = await readSentMailbox(5, async () => {
      const sock = scripted(
        liveReplies({
          search: "5 6 7 8 9",
          subjects: new Map([
            [7, JOIN_FAILURE_MAIL_SUBJECT],
            [8, `${JOIN_FAILURE_MAIL_SUBJECT}; Ada Zed`],
          ]),
        })
      )
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(listed.error).toBe("")
    expect(listed.mails.map((mail) => mail.id)).toEqual([6, 5, 9])
    expect(listed.mails.map((mail) => mail.subject)).toEqual(["Mail 6", "Mail 5", "Mail 9"])
  })
})

function deleteReplies({ expunge = "OK", logout = "OK", sent = true, plainExpunge = "OK" } = {}) {
  return (command, id) => {
    if (command.startsWith("LOGIN")) return `${id} OK\r\n`
    if (command.startsWith("LIST")) {
      const line = sent ? '* LIST (\\Sent) "/" "[Gmail]/Sent Mail"\r\n' : '* LIST () "/" "INBOX"\r\n'
      return `${line}${id} OK\r\n`
    }
    if (command.startsWith("UID STORE")) return `${id} OK\r\n`
    if (command.startsWith("UID EXPUNGE")) return `${id} ${expunge} expunge\r\n`
    if (command.startsWith("EXPUNGE")) return `${id} ${plainExpunge} expunge\r\n`
    if (command.startsWith("LOGOUT")) return `${id} ${logout} bye\r\n`
    if (command.startsWith("SELECT")) return `${id} OK\r\n`
    return `${id} OK\r\n`
  }
}

function purgeReplies({ search = "12 13", store = "OK", expunge = "OK", logout = "OK", sent = true } = {}) {
  return (command, id) => {
    if (command.startsWith("LOGIN")) return `${id} OK\r\n`
    if (command.startsWith("LIST")) {
      const line = sent ? '* LIST (\\Sent) "/" "[Gmail]/Sent Mail"\r\n' : '* LIST () "/" "INBOX"\r\n'
      return `${line}${id} OK\r\n`
    }
    if (command.startsWith("SELECT")) return `${id} OK\r\n`
    if (command.startsWith("UID SEARCH")) return `* SEARCH ${search}\r\n${id} OK\r\n`
    if (command.startsWith("UID STORE")) return `${id} ${store} store\r\n`
    if (command.startsWith("EXPUNGE")) return `${id} ${expunge} expunge\r\n`
    if (command.startsWith("LOGOUT")) return `${id} ${logout} bye\r\n`
    return `${id} OK\r\n`
  }
}

describe("sent subject purge", () => {
  it("finds and deletes matching sent subjects", async () => {
    expect(await findSentSubjectsMatching("")).toEqual({ subjects: [], error: "" })
    expect(await findSentSubjectsMatching("  ")).toEqual({ subjects: [], error: "" })
    expect(await purgeSentMailsBySubject("")).toEqual({ deleted: 0, error: "" })
    expect(await purgeSentMailsBySubject("Weihnachten")).toEqual({ deleted: 0, error: "konfiguration" })

    process.env.MAIL_USER = "mailer"
    process.env.MAIL_PASSWORD = "secret"
    process.env.MAIL_IMAP_HOST = "imap.example.test"

    const found = await findSentSubjectsMatching("weihnacht", 20, async () => {
      const sock = scripted(
        liveReplies({
          search: "5 6 7",
          subjects: new Map([
            [5, "Weihnachtsgrüße"],
            [6, "Hallo"],
            [7, "Frohe Weihnachten"],
          ]),
        })
      )
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(found.error).toBe("")
    expect(found.subjects).toEqual(
      expect.arrayContaining([
        { subject: "Weihnachtsgrüße", count: 1 },
        { subject: "Frohe Weihnachten", count: 1 },
      ])
    )
    expect(found.subjects).toHaveLength(2)

    const emptySearch = await purgeSentMailsBySubject("Weihnachtsgrüße", async () => {
      const sock = scripted(purgeReplies({ search: "" }))
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(emptySearch).toEqual({ deleted: 0, error: "" })

    const purged = await purgeSentMailsBySubject("Weihnachtsgrüße", async () => {
      const sock = scripted(purgeReplies({ search: "12 13", logout: "NO" }))
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(purged).toEqual({ deleted: 2, error: "" })
    expect(globalThis.__next.revalidated).toContain("/emails")

    let calls = 0
    const matched = await purgeSentMailsMatching("weihnacht", async () => {
      calls += 1
      if (calls === 1) {
        const sock = scripted(
          liveReplies({
            search: "5 6",
            subjects: new Map([
              [5, "Weihnachtsgrüße"],
              [6, "Andere"],
            ]),
          })
        )
        sock.emitData("* OK ready\r\n")
        return sock
      }
      const sock = scripted(purgeReplies({ search: "9", expunge: "NO" }))
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(matched.error).toBe("")
    expect(matched.deleted).toBe(1)
    expect(matched.subjects).toEqual([{ subject: "Weihnachtsgrüße", deleted: 1, error: "" }])
  })

  it("reports configuration and imap failures for subject purge", async () => {
    process.env.MAIL_USER = "mailer"
    process.env.MAIL_PASSWORD = "secret"
    process.env.MAIL_IMAP_HOST = "imap.example.test"

    expect(await findSentSubjectsMatching("x", 10, async () => {
      throw new Error("tcp")
    })).toEqual({ subjects: [], error: "abruf" })

    expect(await purgeSentMailsMatching("x", async () => {
      throw new Error("tcp")
    })).toEqual({ deleted: 0, subjects: [], error: "abruf" })

    const bye = await purgeSentMailsBySubject("Thema", async () => {
      const sock = scripted(() => "")
      sock.emitData("* BYE\r\n")
      return sock
    })
    expect(bye).toEqual({ deleted: 0, error: "loeschen" })

    const missing = await purgeSentMailsBySubject("Thema", async () => {
      const sock = scripted(purgeReplies({ sent: false }))
      sock.emitData("* OK ready\r\n")
      return sock
    })
    expect(missing).toEqual({ deleted: 0, error: "loeschen" })

    let calls = 0
    const midFail = await purgeSentMailsMatching("weihnacht", async () => {
      calls += 1
      if (calls === 1) {
        const sock = scripted(
          liveReplies({
            search: "5 6",
            subjects: new Map([
              [5, "Weihnachtsgrüße"],
              [6, "Noch Weihnachten"],
            ]),
          })
        )
        sock.emitData("* OK ready\r\n")
        return sock
      }
      if (calls === 2) {
        const sock = scripted(purgeReplies({ search: "1" }))
        sock.emitData("* OK ready\r\n")
        return sock
      }
      const sock = scripted(() => "")
      sock.emitData("* BYE\r\n")
      return sock
    })
    expect(midFail.error).toBe("loeschen")
    expect(midFail.deleted).toBe(1)
    expect(midFail.subjects).toHaveLength(2)
  })
})

describe("imap deletion", () => {
  it("rejects a bad target and a missing configuration", async () => {
    expect(await deleteImapMessage("archiv", 4)).toEqual({ ok: false, error: "ungueltig" })
    expect(await deleteImapMessage("sent", 0)).toEqual({ ok: false, error: "ungueltig" })
    expect(await deleteImapMessage("inbox", 1.5)).toEqual({ ok: false, error: "ungueltig" })
    expect(await deleteImapMessage("sent", "nein")).toEqual({ ok: false, error: "ungueltig" })
    expect(await deleteImapMessage("inbox", 4)).toEqual({ ok: false, error: "konfiguration" })
    process.env.MAIL_USER = "mailer"
    expect(await deleteImapMessage("inbox", 4)).toEqual({ ok: false, error: "konfiguration" })
    process.env.MAIL_PASSWORD = "secret"
    expect(await deleteImapMessage("inbox", 4)).toEqual({ ok: false, error: "konfiguration" })
  })

  it("deletes one message and falls back when the server cannot expunge a single uid", async () => {
    process.env.MAIL_USER = "mailer"
    process.env.MAIL_PASSWORD = "secret"
    process.env.MAIL_IMAP_HOST = "imap.example.test"
    const updates = []
    globalThis.__pg.query.mockImplementation(async (sql, params) => {
      if (String(sql).includes("UPDATE sent_mails")) updates.push(params)
      return { rows: [], rowCount: 1 }
    })
    let active
    const removed = await deleteImapMessage("sent", 5, async () => {
      active = scripted(deleteReplies({ logout: "NO" }))
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(removed).toEqual({ ok: true, error: "" })
    expect(updates).toEqual([["[Gmail]/Sent Mail", 5]])
    expect(active.writes.some((line) => line.includes("UID STORE 5"))).toBe(true)
    expect(active.writes.some((line) => line.includes("UID EXPUNGE 5"))).toBe(true)
    expect(active.writes.some((line) => line.includes(" EXPUNGE\r\n") && !line.includes("UID EXPUNGE"))).toBe(false)
    expect(active.end).toHaveBeenCalled()

    const fallback = await deleteImapMessage("sent", 5, async () => {
      active = scripted(deleteReplies({ expunge: "NO" }))
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(fallback).toEqual({ ok: true, error: "" })
    expect(active.writes.some((line) => line.includes(" EXPUNGE\r\n") && !line.includes("UID EXPUNGE"))).toBe(true)

    const stuck = await deleteImapMessage("inbox", 5, async () => {
      active = scripted(deleteReplies({ expunge: "NO", plainExpunge: "NO" }))
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(stuck).toEqual({ ok: false, error: "loeschen" })

    updates.length = 0
    const inbox = await deleteImapMessage("inbox", 8, async () => {
      active = scripted(deleteReplies())
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(inbox).toEqual({ ok: true, error: "" })
    expect(updates).toEqual([])

    globalThis.__pg.query.mockRejectedValueOnce(new Error("db"))
    const kept = await deleteImapMessage("sent", 5, async () => {
      active = scripted(deleteReplies())
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(kept).toEqual({ ok: true, error: "" })
  })

  it("reports a failed connection and a missing sent folder", async () => {
    process.env.MAIL_USER = "mailer"
    process.env.MAIL_PASSWORD = "secret"
    process.env.MAIL_IMAP_HOST = "imap.example.test"
    expect(await deleteImapMessage("sent", 5, async () => {
      throw new Error("tcp")
    })).toEqual({ ok: false, error: "loeschen" })

    let active
    const bye = await deleteImapMessage("sent", 5, async () => {
      active = scripted(() => "")
      active.emitData("* BYE\r\n")
      return active
    })
    expect(bye).toEqual({ ok: false, error: "loeschen" })
    expect(active.end).toHaveBeenCalled()

    const missing = await deleteImapMessage("sent", 5, async () => {
      active = scripted(deleteReplies({ sent: false }))
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(missing).toEqual({ ok: false, error: "loeschen" })

    const direct = await deleteImapMessage("inbox", 5, async () => {
      active = scripted(deleteReplies())
      active.emitData("* OK ready\r\n")
      return active
    })
    expect(direct).toEqual({ ok: true, error: "" })
  })
})
