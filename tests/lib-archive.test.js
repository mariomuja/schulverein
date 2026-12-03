import { beforeEach, describe, expect, it, vi } from "vitest"
import { archiveId, archivePeriod, dayBefore, loadArchive, loadArchiveList, periodLabel } from "../lib/archive.js"
import { buildTreasurerPdf } from "../lib/treasurer-pdf.js"
import { joinPosterPdf } from "../lib/join-poster.js"
import { encryptMember } from "../lib/member-secret.js"
import { deliverInvitation, invitationContext, readAgenda } from "../lib/invitation.js"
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

describe("archive", () => {
  it("rechnet Zeitraeume und laedt Archive", async () => {
    expect(dayBefore("2024-01-01T10:00:00")).toBe("2023-12-31")
    expect(periodLabel("2024-01-01", "2024-02-01")).toContain("01.01.24")
    expect(archiveId("0")).toBeNull()
    expect(archiveId("2")).toBe(2)
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [{ id: 1 }] })
    expect(await loadArchiveList()).toEqual([{ id: 1 }])
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [] })
    expect(await loadArchive(4)).toBeNull()
    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("FROM audit_periods")) {
        return { rows: [{ id: 4, period_start: "2024-01-01", period_end: "2024-02-01", archived_at: "2024-03-01", archived_by_name: "Ada", approved_sum_cents: 100 }] }
      }
      if (sql.includes("audit_period_ballots")) {
        return { rows: [{ item_id: 8, user_id: 1, voter_name: "Ada", voter_role: "Vorsitz", decision: "yes" }, { item_id: 8, user_id: 1, voter_name: "Ada", voter_role: null, decision: "later" }] }
      }
      if (sql.includes("audit_period_files")) return { rows: [{ item_id: 8, file_name: "a.pdf" }] }
      if (sql.includes("audit_period_items")) {
        return { rows: [{ id: 8, application_id: 3, application_date: "2024-01-02", applicant: "Ada", purpose: "Werkstatt", amount_cents: 100, voting_closed: true, approved: true, sealed_at: "2024-01-03", sealed_by_name: "Ada", proof: "abc", adopted: false }] }
      }
      return { rows: [] }
    })
    const loaded = await loadArchive(4)
    expect(loaded.board.writers).toHaveLength(1)
    expect(loaded.board.applications[0].votes[1]).toBe("yes")
    expect(loaded.board.applications[0].sealedAt).toBeTruthy()
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("FROM audit_periods")) return { rows: [{ period_start: "2024-01-01", period_end: "2024-02-01", archived_at: "", archived_by_name: "", approved_sum_cents: 0 }] }
      if (String(text).includes("audit_period_items")) return { rows: [{ id: 8, application_id: 3, application_date: "2024-01-02", applicant: "Ada", purpose: "Werkstatt", amount_cents: 100, voting_closed: true, approved: false, sealed_at: "2024-01-03", sealed_by_name: "Ada", proof: "abc", adopted: true }] }
      return { rows: [] }
    })
    expect((await loadArchive(4)).board.applications[0].sealedAt).toBeNull()
  })

  it("archiviert leere und gefuellte Zeitraeume", async () => {
    const calls = []
    async function q(text) {
      calls.push(String(text))
      const sql = String(text)
      if (sql.includes("FROM users")) return { rows: [{ id: 1, name: "Ada", role_label: "Vorsitz" }] }
      if (sql.includes("FROM applications")) return { rows: [] }
      if (sql.includes("INSERT INTO audit_periods")) return { rows: [{ id: 6 }] }
      return { rows: [], rowCount: 1 }
    }
    expect(await archivePeriod(q, { id: 1, name: "Ada" }, "2024-01-01", "2024-02-01")).toBe(6)
    expect(calls.some((sql) => sql.includes("FROM votes"))).toBe(false)

    async function full(text) {
      const sql = String(text)
      if (sql.includes("FROM users")) return { rows: [{ id: 1, name: "Ada", role_label: null }, { id: 2, name: "Bea", role_label: "Kasse" }] }
      if (sql.includes("FROM applications")) {
        return {
          rows: [
            { id: 1, application_date: "2024-01-02", applicant: "Ada", purpose: "A", amount_cents: 100, closed_at: "2024-01-03", closed_by_name: "Ada", sealed_applicant: "Ada", sealed_purpose: "A", sealed_amount: 80, sealed_date: "2024-01-02", eligible_count: 1, yes_count: 1, no_count: 0, sealed_approved: true, proof: "p", adopted: 1 },
            { id: 2, application_date: "2024-01-04", applicant: "Bea", purpose: "B", amount_cents: 50, closed_at: null, sealed_approved: false },
            { id: 3, application_date: "2024-01-05", applicant: "Cleo", purpose: "C", amount_cents: 20, closed_at: "2024-01-06", closed_by_name: "Ada", sealed_applicant: "Cleo", sealed_purpose: "C", sealed_amount: 20, sealed_date: "2024-01-05", eligible_count: 0, yes_count: 0, no_count: 0, sealed_approved: false, proof: "", adopted: false },
          ],
        }
      }
      if (sql.includes("FROM votes")) return { rows: [{ application_id: 2, user_id: 1, decision: "yes" }] }
      if (sql.includes("vote_record_ballots")) return { rows: [{ application_id: 1, user_id: 1, voter_name: "Ada", voter_role: "Vorsitz", decision: "yes" }] }
      if (sql.includes("application_files")) return { rows: [{ application_id: 1, file_name: "a.pdf", content_type: "application/pdf", content: Buffer.from("x") }] }
      if (sql.includes("INSERT INTO audit_periods")) return { rows: [{ id: 7 }] }
      if (sql.includes("INSERT INTO audit_period_items")) return { rows: [{ id: 11 }] }
      return { rows: [], rowCount: 1 }
    }
    expect(await archivePeriod(full, { id: 1, name: "Ada" }, "2024-01-01", "2024-02-01")).toBe(7)
  })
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
    const fs = await import("fs")
    fs.existsSync.mockReturnValueOnce(false)
    const empty = Buffer.from(await buildTreasurerPdf({ writers, applications: [] }))
    expect(empty.subarray(0, 4).toString()).toBe("%PDF")
    const archivedEmpty = Buffer.from(await buildTreasurerPdf(
      { writers, applications: [] },
      { archived: true, periodStart: "2024-01-01", periodEnd: "2024-02-01", archivedAt: "2024-03-01T10:00:00Z", archivedByName: "Ada" },
    ))
    expect(archivedEmpty.byteLength).toBeGreaterThan(100)
    const rows = [
      application(1),
      application(2, { votes: { 1: "later" }, approved: false, voting_closed: true, sealed: true, sealedAt: "", sealedByName: "", files: null, voters: [{ id: 1 }] }),
      application(20, { voting_closed: true, sealed: true, sealedAt: "2026-02-01T10:00:00Z", sealedByName: "" }),
      ...Array.from({ length: 12 }, (_, index) => application(index + 3, { purpose: "Zeile ".repeat(40), approved: false, sealed: false, voting_closed: false })),
    ]
    const full = Buffer.from(await buildTreasurerPdf({ writers, applications: rows }, { archived: true, periodStart: "2024-01-01", periodEnd: "2024-02-01", archivedAt: "2024-03-01T10:00:00Z", archivedByName: "Ada" }))
    expect(full.subarray(0, 4).toString()).toBe("%PDF")
    const archivedMany = Buffer.from(await buildTreasurerPdf({
      writers: [{ id: 1, name: "Ada", role_label: "Vorsitz" }],
      applications: [
        application(1, { voting_closed: false, sealed: false, approved: false }),
        application(2, { voting_closed: false, sealed: false, approved: false }),
      ],
    }, { archived: true, periodStart: "2024-01-01", periodEnd: "2024-02-01", archivedAt: "2024-03-01T10:00:00Z", archivedByName: "Ada" }))
    expect(archivedMany.subarray(0, 4).toString()).toBe("%PDF")
    const archivedOne = Buffer.from(await buildTreasurerPdf({
      writers: [{ id: 1, name: "Ada" }],
      applications: [application(1, { purpose: undefined, voting_closed: false, sealed: false, approved: false, files: [], voters: [] })],
    }, { archived: true, periodStart: "2024-01-01", periodEnd: "2024-02-01", archivedAt: "2024-03-01T10:00:00Z", archivedByName: "Ada" }))
    expect(archivedOne.subarray(0, 4).toString()).toBe("%PDF")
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
    expect(readAgenda(pdfFile(Buffer.from("%PDF-1.4"))).filename).toBe("Tagesordnung.pdf")
    expect(readAgenda({ size: 8, arrayBuffer: async () => Buffer.from("%PDF-") }).error).toBe("pdf")
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "test", subject: "Einladung", body: "Text" })).error).toMatch(/E-Mail/)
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
        return { rows: [{ id: 1, payload: member, confirmed_at: "2024-01-01", confirmation_note: "" }, { id: 2, payload: encryptMember({ givenName: "Bea" }), confirmed_at: "2024-01-01" }] }
      }
      if (sql.includes("invitation_deliveries")) return { rows: [] }
      return { rows: [], rowCount: 1 }
    })
    const context = await invitationContext()
    expect(context.recipientCount).toBe(1)
    expect(context.subject).toMatch(/Mitgliederversammlung/)

    expect((await deliverInvitation({ user: { id: 1, name: "Ada" } })).error).toMatch(/Betreff/)
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, subject: " ", body: "Text" })).error).toMatch(/Betreff/)
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "test", subject: "{Vorname}", body: "Text", testAddress: "ada@example.de" })).error).toMatch(/nicht zugestellt/)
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
      agenda: { file: pdfFile(Buffer.alloc(5 * 1024 * 1024 + 1, 1)), filename: "Tagesordnung.pdf" },
      testAddress: "ada@example.de",
    })
    expect(huge.error).toMatch(/PDF/)
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "test", subject: "Einladung", body: "Text", testAddress: "nein" })).error).toMatch(/E-Mail/)

    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("invitation_deliveries")) return { rows: [] }
      if (String(text).includes("FROM members")) return { rows: [] }
      return { rows: [], rowCount: 1 }
    })
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, mode: "alle", subject: "Einladung", body: "Text" })).error).toMatch(/keine Mitglieder/)

    const sent = await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "test",
      subject: "Einladung\nheute",
      body: "Hallo {Vorname}",
      agenda: readAgenda(pdfFile(Buffer.from("%PDF-1.4"))),
      testAddress: "ada@example.de",
    })
    expect(sent.message).toMatch(/Testmail wurde gesendet/)

    sendPlainMails.mockResolvedValueOnce([false])
    expect((await deliverInvitation({
      user: { id: 1, name: "Ada" },
      mode: "test",
      subject: "Einladung",
      body: "Text",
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
    sendPlainMails.mockResolvedValueOnce([true, false])
    const mixed = await deliverInvitation({
      user: { id: 1, name: "Ada" },
      subject: "Einladung",
      body: "Hallo {Name}",
    })
    expect(mixed.message).toMatch(/abgelehnt/)

    const plain = encryptMember({ email: "ada@example.de" })
    sendPlainMails.mockResolvedValueOnce([true])
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("FROM members")) return { rows: [{ id: 1, payload: plain, confirmed_at: "2024-01-01" }] }
      if (String(text).includes("SELECT email_hash")) return { rows: [] }
      return { rows: [], rowCount: 1 }
    })
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, subject: "Neu", body: "Text" })).message).toBe("Die Einladung wurde an 1 Adressen gesendet.")

    const solo = encryptMember({ givenName: "Ada", familyName: "Zed", email: "ada@example.de, bea@example.de" })
    const known = (await import("../lib/secret.js")).hashSecret("invitation:ada@example.de")
    sendPlainMails.mockResolvedValueOnce([true])
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("SELECT email_hash")) return { rows: [{ email_hash: known }] }
      if (String(text).includes("FROM members")) return { rows: [{ id: 1, payload: solo, confirmed_at: "2024-01-01" }] }
      return { rows: [], rowCount: 1 }
    })
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, subject: "Noch eine", body: "Text" })).message).toMatch(/nicht erneut/)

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
    expect((await deliverInvitation({ user: { id: 1, name: "Ada" }, subject: "Gleich", body: "Text" })).message).toMatch(/bereits an alle/)

    globalThis.__pg.query.mockRejectedValueOnce(new Error("fehlt"))
    expect((await invitationContext()).subject).toBeTruthy()
    expect((await deliverInvitation({
      user: { id: 1, name: "Ada" },
      subject: " ",
      body: "   \n",
    })).error).toMatch(/Betreff/)
  })
})
