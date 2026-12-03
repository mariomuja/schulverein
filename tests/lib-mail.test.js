import { EventEmitter } from "events"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import net from "net"
import tls from "tls"
import { sendPlainMail, sendPlainMails } from "../lib/mail.mjs"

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
  const queue = { lines: [...lines], writeError: null, ...options }
  const connect = (eventName, greet) => {
    const socket = new FakeSocket(queue)
    if (!queue.silent) {
      setTimeout(() => {
        socket.emit(eventName)
        if (greet) setTimeout(() => socket.flush(), 0)
      }, 0)
    }
    return socket
  }
  vi.spyOn(net, "connect").mockImplementation(() => connect("connect", true))
  vi.spyOn(tls, "connect").mockImplementation((options) => {
    if (options.socket && (queue.upgradeError || queue.upgradeSilent)) {
      const socket = new FakeSocket(queue)
      if (queue.upgradeError) setTimeout(() => socket.emit("error", new Error("tls")), 0)
      return socket
    }
    return connect("secureConnect", !options.socket)
  })
  useMail(port)
  return queue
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
})

describe("smtp", () => {
  it("sendet ohne Server nichts", async () => {
    expect(await sendPlainMails([{ to: "ada@example.de", subject: "Hi", text: "Text" }])).toEqual([false])
    process.env.MAIL_HOST = "smtp.example.test"
    process.env.MAIL_USER = "mailer"
    process.env.MAIL_PASSWORD = "secret"
    process.env.MAIL_FROM = "keine-mail"
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
  })

  it("stellt eine Mail mit Anhang zu", async () => {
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
  })

  it("nimmt eine abgelehnte Zustellung und setzt zurueck", async () => {
    process.env.MAIL_REPLY_TIMEOUT_MS = "0"
    script(["220 ready", "250-more", "250 hello", "220 tls", "250 hello", "334 user", "334 pass", "235 ok", "250 from", "250 rcpt", "354 go", "451 later", "250 reset", "221 bye"])
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
  })

  it("bricht bei einer falschen Begruessung ab", async () => {
    script(["220 ready", "500 no"])
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
    script(["nope"])
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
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
      setTimeout(() => socket.emit("error", new Error("reset")), 0)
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

    script([...handshake, "250 from", "250 rcpt", "354 go", "250 queued", "221 bye"], 587, { repeatData: true })
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(true)
    script(["220 ready"], 587, { errorCommand: "EHLO" })
    expect(await sendPlainMail({ to: "ada@example.de", subject: "Hi", text: "Text" })).toBe(false)
  })
})
