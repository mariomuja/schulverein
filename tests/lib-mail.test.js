import { EventEmitter } from "events"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import net from "net"
import tls from "tls"
import { logMail } from "../lib/db.js"
import { sendComposedMail, sendPlainMail, sendPlainMails } from "../lib/mail.mjs"
import { syncSentMailbox } from "../lib/sent-mail.mjs"

vi.mock("../lib/sent-mail.mjs", () => ({
  syncSentMailbox: vi.fn(async () => ({ stored: 0, error: "" })),
}))

class FakeSocket extends EventEmitter {
  constructor(queue) {
    super()
    this.queue = queue
  }
  write(data, encoding, callback) {
    const done = typeof encoding === "function" ? encoding : callback
    const text = Buffer.isBuffer(data) ? data.toString("utf8") : String(data)
    if (text.startsWith("From:") && this.queue.writeError) {
      const error = this.queue.writeError
      this.queue.writeError = null
      done?.(error)
      return true
    }
    if (this.queue.errorCommand && text.startsWith(this.queue.errorCommand)) {
      done?.()
      this.emit("error", new Error("reset"))
      return true
    }
    this.queue.writes = this.queue.writes ?? []
    this.queue.writes.push(text)
    done?.()
    if (text.startsWith("From:") && this.queue.holdData) return true
    this.flush()
    return true
  }
  on(event, fn) {
    if (event === "data" && this.queue.repeatData) {
      return super.on(event, (chunk) => {
        fn(chunk)
        fn(chunk)
      })
    }
    return super.on(event, fn)
  }
  flush() {
    const line = this.queue.lines.shift()
    if (line == null) return
    this.emit("data", Buffer.from(line.endsWith("\n") ? line : `${line}\r\n`))
    if (line.length >= 4 && line[3] === "-") setTimeout(() => this.flush(), 0)
  }
  destroy() {
    this.destroyed = true
  }
}

function useMail(port = 587) {
  process.env.MAIL_HOST = "smtp.example.test"
  process.env.MAIL_USER = "mailer"
  process.env.MAIL_PASSWORD = "secret"
  process.env.MAIL_FROM = "mailer@example.test"
  process.env.MAIL_PORT = String(port)
}

function script(lines, port = 587, options = {}) {
  const rounds = options.rounds ?? [lines]
  let opened = 0
  let active = null
  const connect = (eventName, greet, queue) => {
    const socket = new FakeSocket(queue)
    if (!queue.silent) {
      setTimeout(() => {
        socket.emit(eventName)
        if (greet) setTimeout(() => socket.flush(), 0)
      }, 0)
    }
    return socket
  }
  const open = (eventName, greet) => {
    active = {
      writeError: null,
      ...options,
      lines: [...rounds[Math.min(opened, rounds.length - 1)]],
    }
    opened += 1
    return connect(eventName, greet, active)
  }
  vi.spyOn(net, "connect").mockImplementation(() => open("connect", true))
  vi.spyOn(tls, "connect").mockImplementation((tlsOptions) => {
    if (tlsOptions.socket && (options.upgradeError || options.upgradeSilent)) {
      const socket = new FakeSocket(active)
      if (options.upgradeError) setTimeout(() => socket.emit("error", { code: "EPIPE" }), 0)
      return socket
    }
    if (tlsOptions.socket) return connect("secureConnect", false, active)
    return open("secureConnect", true)
  })
  useMail(port)
  return {
    get opened() { return opened },
    get writes() { return active?.writes ?? [] },
  }
}

const handshake = ["220 ready", "250 hello", "220 tls", "250 hello", "334 user", "334 pass", "235 ok"]

afterEach(() => {
  vi.restoreAllMocks()
})

beforeEach(() => {
  delete process.env.MAIL_HOST
  delete process.env.MAIL_USER
  delete process.env.MAIL_PASSWORD
  delete process.env.MAIL_FROM
  delete process.env.MAIL_PORT
  delete process.env.MAIL_REPLY_TIMEOUT_MS
  delete process.env.MAIL_CONNECT_TIMEOUT_MS
  delete process.env.MAIL_DATA_TIMEOUT_MS
  syncSentMailbox.mockReset()
  syncSentMailbox.mockResolvedValue({ stored: 0, error: "" })
})

