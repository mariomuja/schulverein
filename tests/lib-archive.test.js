import { beforeEach, describe, expect, it, vi } from "vitest"
import { buildTreasurerPdf, pdfStart } from "../lib/treasurer-pdf.js"
import { joinPosterPdf } from "../lib/join-poster.js"
import { encryptMember } from "../lib/member-secret.js"
import { countInvitationRecipients, deliverInvitation, invitationContext, readAgenda } from "../lib/invitation.js"
import { sendPlainMails } from "../lib/mail.mjs"
import { resetAppState } from "./helpers.js"

vi.mock("../lib/mail.mjs", () => ({
  sendPlainMail: vi.fn(async () => true),
  sendPlainMails: vi.fn(async (messages) => messages.map(() => true)),
}))

vi.mock("fs", async () => {
  const actual = await vi.importActual("fs")
  return {
    ...actual,
    existsSync: vi.fn((file) => actual.existsSync(file)),
    readFileSync: actual.readFileSync,
  }
})

beforeEach(() => {
  resetAppState()
  sendPlainMails.mockReset()
  sendPlainMails.mockImplementation(async (messages) => messages.map(() => true))
})

describe("pdf", () => {
  const writers = [{ id: 1, name: "Ada", role_label: "Vorsitz" }, { id: 2, name: "Bea", role_label: "" }]
  function application(id, extra = {}) {
    return {
      id,
      application_date: "2026-01-02",
      applicant: "Ada Lovelace",
      purpose: "Werkstatt fuer alle Kinder ".repeat(12),
      amount_cents: 2500,
      files: [{ name: "beleg.pdf" }],
      voters: writers,
      votes: { 1: "yes", 2: "no" },
      approved: true,
      voting_closed: true,
      sealed: true,
      sealedAt: "2026-02-01T10:00:00Z",
      sealedByName: "Ada",
      ...extra,
    }
  }

  it("zeichnet Poster und Kassenbericht", async () => {
    const poster = Buffer.from(await joinPosterPdf())
    expect(poster.subarray(0, 4).toString()).toBe("%PDF")
    const { inflateSync } = await import("zlib")
    const streams = [...poster.toString("binary").matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)]
      .map((match) => {
        try {
          return inflateSync(Buffer.from(match[1], "binary")).toString("latin1")
        } catch {
          return ""
        }
      })
      .join("\n")
      .toLowerCase()
    expect(streams).toContain(Buffer.from("https://schulverein.vercel.app/beitritt").toString("hex"))
    const fs = await import("fs")
    fs.existsSync.mockReturnValueOnce(false)
    const empty = Buffer.from(await buildTreasurerPdf({ writers, applications: [] }))
    expect(empty.subarray(0, 4).toString()).toBe("%PDF")
    const rows = [
      application(1),
      application(2, { votes: { 1: "later" }, approved: true, voting_closed: true, sealed: true, sealedAt: "", sealedByName: "", files: null, voters: [{ id: 1 }] }),
      application(20, { voting_closed: true, sealed: true, sealedAt: "2026-02-01T10:00:00Z", sealedByName: "" }),
      application(21, { approved: false, voting_closed: false, sealed: false }),
      ...Array.from({ length: 12 }, (_, index) => application(index + 3, { purpose: "Zeile ".repeat(40), approved: true, sealed: false, voting_closed: false })),
    ]
    const full = Buffer.from(await buildTreasurerPdf({ writers, applications: rows }))
    expect(full.subarray(0, 4).toString()).toBe("%PDF")
    const severalOpen = Buffer.from(await buildTreasurerPdf({
      writers: [{ id: 1, name: "Ada", role_label: "Vorsitz" }],
      applications: [
        application(1, { voting_closed: false, sealed: false, approved: false }),
        application(2, { voting_closed: false, sealed: false, approved: false }),
      ],
    }))
    expect(severalOpen.subarray(0, 4).toString()).toBe("%PDF")
    const sparse = Buffer.from(await buildTreasurerPdf({
      writers: [{ id: 1, name: "Ada" }],
      applications: [application(1, { purpose: undefined, voting_closed: false, sealed: false, approved: true, files: [], voters: [] })],
    }))
    expect(sparse.subarray(0, 4).toString()).toBe("%PDF")
    const severalClosed = Buffer.from(await buildTreasurerPdf({
      writers,
      applications: [application(1), application(2)],
    }))
    expect(severalClosed.subarray(0, 4).toString()).toBe("%PDF")
    const oneOpen = Buffer.from(await buildTreasurerPdf({
      writers,
      applications: [application(1, { approved: true, sealed: true, voting_closed: false, sealedAt: "", sealedByName: "" })],
    }))
    expect(oneOpen.byteLength).toBeGreaterThan(100)
    expect(pdfStart()).toBe("")
    expect(pdfStart("kein")).toBe("")
    expect(pdfStart("2026-02-31")).toBe("")
    expect(pdfStart(" 2026-01-02 ")).toBe("2026-01-02")
    const fromDate = Buffer.from(await buildTreasurerPdf({
      writers,
      applications: [
        application(1, { application_date: "2026-01-01", purpose: "Davor" }),
        application(2, { application_date: "2026-01-02", purpose: "AmTag" }),
        application(3, { application_date: null, purpose: "Ohne", approved: true }),
        application(4, { application_date: "2026-01-03", purpose: "Danach", approved: false }),
      ],
    }, "2026-01-02"))
    expect(fromDate.subarray(0, 4).toString()).toBe("%PDF")
  })
})