function mailNotes() {
  return globalThis.__pg.query.mock.calls
    .filter((call) => String(call[0]).includes("INSERT INTO mail_log"))
    .map((call) => call[1])
}

function errorNotes() {
  return globalThis.__pg.query.mock.calls
    .filter((call) => String(call[0]).includes("INSERT INTO error_log"))
    .map((call) => call[1])
}

describe("smtp", () => {
  it("schickt keine zusammengesetzte mail ohne betreff oder text", async () => {
    const connect = vi.spyOn(net, "connect")
    expect(await sendComposedMail({ to: ["ada@example.de"], subject: " \n ", text: "Text" })).toBe(false)
    expect(await sendComposedMail({ to: ["ada@example.de"], subject: "Hallo", text: " \t\n" })).toBe(false)
    expect(await sendComposedMail({ to: ["ada@example.de"], subject: "", text: "" })).toBe(false)
    expect(await sendComposedMail({ to: [], subject: "Hallo", text: "Text" })).toBe(false)
    expect(connect).not.toHaveBeenCalled()
  })

  it("sendet ohne Server nichts", async () => {
    expect(await sendPlainMails(null)).toEqual([])
    expect(await sendPlainMails([{ to: "ada@example.de", subject: "Hi", text: "Text" }])).toEqual([false])
    expect(mailNotes().some((row) => row[1] === "konfiguration")).toBe(true)
    process.env.MAIL_HOST = "smtp.example.test"
    process.env.MAIL_USER = "mailer"
    process.env.MAIL_PASSWORD = "secret"
    process.env.MAIL_FROM = "keine-mail"
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
    expect(syncSentMailbox).not.toHaveBeenCalled()
  })

  it("stellt eine Mail mit Anhang zu", async () => {
    syncSentMailbox.mockRejectedValueOnce(new Error("imap"))
    script([...handshake, "250 from", "251 rcpt", "354 go", "250 queued", "500 quit"])
    const sent = await sendPlainMails([
      { to: "nein", subject: "Hi", text: "Text" },
      { to: "ada@example.de", subject: "", text: "Text" },
      { to: "ada@example.de", subject: "Hallo\n.Welt", text: ".Zeile\nweiter", attachment: { filename: "a\\b\".pdf", content: Buffer.from("pdf") } },
    ])
    expect(sent).toEqual([false, false, true])
    script([...handshake, "250 from", "250 rcpt", "354 go", "250 queued", "250 from", "250 rcpt", "354 go", "250 queued", "221 bye"])
    expect(await sendPlainMails([
      { to: null, subject: "Hi", text: "Text" },
      { to: "ada@example.de", subject: "Hi", text: "a\r\nb" },
      { to: "ada@example.de", subject: "Hi" },
      { to: "ada@example.de", subject: "Hi", text: "Text", attachment: { content: Buffer.from("pdf") } },
    ])).toEqual([false, true, false, true])
    expect(syncSentMailbox).toHaveBeenCalled()
  })

  it("nimmt eine abgelehnte Zustellung und setzt zurueck", async () => {
    process.env.MAIL_REPLY_TIMEOUT_MS = "0"
    script(["220 ready", "250-more", "250 hello", "220 tls", "250 hello", "334 user", "334 pass", "235 ok", "250 from", "250 rcpt", "354 go", "451 later", "250 reset", "221 bye"])
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
  })

  it("bricht bei einer falschen Begruessung ab", async () => {
    script(["220 ready", "500 no"])
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
    expect(errorNotes().some((row) => row[0] === "mail verbindung" && String(row[2]).includes("ehlo 500"))).toBe(true)
    expect(mailNotes().some((row) => row[1] === "verbindung" && row[2] === "ehlo" && row[3] === "500")).toBe(true)
    script(["nope"])
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
    expect(errorNotes().some((row) => String(row[2]).includes("greeting antwort"))).toBe(true)
  })

  it("beendet den Versand wenn die Ruecksetzung scheitert", async () => {
    script(["220 ready", "250 hello", "220 tls", "250 hello", "334 user", "334 pass", "235 ok", "500 from", "500 reset", "221 bye"])
    expect(await sendPlainMails([
      { to: "ada@example.de", subject: "Hi", text: "Text" },
      { to: "bea@example.de", subject: "Hi", text: "Text" },
    ])).toEqual([false, false])
  })

  it("meldet einen Verbindungsfehler und nutzt den direkten TLS-Port", async () => {
    vi.spyOn(net, "connect").mockImplementation(() => {
      const socket = new EventEmitter()
      socket.destroy = () => {}
      setTimeout(() => {
        const error = new Error("reset")
        error.code = "ECONNRESET"
        socket.emit("error", error)
      }, 0)
      return socket
    })
    useMail()
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)

    script(["220 ready", "250 hello", "334 user", "334 pass", "235 ok", "250 from", "250 rcpt", "354 go", "250 queued", "221 bye"], 465)
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(true)
    script([...handshake, "250 from", "250 rcpt", "354 go", "250 queued", "221 bye"])
    expect(await sendPlainMail({
      to: "ada@example.de",
      subject: "Hi",
      text: "Text",
      attachment: { filename: "\"\\", content: Buffer.from("pdf") },
    })).toBe(true)
  })

  it("beendet haengende Verbindungen und Schreibfehler", async () => {
    process.env.MAIL_CONNECT_TIMEOUT_MS = "20"
    script(["220 ready"], 587, { silent: true })
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
    script(["220 ready", "250 hello", "220 tls"], 587, { upgradeSilent: true })
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)

    process.env.MAIL_CONNECT_TIMEOUT_MS = "nope"
    script(["220 ready", "250 hello", "220 tls"], 587, { upgradeError: true })
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)

    process.env.MAIL_REPLY_TIMEOUT_MS = "20"
    script(["220 ready"])
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)

    process.env.MAIL_DATA_TIMEOUT_MS = "20"
    script([...handshake, "250 from", "250 rcpt", "354 go", "250 reset", "221 bye"], 587, { holdData: true })
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)

    script([...handshake, "250 from", "250 rcpt", "354 go", "250 reset", "221 bye"], 587, { writeError: new Error("write") })
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
    const codedWrite = new Error("")
    codedWrite.code = "EIO"
    script([...handshake, "250 from", "250 rcpt", "354 go", "250 reset", "221 bye"], 587, { writeError: codedWrite })
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)

    script([...handshake, "250 from", "250 rcpt", "354 go", "250 queued", "221 bye"], 587, { repeatData: true })
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text", purpose: "beitritt" })).toBe(true)
    expect(mailNotes().some((row) => row[0] === "beitritt" && row[1] === "angenommen" && row[3] === "250" && row[5] === "a***@example.de")).toBe(true)
    globalThis.__pg.query.mockRejectedValueOnce(new Error("db"))
    script([...handshake, "250 from", "250 rcpt", "354 go", "250 queued", "221 bye"])
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(true)
    script(["220 ready"], 587, { errorCommand: "EHLO" })
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
  })

  it("setzt die Kopie nur, wenn sie eine andere Adresse ist", async () => {
    const copied = script([...handshake, "250 from", "250 rcpt", "250 rcpt", "354 go", "250 queued", "221 bye"])
    expect(await sendPlainMail({
      to: "ada@example.de",
      cc: "schulverein@gymnasium-heidberg.de",
      subject: "Hi",
      text: "Text",
    })).toBe(true)
    const recipients = copied.writes.filter((line) => line.startsWith("RCPT TO:"))
    expect(recipients).toEqual(["RCPT TO:<ada@example.de>\r\n", "RCPT TO:<schulverein@gymnasium-heidberg.de>\r\n"])
    const copiedBody = copied.writes.find((line) => line.startsWith("From:"))
    expect(copiedBody).toContain('From: "Schulverein des Gymnasiums Heidberg e.V." <mailer@example.test>')
    expect(copiedBody).toContain("Content-Transfer-Encoding: quoted-printable")
    expect(copiedBody).toContain("Message-ID: <")
    expect(copiedBody).toContain("Cc: schulverein@gymnasium-heidberg.de")

    const same = script([...handshake, "250 from", "250 rcpt", "354 go", "250 queued", "221 bye"])
    expect(await sendPlainMail({ to: "ada@example.de", cc: "Ada@example.de", subject: "Hi", text: "Text" })).toBe(true)
    expect(same.writes.filter((line) => line.startsWith("RCPT TO:"))).toEqual(["RCPT TO:<ada@example.de>\r\n"])
    expect(same.writes.find((line) => line.startsWith("From:"))).not.toContain("Cc:")

    const skipped = script([...handshake, "250 from", "250 rcpt", "354 go", "250 queued", "221 bye"])
    expect(await sendPlainMail({ to: "ada@example.de", cc: "nein", subject: "Hi", text: "Text" })).toBe(true)
    expect(skipped.writes.filter((line) => line.startsWith("RCPT TO:"))).toHaveLength(1)
  })

  it("kodiert den Text so, dass die Signatur erhalten bleibt", async () => {
    const sent = script([...handshake, "250 from", "250 rcpt", "354 go", "250 queued", "221 bye"])
    const text = `Grüße= \nab cd\n${"A".repeat(90)}`
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text })).toBe(true)
    const body = sent.writes.find((line) => line.startsWith("From:"))
    expect(body).toContain("=C3=BC")
    expect(body).toContain("=3D")
    expect(body).toContain("=20")
    expect(body).toContain("ab cd")
    expect(body).toMatch(/A{10,}=\r\nA+/)
  })

  it("sendet Bestätigungsmails als multipart/alternative mit klickbarem HTML-Link", async () => {
    const sent = script([...handshake, "250 from", "250 rcpt", "354 go", "250 queued", "221 bye"])
    const url = "https://schulverein.vercel.app/beitritt/bestaetigen/token-abc"
    expect(await sendPlainMail({
      to: "ada@example.de",
      subject: "Mitgliedschaft bestätigen",
      text: `Bitte öffnen:\n${url}`,
      html: `<!DOCTYPE html><html><body><a href="${url}">${url}</a></body></html>`,
      purpose: "beitritt",
    })).toBe(true)
    const body = sent.writes.find((line) => line.startsWith("From:"))
    expect(body).toContain("multipart/alternative")
    expect(body).toContain("text/html; charset=UTF-8")
    expect(body).toContain("text/plain; charset=UTF-8")
    expect(body).toContain('<a href=3D"https://schulverein.vercel.app/beitri')
  })

  it("packt HTML und Anhang in multipart/mixed", async () => {
    const sent = script([...handshake, "250 from", "250 rcpt", "354 go", "250 queued", "221 bye"])
    expect(await sendPlainMail({
      to: "ada@example.de",
      subject: "Hi",
      text: "Text",
      html: "<p>Text</p>",
      attachment: { filename: "a.pdf", content: Buffer.from("pdf") },
    })).toBe(true)
    const body = sent.writes.find((line) => line.startsWith("From:"))
    expect(body).toContain("multipart/mixed")
    expect(body).toContain("multipart/alternative")
    expect(body).toContain("text/html; charset=UTF-8")
    expect(body).toContain('filename="a.pdf"')
  })

  it("holt eine voruebergehend abgelehnte Mail nach", async () => {
    script(["220 ready"], 587, {
      rounds: [
        [...handshake, "421 spaeter", "250 reset", "221 bye"],
        [...handshake, "250 from", "250 rcpt", "354 go", "250 2.0.0 OK", "221 bye"],
      ],
    })
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(true)
    expect(mailNotes().some((row) => row[1] === "abgelehnt" && row[3] === "421")).toBe(true)
    expect(mailNotes().some((row) => row[1] === "angenommen" && String(row[4]).includes("2.0.0 OK"))).toBe(true)
  })

  it("protokolliert auch leere und fehlgeschlagene Eintraege", async () => {
    await logMail(null)
    await logMail({ purpose: " \n ", outcome: "", stage: "", smtpCode: "", detail: "", recipientMask: "" })
    globalThis.__pg.query.mockRejectedValueOnce(new Error("db"))
    await expect(logMail({ purpose: "beitritt", outcome: "angenommen", stage: "data", smtpCode: "250", detail: "ok", recipientMask: "a***@example.de" })).resolves.toBeUndefined()
  })
})