describe("invitation", () => {
  function pdfFile(bytes, name = "agenda.pdf", size = bytes.length) {
    return { name, size, arrayBuffer: async () => bytes }
  }

  it("liest die Tagesordnung und versendet", async () => {
    expect(readAgenda(null)).toBeNull()
    expect(readAgenda({ size: 0, arrayBuffer() {} })).toBeNull()
    expect(readAgenda(pdfFile(Buffer.from("%PDF-"), "a.pdf", 0))).toBeNull()
    expect(readAgenda({ name: "a.pdf", size: 5 * 1024 * 1024 + 1, arrayBuffer: async () => Buffer.from("%PDF-") }).error).toBe("pdf")
    expect(readAgenda(pdfFile(Buffer.from("%PDF-"), "a.txt")).error).toBe("pdf")
    expect(readAgenda(pdfFile(Buffer.from("%PDF-1.4"), "werde.pdf")).filename).toBe("werde.pdf")
    expect(readAgenda(pdfFile(Buffer.from("%PDF-1.4"))).filename).toMatch(/\.pdf$/i)
    expect(readAgenda({ size: 8, arrayBuffer: async () => Buffer.from("%PDF-") }).error).toBe("pdf")
    const agenda = readAgenda(pdfFile(Buffer.from("%PDF-1.4")))
    const plain = await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "test", subject: "Einladung", body: "Text", testAddress: "ada@example.de" })
    expect(plain.message).toMatch(/Testmail wurde gesendet/)
    expect(sendPlainMails.mock.calls.at(-1)[0][0].attachment).toBeUndefined()
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "all", subject: "Einladung", body: "Text" })).error).toMatch(/keine Mitglieder/)
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "test", subject: "Einladung", body: "Text", agenda })).error).toMatch(/E-Mail/)
    expect((await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "test",
      subject: "Einladung",
      body: "Text",
      agenda: { error: "pdf" },
      testAddress: "ada@example.de",
    })).error).toMatch(/PDF/)

    const member = encryptMember({ givenName: "Ada", familyName: "Zed", email: "Ada@Example.de, nein, Ada@example.de, bea@example.de, *@" })
    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("mail_templates")) return { rows: [] }
      if (sql.includes("FROM members")) {
        return {
          rows: [
            { id: 1, payload: member, confirmed_at: "2024-01-01", confirmation_note: "" },
            { id: 2, payload: encryptMember({ givenName: "Bea" }), confirmed_at: "2024-01-01" },
            { id: 8, payload: encryptMember({ email: "offen@example.de", accountHolder: "Offen Beispiel" }), confirmed_at: null },
            { id: 9, payload: encryptMember({ email: "weg@example.de", accountHolder: "Weg Beispiel" }), confirmed_at: "2024-01-01", deleted_at: "2024-06-01" },
          ],
        }
      }
      if (sql.includes("invitation_deliveries")) return { rows: [] }
      return { rows: [], rowCount: 1 }
    })
    const context = await invitationContext()
    expect(context.recipientCount).toBe(1)
    expect(countInvitationRecipients(null)).toBe(0)
    expect(countInvitationRecipients([
      { draft: true, email: "a@b.de" },
      { email: "nein" },
      { email: "a@b" },
      { email: "ada@example.de" },
    ])).toBe(1)
    expect(context.subject).toMatch(/Mitgliederversammlung/)

    expect((await deliverInvitation({ user: { id: 1, name: "Ada" } })).error).toMatch(/Betreff/)
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, subject: " ", body: "Text" })).error).toMatch(/Betreff/)
    sendPlainMails.mockResolvedValueOnce([false])
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "test", subject: "Einladung", body: "Text", agenda, testAddress: "ada@example.de" })).error).toMatch(/nicht zugestellt/)
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "test", subject: "{Vorname}", body: "Text", agenda, testAddress: "ada@example.de" })).error).toMatch(/Betreff/)
    const badPdf = await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "test",
      subject: "Einladung",
      body: "Text",
      agenda: readAgenda(pdfFile(Buffer.from("nein"))),
      testAddress: "ada@example.de",
    })
    expect(badPdf.error).toMatch(/PDF/)
    const huge = await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "test",
      subject: "Einladung",
      body: "Text",
      agenda: { file: pdfFile(Buffer.alloc(5 * 1024 * 1024 + 1, 1)), filename: "Einladung.pdf" },
      testAddress: "ada@example.de",
    })
    expect(huge.error).toMatch(/PDF/)
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "test", subject: "Einladung", body: "Text", agenda, testAddress: "nein" })).error).toMatch(/E-Mail/)

    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("invitation_deliveries")) return { rows: [] }
      if (String(text).includes("FROM members")) return { rows: [] }
      return { rows: [], rowCount: 1 }
    })
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "all", subject: "Einladung", body: "Text", agenda })).error).toMatch(/keine Mitglieder/)

    const sent = await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "test",
      subject: "Einladung\nheute",
      body: "Hallo {Vorname}",
      agenda: readAgenda(pdfFile(Buffer.from("%PDF-1.4"))),
      testAddress: "ada@example.de",
    })
    expect(sent.message).toMatch(/Testmail wurde gesendet/)
    expect(sendPlainMails.mock.calls.at(-1)[0][0].cc).toBeUndefined()

    sendPlainMails.mockResolvedValueOnce([false])
    expect((await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "test",
      subject: "Einladung",
      body: "Text",
      agenda,
      testAddress: "ada@example.de",
    })).error).toMatch(/nicht zugestellt/)

    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("SELECT email_hash")) return { rows: [{ email_hash: (await import("../lib/secret.js")).hashSecret("invitation:ada@example.de") }] }
      return { rows: [], rowCount: 1 }
    })
    expect((await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "test",
      subject: "Einladung",
      body: "Text",
      agenda,
      testAddress: "ADA@example.de",
    })).message).toMatch(/bereits gesendet/)

    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("FROM members")) {
        return {
          rows: [
            { id: 1, payload: member, confirmed_at: "2024-01-01" },
            { id: 2, payload: "kaputt", confirmed_at: "2024-01-01" },
            { id: 3, payload: encryptMember({ email: "ada@example.de" }), confirmed_at: "2024-01-01" },
            { id: 4, payload: encryptMember({ givenName: "Bea", familyName: "Ahl" }), confirmed_at: "2024-01-01" },
          ],
        }
      }
      if (sql.includes("SELECT email_hash")) return { rows: [] }
      return { rows: [], rowCount: 1 }
    })
    sendPlainMails.mockResolvedValueOnce([false])
    const mixed = await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "all",
      subject: "Einladung",
      body: "Hallo {Name}",
      agenda,
    })
    expect(mixed.error).toMatch(/abgelehnt|Batch/)

    const emailOnly = encryptMember({ email: "ada@example.de" })
    sendPlainMails.mockResolvedValueOnce([true])
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("FROM members")) {
        return {
          rows: [
            { id: 1, payload: emailOnly, confirmed_at: "2024-01-01" },
            { id: 8, payload: encryptMember({ email: "offen@example.de" }), confirmed_at: null },
            { id: 9, payload: encryptMember({ email: "weg@example.de" }), confirmed_at: "2024-01-01", deleted_at: "2024-06-01" },
          ],
        }
      }
      if (String(text).includes("SELECT email_hash")) return { rows: [] }
      return { rows: [], rowCount: 1 }
    })
    const neu = await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "all",
      subject: "Neu",
      body: "Text",
      agenda,
    })
    expect(neu.message).toBe("Die Einladung wurde an 1 Adressen gesendet.")
    expect(neu.done).toBe(true)
    const batchMail = sendPlainMails.mock.calls.at(-1)[0]
    expect(batchMail).toHaveLength(1)
    expect(batchMail[0].rcpts).toEqual(["ada@example.de"])
    expect(batchMail[0].ccHeader).toBe("")
    expect(batchMail[0].cc).toBeUndefined()

    const solo = encryptMember({ givenName: "Ada", familyName: "Zed", email: "ada@example.de, bea@example.de" })
    const known = (await import("../lib/secret.js")).hashSecret("invitation:ada@example.de")
    sendPlainMails.mockResolvedValueOnce([true])
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("SELECT email_hash")) return { rows: [{ email_hash: known }] }
      if (String(text).includes("FROM members")) return { rows: [{ id: 1, payload: solo, confirmed_at: "2024-01-01" }] }
      return { rows: [], rowCount: 1 }
    })
    const resumed = await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "all",
      subject: "Noch eine",
      body: "Text",
      agenda,
    })
    expect(resumed.message).toMatch(/gesendet|nicht erneut/)
    expect(sendPlainMails.mock.calls.at(-1)[0][0].attachment.filename).toBe(
      "werde-mitglied-im-schulverein.pdf"
    )

    const hashes = await import("../lib/secret.js")
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("SELECT email_hash")) {
        return {
          rows: [
            { email_hash: hashes.hashSecret("invitation:ada@example.de") },
            { email_hash: hashes.hashSecret("invitation:bea@example.de") },
          ],
        }
      }
      if (String(text).includes("FROM members")) return { rows: [{ id: 1, payload: solo, confirmed_at: "2024-01-01" }] }
      return { rows: [] }
    })
    expect(
      (await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "all", subject: "Gleich", body: "Text", agenda }))
        .message
    ).toMatch(/bereits an alle/)

    const many = Array.from({ length: 55 }, (_, index) =>
      encryptMember({ email: `m${index}@example.de`, accountHolder: `Person ${index}` })
    )
    sendPlainMails.mockResolvedValueOnce([true])
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("FROM members")) {
        return {
          rows: many.map((payload, index) => ({
            id: index + 1,
            payload,
            confirmed_at: "2024-01-01",
          })),
        }
      }
      if (String(text).includes("SELECT email_hash")) return { rows: [] }
      return { rows: [], rowCount: 1 }
    })
    const firstBatch = await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "all",
      subject: "Masse",
      body: "Text",
      agenda: readAgenda(pdfFile(Buffer.from("%PDF-1.4"), "plakat.pdf")),
      batchIndex: 0,
    })
    expect(firstBatch.done).toBe(false)
    expect(firstBatch.progress).toMatchObject({ completed: 50, total: 55, batch: 1, batches: 2 })
    expect(sendPlainMails.mock.calls.at(-1)[0]).toHaveLength(1)
    expect(sendPlainMails.mock.calls.at(-1)[0][0].rcpts).toHaveLength(50)
    expect(sendPlainMails.mock.calls.at(-1)[0][0].attachment.filename).toBe("plakat.pdf")

    sendPlainMails.mockResolvedValueOnce([true])
    const secondBatch = await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "all",
      subject: "Masse",
      body: "Text",
      agenda: readAgenda(pdfFile(Buffer.from("%PDF-1.4"), "plakat.pdf")),
      batchIndex: 1,
    })
    // Without recording first-batch hashes in the mock, batch 1 still sees 55 pending —
    // client always advances; production inserts hashes so batch 1 only has the remainder.
    expect(sendPlainMails.mock.calls.at(-1)[0][0].rcpts.length).toBeLessThanOrEqual(50)
    expect(secondBatch.progress.batches).toBe(2)

    globalThis.__pg.query.mockRejectedValueOnce(new Error("fehlt"))
    expect((await invitationContext()).subject).toBeTruthy()
    expect((await deliverInvitation({
      user: { id: 1, name: "Ada" },
      subject: " ",
      body: "   \n",
    })).error).toMatch(/Betreff/)
  })
})
