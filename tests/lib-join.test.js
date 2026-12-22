import { beforeEach, describe, expect, it, vi } from "vitest"
import { issueJoinSeal } from "../lib/join-seal.mjs"
import {
  cleanupJoin,
  confirmJoinRequest,
  issueJoinForm,
  joinMandate,
  mandateHash,
  readJoinFields,
  readJoinRequest,
  readJoinResume,
  resendJoinByHandle,
  readWelcomeMember,
  resendJoinConfirmation,
  resendJoinConfirmationById,
  sendConfirmationMail,
  sendJoinFeedback,
  boardNotifyEmails,
  notifyBoardNewMember,
  sendWelcomeMail,
  submitBoardMember,
  submitJoinRequest,
} from "../lib/join.js"
import { sendComposedMail, sendPlainMail } from "../lib/mail.mjs"
import { joinDuplicateCheck, joinDuplicateCheckEnabled } from "../lib/join-check.js"
import { decryptMember, encryptMember } from "../lib/member-secret.js"
import { hashSecret, rateHash } from "../lib/secret.js"
import { joinCopy } from "../lib/join-i18n.mjs"
import { sendComposedTemplateMail, sendTemplateMail } from "../lib/outgoing-mail.js"
import { formData, resetAppState } from "./helpers.js"
import { resetEmailColumnCache } from "../lib/user-columns.mjs"

vi.mock("../lib/mail.mjs", () => ({
  sendPlainMail: vi.fn(async () => true),
  sendPlainMails: vi.fn(async () => [true]),
  sendComposedMail: vi.fn(async () => true),
}))

vi.mock("../lib/join-check.js", async () => {
  const actual = await vi.importActual("../lib/join-check.js")
  return {
    ...actual,
    joinDuplicateCheckEnabled: vi.fn(() => actual.joinDuplicateCheck),
  }
})

vi.mock("../lib/outgoing-mail.js", () => ({
  sendTemplateMail: vi.fn(async () => true),
  sendComposedTemplateMail: vi.fn(async ({ templateId, to, cc = [], values }) => {
    const { sendComposedMail } = await import("../lib/mail.mjs")
    if (templateId === "neues-mitglied") {
      return sendComposedMail({
        to,
        cc,
        subject: `Neues Mitglied: ${values?.Kontoinhaber ?? ""}`,
        text: `${values?.Kontoinhaber ?? ""} ist dem Verein beigetreten. Anzahl ${values?.Anzahl ?? ""}.`,
        purpose: templateId,
      })
    }
    if (templateId === "beitritt-fehler") {
      const holder = String(values?.Kontoinhaber ?? "").trim()
      return sendComposedMail({
        to,
        cc,
        subject: holder
          ? `Beitrittsformular: Prüfung fehlgeschlagen; ${holder}`
          : "Beitrittsformular: Prüfung fehlgeschlagen",
        text: String(values?.Protokoll ?? ""),
        purpose: templateId,
      })
    }
    return false
  }),
}))

const germanIban = "DE89370400440532013000"
const britishIban = "GB82WEST12345698765432"
const user = { id: 4, name: "Neu" }

function installQuery(state) {
  globalThis.__pg.query.mockImplementation(async (text, params) => {
    const sql = String(text)
    if (sql.includes("column_name = 'email'")) {
      return state.emailColumn === false
        ? { rows: [], rowCount: 0 }
        : { rows: [{ "?column?": 1 }], rowCount: 1 }
    }
    if (sql.includes("FROM users") && sql.includes("join_link = FALSE") && sql.includes("email")) {
      return {
        rows: state.boardEmails ?? [
          { email: "vorsitz@example.de", role_label: "Vorsitz" },
          { email: "kasse@example.de", role_label: "Kassenprüfung" },
        ],
      }
    }
    if (sql.includes("FROM mail_templates") || sql.includes("INTO mail_templates")) {
      return { rows: state.mailTemplates ?? [], rowCount: 1 }
    }
    if (sql.includes("join_duplicate_check")) {
      return { rows: [{ join_duplicate_check: state.duplicateCheck ?? null }], rowCount: 1 }
    }
    if (sql.includes("member_lookup") && sql.includes("confirmed_at IS NOT NULL")) {
      return { rows: state.confirmedMembers ?? [] }
    }
    if (sql.includes("member_lookup")) return { rows: state.members ?? [] }
    if (sql.includes("INSERT INTO mail_outbox")) {
      state.outbox = true
      state.outboxKey = params?.[0]
      return { rows: [], rowCount: 1 }
    }
    if (sql.includes("SET attempts = 5")) {
      state.retired = params?.[0]
      return { rowCount: 1, rows: [] }
    }
    if (sql.includes("FROM mail_outbox") && sql.includes("idempotency_key = $1")) {
      if (state.mailMissing) return { rows: [], rowCount: 0 }
      return { rows: [state.mailClaim ?? { sent_at: null, attempts: 0 }], rowCount: 1 }
    }
    if (sql.includes("FROM mail_outbox") && sql.includes("sent_at IS NULL")) {
      const rows = []
      if (state.staleOutbox) {
        rows.push({
          id: 2,
          idempotency_key: "beitritt:alt",
          purpose: "beitritt",
          payload: JSON.stringify({
            token: "b".repeat(32),
            addresses: ["alt@example.de"],
            accountHolder: "Alt Beispiel",
          }),
        })
      }
      if (state.replayOutbox && state.outboxKey) {
        rows.push({
          id: 1,
          idempotency_key: state.outboxKey,
          purpose: "beitritt",
          payload: JSON.stringify({
            token: "c".repeat(32),
            addresses: ["ada@example.de"],
            accountHolder: "Ada Zed",
          }),
        })
      }
      return { rows }
    }
    if (sql.includes("FROM members WHERE id = $1 AND deleted_at IS NULL AND confirmed_at IS NOT NULL")) {
      return { rows: state.welcomeRows ?? [] }
    }
    // Must run before the confirmed-members SELECT matcher: countMembers SQL contains the same FROM clause.
    if (sql.includes("COUNT(*)") && sql.includes("FROM members") && sql.includes("confirmed_at")) {
      return { rows: [{ count: state.memberCount ?? 3 }], rowCount: 1 }
    }
    if (sql.includes("FROM members WHERE deleted_at IS NULL AND confirmed_at IS NOT NULL")) {
      return { rows: state.confirmedMembers ?? [] }
    }
    if (sql.includes("FOR UPDATE") && sql.includes("resend_count")) {
      state.resendHashes = params
      return { rows: state.resendRows ?? [] }
    }
    if (sql.includes("resend_count = resend_count + 1")) {
      state.resent = (state.resent ?? 0) + 1
      return { rowCount: 1, rows: [] }
    }
    if (sql.includes("GREATEST(resend_count - 1")) {
      state.restored = true
      return { rowCount: 1, rows: [] }
    }
    if (sql.includes("rate-limit") && sql.includes("COUNT")) return { rows: [{ cnt: 0 }], rowCount: 1 }
    if (sql.includes("COUNT(*)")) return { rows: [{ count: state.counts.shift() ?? 0 }], rowCount: 1 }
    if (sql.includes("UPDATE join_nonces")) return { rowCount: state.nonce }
    if (sql.includes("bank_codes")) return { rows: state.bank }
    if (sql.includes("FROM members WHERE deleted_at IS NULL") || sql.includes("FROM members WHERE id")) {
      return { rows: state.members }
    }
    if (sql.includes("SELECT id, payload FROM members")) return { rows: state.numbers }
    if (sql.includes("confirm_hash") && sql.includes("FROM members")) return { rows: state.drafts }
    if (sql.includes("FROM join_requests j")) return { rows: state.requests }
    if (sql.includes("FROM join_requests WHERE confirm_hash")) return { rows: state.requests }
    if (sql.includes("resend_handle_hash") && sql.includes("FROM join_requests") && !sql.includes("FOR UPDATE")) {
      return { rows: state.resumeRows ?? [] }
    }
    if (sql.includes("FROM join_requests WHERE id =")) return { rows: state.pendingRequests ?? [] }
    if (sql.includes("FROM join_requests WHERE expires_at")) return { rows: state.pendingRequests ?? [] }
    if (sql.includes("INSERT INTO join_requests")) {
      if (state.insertError) throw new Error("db")
      return { rowCount: 1, rows: [] }
    }
    if (sql.includes("INSERT INTO member_numbers")) {
      if (state.numberConflict) return { rows: [], rowCount: 0 }
      return { rows: [{ number: 1 }], rowCount: 1 }
    }
    if (sql.includes("FROM member_numbers WHERE number")) return { rows: state.numberOwner ?? [] }
    if (sql.includes("INSERT INTO members")) {
      if (state.memberInsertError) throw new Error("key")
      return { rows: state.memberInsertRows ?? [{ id: 9 }], rowCount: 1 }
    }
    if (sql.includes("SET payload = $2, confirm_hash")) return { rowCount: state.draftUpdate ?? 1, rows: [] }
    if (sql.includes("COUNT(*)::int AS count FROM members")) return { rows: [{ count: 3 }] }
    return { rows: [], rowCount: state.rowCount }
  })
}

function fresh(extra = {}) {
  return {
    counts: [],
    nonce: 1,
    bank: [{ bic: "COBADEFFXXX", name: "Commerzbank" }],
    members: [],
    numbers: [],
    drafts: [],
    requests: [],
    insertError: false,
    rowCount: 1,
    ...extra,
  }
}

function ticketFields() {
  return issueJoinSeal(Date.now() - 5000)
}

function joinForm(extra = {}) {
  return formData({
    ...ticketFields(),
    fax: "",
    client: "1",
    accountHolder: "Ada Zed",
    email: "ada@example.de",
    iban: germanIban,
    contribution: "25",
    altcha: "",
    ...extra,
  })
}

beforeEach(() => {
  resetAppState()
  resetEmailColumnCache()
  sendPlainMail.mockReset()
  sendPlainMail.mockResolvedValue(true)
  sendComposedMail.mockReset()
  sendComposedMail.mockResolvedValue(true)
  sendTemplateMail.mockReset()
  sendTemplateMail.mockResolvedValue(true)
  sendComposedTemplateMail.mockReset()
  sendComposedTemplateMail.mockImplementation(async ({ templateId, to, cc = [], values }) => {
    if (templateId === "neues-mitglied") {
      return sendComposedMail({
        to,
        cc,
        subject: `Neues Mitglied: ${values?.Kontoinhaber ?? ""}`,
        text: `${values?.Kontoinhaber ?? ""} ist dem Verein beigetreten. Anzahl ${values?.Anzahl ?? ""}.`,
        purpose: templateId,
      })
    }
    if (templateId === "beitritt-fehler") {
      const holder = String(values?.Kontoinhaber ?? "").trim()
      return sendComposedMail({
        to,
        cc,
        subject: holder
          ? `Beitrittsformular: Prüfung fehlgeschlagen; ${holder}`
          : "Beitrittsformular: Prüfung fehlgeschlagen",
        text: String(values?.Protokoll ?? ""),
        purpose: templateId,
      })
    }
    return false
  })
  joinDuplicateCheckEnabled.mockReset()
  joinDuplicateCheckEnabled.mockImplementation(() => joinDuplicateCheck)
  delete process.env.ALTCHA_HMAC_KEY
  globalThis.__next.headers.set("x-forwarded-host", "schulverein.vercel.app")
  globalThis.__next.headers.set("x-forwarded-proto", "https")
})

describe("join helpers", () => {
  it("baut Mandate und raeumt Anfragen auf", async () => {
    expect(joinDuplicateCheck).toBe(true)
    expect(joinDuplicateCheckEnabled()).toBe(true)
    joinDuplicateCheckEnabled.mockReturnValueOnce(false)
    expect(joinDuplicateCheckEnabled()).toBe(false)
    expect(mandateHash("abc")).toHaveLength(20)
    expect(joinMandate({ contributionCents: 2500, accountHolder: "" , givenName: "Ada", familyName: "Zed" })).toMatch(/Ada Zed/)
    expect(joinMandate({ contributionCents: 2500, accountHolder: "Ada", memberNumber: "4" })).toMatch(/4Schulverein/)
    globalThis.__pg.query.mockResolvedValue({ rows: [] })
    expect((await issueJoinForm()).limited).toBe(false)
    installQuery(fresh())
    await cleanupJoin()
    expect(globalThis.__pg.query).toHaveBeenCalled()
  })

  it("stellt das Formular ohne Begrenzung aus und liest die Adresse", async () => {
    installQuery(fresh({ counts: [30, 0] }))
    expect((await issueJoinForm()).limited).toBe(false)
    installQuery(fresh({ counts: [1, 500] }))
    expect((await issueJoinForm()).limited).toBe(false)
    globalThis.__next.headers.clear()
    installQuery(fresh({ counts: [1, 1] }))
    const issued = await issueJoinForm()
    expect(issued.limited).toBe(false)
    expect(issued.seal).toBeTruthy()
    globalThis.__next.headers.set("x-real-ip", "203.0.113.9")
    installQuery(fresh({ counts: [1, 1] }))
    expect((await issueJoinForm()).limited).toBe(false)
  })
})

describe("join mail", () => {
  it("meldet Zustellprobleme", async () => {
    globalThis.__next.headers.set("x-forwarded-host", "bad host")
    expect((await sendConfirmationMail({ token: "a".repeat(20), addresses: ["a@b.de"] })).note).toBe("")
    globalThis.__next.headers.set("x-forwarded-host", "schulverein.vercel.app")
    sendTemplateMail.mockResolvedValueOnce(false)
    expect((await sendConfirmationMail({ token: "a".repeat(20), addresses: ["a@b.de"] })).note).toMatch(/nicht zugestellt/)
    sendTemplateMail.mockResolvedValueOnce("partial")
    expect((await sendConfirmationMail({ token: "a".repeat(20), addresses: ["a@b.de"] })).note).toMatch(/nicht an alle/)
    sendTemplateMail.mockResolvedValueOnce(true)
    expect((await sendConfirmationMail({ token: "a".repeat(20), addresses: ["a@b.de"] })).note).toBe("")

    process.env.SCHULVEREIN_E2E = "1"
    sendTemplateMail.mockClear()
    expect((await sendConfirmationMail({ token: "a".repeat(20), addresses: ["a@b.de"] })).note).toBe("")
    expect(sendTemplateMail).not.toHaveBeenCalled()
    delete process.env.SCHULVEREIN_E2E

    expect(await sendJoinFeedback(user, "  ")).toEqual({ error: "leer" })
    expect(await sendJoinFeedback(user, "a".repeat(2001))).toEqual({ error: "lang" })
    expect(await sendJoinFeedback(user, "Danke", "")).toEqual({ error: "adresse" })
    expect(await sendJoinFeedback(user, "Danke", "   ")).toEqual({ error: "adresse" })
    expect(await sendJoinFeedback(user, "Danke", "kein")).toEqual({ error: "adresse" })
    installQuery(fresh({ counts: [20] }))
    expect(await sendJoinFeedback(user, "Danke", "feedback@example.com")).toEqual({ error: "rate" })
    installQuery(fresh({ counts: [] }))
    sendPlainMail.mockClear()
    expect(await sendJoinFeedback(user, "Danke\r\nnochmal", "  feedback@example.com  ")).toEqual({ ok: true })
    expect(sendPlainMail).not.toHaveBeenCalled()
    const stored = globalThis.__pg.query.mock.calls.find((call) => String(call[0]).includes("INSERT INTO audit_log"))
    expect(stored[1][2]).toBe("Feedback aus dem Beitrittsformular. Antwort an: feedback@example.com\nDanke\nnochmal")
    globalThis.__pg.query.mockResolvedValue({ rows: [] })
    expect(await sendJoinFeedback(null, "Danke", "feedback@example.com")).toEqual({ ok: true })
    expect(await sendJoinFeedback(user)).toEqual({ error: "leer" })
    expect(await sendWelcomeMail({ addresses: null })).toBe(false)

    expect(await sendWelcomeMail({ addresses: [""] })).toBe(false)
    sendTemplateMail.mockRejectedValueOnce(new Error("smtp"))
    expect(await sendWelcomeMail({ addresses: ["a@b.de"] })).toBe(false)
    sendTemplateMail.mockResolvedValueOnce(false)
    expect(await sendWelcomeMail({ addresses: ["a@b.de"] })).toBe(false)
    sendTemplateMail.mockClear()
    sendComposedMail.mockClear()
    sendTemplateMail.mockResolvedValueOnce(true)
    installQuery(fresh())
    expect(await sendWelcomeMail({ addresses: ["a@b.de", null], accountHolder: "Ada" })).toBe(true)
    expect(sendTemplateMail.mock.calls.map((call) => call[0]?.templateId)).toEqual(["willkommen"])
    expect(sendTemplateMail.mock.calls.some((call) => call[0]?.addresses?.includes("schulverein@gymnasium-heidberg.de"))).toBe(false)
    expect(sendComposedMail).not.toHaveBeenCalled()
    sendTemplateMail.mockClear()
    sendComposedMail.mockClear()
    sendTemplateMail.mockResolvedValueOnce(true)
    installQuery(fresh())
    expect(
      await sendWelcomeMail({
        addresses: ["a@b.de"],
        accountHolder: "Ada",
        memberId: 12,
        notifyClub: true,
      })
    ).toBe(true)
    expect(sendComposedMail).toHaveBeenCalledWith(
      expect.objectContaining({
        purpose: "neues-mitglied",
        to: ["vorsitz@example.de"],
        cc: [],
        subject: expect.stringContaining("Ada"),
        text: expect.stringMatching(/Anzahl 3\./),
      })
    )
    sendTemplateMail.mockClear()
    sendComposedMail.mockClear()
    sendTemplateMail.mockResolvedValueOnce("partial")
    expect(await sendWelcomeMail({ addresses: ["a@b.de"], memberId: 13, notifyClub: true })).toBe(
      "partial"
    )
    expect(sendTemplateMail).toHaveBeenCalledTimes(1)
    expect(sendComposedMail).toHaveBeenCalledTimes(1)
    sendTemplateMail.mockClear()
    sendComposedMail.mockClear()
    sendTemplateMail.mockResolvedValueOnce(true)
    expect(await sendWelcomeMail({ addresses: ["a@b.de"] })).toBe(true)
    expect(sendTemplateMail).toHaveBeenCalledTimes(1)
    expect(sendTemplateMail.mock.calls[0][0]?.templateId).toBe("willkommen")
    expect(sendComposedMail).not.toHaveBeenCalled()
    installQuery(
      fresh({
        boardEmails: [
          { email: "vorsitz@example.de", role_label: "Vorsitz" },
          { email: "stell@example.de", role_label: "Stellvertretung" },
          { email: "bei@example.de", role_label: "Beisitz" },
          { email: "kasse@example.de", role_label: "Kassenprüfung" },
          { email: "vorsitz@example.de", role_label: "Vorsitz" },
        ],
        memberCount: 12,
      })
    )
    sendComposedMail.mockClear()
    expect(await notifyBoardNewMember({ accountHolder: "Bea" })).toBe(true)
    expect(sendComposedMail).toHaveBeenCalledWith(
      expect.objectContaining({
        purpose: "neues-mitglied",
        to: ["vorsitz@example.de", "stell@example.de", "bei@example.de"],
        cc: [],
        text: expect.stringMatching(/Anzahl 12\./),
      })
    )
    installQuery(fresh({ boardEmails: [{ email: "allein@example.de", role_label: "Vorsitz" }] }))
    sendComposedMail.mockClear()
    expect(await notifyBoardNewMember({ accountHolder: "Bea" })).toBe(true)
    expect(sendComposedMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: ["allein@example.de"], cc: [], purpose: "neues-mitglied" })
    )
    sendComposedMail.mockClear()
    installQuery(
      fresh({
        boardEmails: [{ email: "allein@example.de", role_label: "Vorsitz" }],
        mailClaim: { sent_at: null },
      })
    )
    expect(await notifyBoardNewMember({ accountHolder: "Bea", memberId: 203 })).toBe(true)
    expect(sendComposedMail).toHaveBeenCalledTimes(1)
    sendComposedMail.mockClear()
    installQuery(
      fresh({
        boardEmails: [{ email: "allein@example.de", role_label: "Vorsitz" }],
        mailClaim: { sent_at: new Date() },
      })
    )
    expect(await notifyBoardNewMember({ accountHolder: "Bea", memberId: 203 })).toBe(false)
    expect(sendComposedMail).not.toHaveBeenCalled()
    resetEmailColumnCache()
    installQuery(fresh({ emailColumn: false }))
    expect(await boardNotifyEmails()).toEqual([])
    expect(await readWelcomeMember(0)).toBeNull()
    expect(await readWelcomeMember("x")).toBeNull()
    installQuery(fresh())
    expect(await readWelcomeMember(4)).toBeNull()
    installQuery(fresh({
      welcomeRows: [{ payload: encryptMember({ accountHolder: "Ada Zed", email: "ada@example.com" }) }],
    }))
    expect(await readWelcomeMember(4)).toEqual({ accountHolder: "Ada Zed", email: "ada@example.com" })
    installQuery(fresh({ welcomeRows: [{ payload: "kaputt" }] }))
    expect(await readWelcomeMember(4)).toBeNull()
    installQuery(fresh({ welcomeRows: [{ payload: encryptMember({}) }] }))
    expect(await readWelcomeMember(4)).toEqual({ accountHolder: "", email: "" })
  })
})

describe("shared join fields", () => {
  it("liest Board- und Beitrittsfelder gleich", () => {
    expect(readJoinFields(formData({ accountHolder: "" })).error).toBe("nameform")
    expect(readJoinFields(formData({ accountHolder: "Ab" })).error).toBe("nameform")
    expect(readJoinFields(formData({ accountHolder: "" }), { board: true }).error).toBe("angaben")
    expect(readJoinFields(formData({
      accountHolder: "Ada Zed",
      email: "ada@example.de",
      iban: germanIban,
      contribution: "25",
      memberNumber: "7",
      joinedOn: "2024-01-02",
    }), { board: true }).data).toMatchObject({
      accountHolder: "Ada Zed",
      email: "ada@example.de",
      memberNumber: "7",
      joinedOn: "2024-01-02",
    })
    expect(readJoinFields(formData({
      accountHolder: "Ada Zed",
      email: "ada@example.de",
      iban: germanIban,
      contribution: "25",
      joinedOn: "gestern",
    }), { board: true }).error).toBe("angaben")
  })
})

describe("submit board member", () => {
  it("nutzt denselben Kern wie der Beitritt", async () => {
    installQuery(fresh())
    expect((await submitBoardMember(user, formData({ accountHolder: "Ada" }))).error).toBe("email")
    installQuery(fresh())
    expect((await submitBoardMember(user, formData({
      accountHolder: "comdirect bank Quickborn",
      email: "ada@example.de",
      iban: germanIban,
      contribution: "25",
    }))).error).toBe("angaben")
    expect((await submitBoardMember(user, formData({
      accountHolder: "Ada Zed",
      email: "a@yopmail.com",
      iban: germanIban,
      contribution: "25",
    }))).error).toBe("wegwerf")
    installQuery(fresh({ bank: [] }))
    expect((await submitBoardMember(user, formData({
      accountHolder: "Ada Zed",
      email: "ada@example.de",
      iban: germanIban,
      contribution: "25",
    }))).error).toBe("bank")
    installQuery(fresh({
      members: [{ payload: encryptMember({ accountHolder: "Ada Zed", email: "", iban: "" }) }],
    }))
    expect((await submitBoardMember(user, formData({
      accountHolder: "Ada Zed",
      email: "neu@example.de",
      iban: germanIban,
      contribution: "25",
      joinedOn: "2024-01-02",
    }))).error).toBe("abgelehnt")
    installQuery(fresh({ memberInsertError: true }))
    expect((await submitBoardMember(user, formData({
      accountHolder: "Ada Zed",
      email: "ada@example.de",
      iban: germanIban,
      contribution: "25",
      joinedOn: "2024-01-02",
      memberNumber: "3",
    }))).error).toBe("schluessel")
    installQuery(fresh({ numberConflict: true, numberOwner: [{ member_id: 4, request_id: null }] }))
    expect((await submitBoardMember(user, formData({
      accountHolder: "Ada Zed",
      email: "ada@example.de",
      iban: germanIban,
      contribution: "25",
      joinedOn: "2024-01-02",
      memberNumber: "3",
    }))).error).toBe("angaben")
    installQuery(fresh())
    sendTemplateMail.mockResolvedValueOnce(false)
    expect(await submitBoardMember(user, formData({
      accountHolder: "Ada Zed",
      email: "ada@example.de",
      iban: germanIban,
      contribution: "25",
      joinedOn: "2024-01-02",
    }))).toEqual({ ok: true, notice: "zustellung" })
    installQuery(fresh())
    sendTemplateMail.mockResolvedValueOnce(true)
    expect(await submitBoardMember(user, formData({
      accountHolder: "Ada Zed",
      email: "ada@example.de",
      iban: britishIban,
      bic: "WESTGB2L",
      contribution: "30",
      joinedOn: "2024-01-02",
    }))).toEqual({ ok: true, notice: "" })
  })
})

describe("submit join", () => {
  it("weist fehlerhafte Antraege ab und speichert gueltige", async () => {
    installQuery(fresh())
    expect((await submitJoinRequest(user, formData({ issued: "1" }))).error).toBe("angaben")
    const open = ticketFields()
    expect((await submitJoinRequest(user, formData({ ...open, fax: "x", client: "1", accountHolder: "Ada" }))).error).toBe("angaben")
    expect((await submitJoinRequest(user, formData({ ...ticketFields(), client: "1" }))).error).toBe("nameform")
    expect((await submitJoinRequest(user, joinForm({ accountHolder: "comdirect bank Quickborn" }))).error).toBe("nameform")
    expect((await submitJoinRequest(user, joinForm({ accountHolder: null, fullName: "Ada Zed", email: null, fax: null }))).error).toBe("email")
    expect((await submitJoinRequest(user, joinForm({ email: "a..b@yopmail.com" }))).error).toBe("wegwerf")
    expect((await submitJoinRequest(user, joinForm({ email: "a@yopmail.com" }))).error).toBe("wegwerf")
    installQuery(fresh({
      members: [{ payload: encryptMember({ accountHolder: "Ada Zed", givenName: "", familyName: "", email: "", iban: "" }) }],
    }))
    expect((await submitJoinRequest(user, joinForm())).error).toBe("abgelehnt")

    process.env.ALTCHA_HMAC_KEY = "secret"
    installQuery(fresh())
    expect(await submitJoinRequest(user, joinForm())).toEqual({ error: "mensch", reload: true })
    delete process.env.ALTCHA_HMAC_KEY

    installQuery(fresh({ nonce: 0 }))
    expect((await submitJoinRequest(user, joinForm())).error).toBe("angaben")
    installQuery(fresh())
    expect((await submitJoinRequest(user, joinForm({ email: "nein" }))).error).toBe("email")
    expect((await submitJoinRequest(user, joinForm({ iban: "DE00" }))).error).toBe("iban")
    expect((await submitJoinRequest(user, joinForm({ contribution: "10" }))).error).toBe("angaben")
    installQuery(fresh({ bank: [{ bic: "NEIN", name: "Ohne" }] }))
    expect((await submitJoinRequest(user, joinForm())).error).toBe("bank")
    installQuery(fresh({ counts: [5, 0, 0] }))
    expect((await submitJoinRequest(user, joinForm())).error).toBe("rate")
    installQuery(fresh({ counts: [0, 150, 0] }))
    expect((await submitJoinRequest(user, joinForm())).error).toBe("rate")
    installQuery(fresh({ counts: [0, 0, 5] }))
    expect((await submitJoinRequest(user, joinForm())).error).toBe("rate")
    installQuery(fresh({ insertError: true, counts: [0, 0, 0] }))
    expect((await submitJoinRequest(user, joinForm())).error).toBe("angaben")

    installQuery(fresh({ counts: [0, 0, 0] }))
    sendTemplateMail.mockResolvedValueOnce(false)
    expect(await submitJoinRequest(user, joinForm())).toEqual({ error: "mail", reload: true })
    installQuery(fresh({ counts: [0, 0, 0] }))
    sendTemplateMail.mockResolvedValueOnce(true)
    expect(await submitJoinRequest(user, joinForm({ iban: britishIban }))).toEqual({ ok: true, handle: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) })
    const pending = globalThis.__pg.query.mock.calls.filter((call) => String(call[0]).includes("INSERT INTO join_requests")).at(-1)
    expect(decryptMember(pending[1][0]).iban).toBe(britishIban)
    installQuery(fresh({
      counts: [0, 0, 0],
      members: [{ payload: encryptMember({ accountHolder: "Jemand", email: "ada@example.de", iban: "" }) }],
    }))
    expect((await submitJoinRequest(user, joinForm({ accountHolder: "Neue Ada" }))).error).toBe("abgelehnt")
    installQuery(fresh({
      counts: [0, 0, 0],
      members: [{ payload: encryptMember({ accountHolder: "Jemand", email: "anders@example.de", iban: germanIban }) }],
    }))
    expect((await submitJoinRequest(user, joinForm({ accountHolder: "Neue Ada", email: "neu@example.de" }))).error).toBe("abgelehnt")
    installQuery(fresh({
      counts: [0, 0, 0],
      members: [{ payload: encryptMember({ accountHolder: "Jemand", email: "ada@example.de", iban: "" }) }],
    }))
    joinDuplicateCheckEnabled.mockReturnValueOnce(false)
    expect(await submitJoinRequest(user, joinForm({ accountHolder: "Neue Ada" }))).toEqual({ ok: true, handle: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) })
  })

  it("protokolliert Fehler und mailt nur nicht-reine Validierungsfehler", async () => {
    const notices = () =>
      sendComposedMail.mock.calls.filter((call) => call[0]?.purpose === "beitritt-fehler")
    installQuery(fresh())
    sendComposedMail.mockClear()
    sendComposedMail.mockResolvedValue(true)
    const entered = joinForm({
      email: "nein",
      feedback: "Hilfe",
      feedbackEmail: "feedback@example.com",
      bic: "WESTGB2L",
    })
    expect((await submitJoinRequest(user, entered)).error).toBe("email")
    expect(notices()).toHaveLength(0)
    const stored = globalThis.__pg.query.mock.calls.find((call) => String(call[0]).includes("beitritt_fehler"))
    expect(stored[1][2]).toContain("feedback@example.com")
    expect(stored[1][2]).toContain("Hilfe")
    expect(stored[1][2]).toContain("WESTGB2L")
    expect(stored[1][2]).toContain("nein")
    expect(stored[1][2]).toContain("Prüfung: email")
    expect(stored[1][2]).toContain(joinCopy("de").emailInvalid)
    expect(stored[1][2]).not.toContain("\nIBAN:")
    expect(stored[1][2]).not.toContain(germanIban)
    expect(stored[1][2]).not.toContain(String(entered.get("seal")))
    expect(stored[1][2]).not.toContain(String(entered.get("nonce")))

    sendComposedMail.mockClear()
    installQuery(fresh())
    expect((await submitJoinRequest(user, joinForm({ email: "nein" }))).error).toBe("email")
    expect(globalThis.__pg.query.mock.calls.some((call) => String(call[0]).includes("beitritt_fehler"))).toBe(true)
    expect(notices()).toHaveLength(0)

    sendComposedMail.mockClear()
    sendComposedMail.mockResolvedValue(true)
    installQuery(fresh())
    const previous = globalThis.__pg.query.getMockImplementation()
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      if (String(text).includes("bank_codes")) throw new Error("db")
      return previous(text, params)
    })
    expect(await submitJoinRequest(user, joinForm())).toEqual({ error: "angaben" })
    expect(notices()).toHaveLength(1)
    expect(notices()[0][0].to).toEqual(["vorsitz@example.de"])
    expect(notices()[0][0].cc).toEqual(["kasse@example.de"])
    expect(notices()[0][0].subject).toBe("Beitrittsformular: Prüfung fehlgeschlagen; Ada Zed")
    expect(notices()[0][0].text).toContain("Ein Beitritt konnte nicht abgeschlossen werden.")
    expect(notices()[0][0].text).not.toContain("Ein Beitrittsformular konnte nicht abgeschlossen werden.")
    expect(notices()[0][0].text).not.toContain(joinCopy("de").angaben)
    expect(notices()[0][0].text).not.toContain("Prüfung:")

    sendComposedMail.mockClear()
    sendComposedMail.mockResolvedValueOnce(false)
    installQuery(fresh())
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      if (String(text).includes("bank_codes")) throw new Error("db")
      return previous(text, params)
    })
    expect(await submitJoinRequest(user, joinForm())).toEqual({ error: "angaben" })
    expect(notices()).toHaveLength(1)

    sendComposedMail.mockClear()
    sendComposedMail.mockResolvedValue(true)
    installQuery(fresh({
      members: [{ payload: encryptMember({ accountHolder: "Ada Zed", email: "", iban: "" }) }],
    }))
    expect((await submitJoinRequest(user, joinForm({ feedbackEmail: "feedback@example.com" }))).error).toBe("abgelehnt")
    expect(notices()).toHaveLength(1)
    expect(notices()[0][0].text).toContain("Ein Beitritt konnte nicht abgeschlossen werden.")
    expect(notices()[0][0].text).not.toContain("Prüfung:")
    expect(notices()[0][0].text).not.toContain("abgelehnt")
    expect(notices()[0][0].text).not.toContain(joinCopy("de").rejected)
    expect(notices()[0][0].text).toContain("ada@example.de")
    expect(notices()[0][0].text).not.toContain("feedback@example.com")

    sendComposedMail.mockClear()
    installQuery(fresh({ counts: [0, 0, 0], replayOutbox: true }))
    sendTemplateMail.mockResolvedValueOnce(true)
    expect(await submitJoinRequest(user, joinForm({ iban: britishIban }))).toEqual({ ok: true, handle: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) })
    expect(sendTemplateMail).toHaveBeenCalledTimes(1)
    expect(notices()).toHaveLength(0)

    sendTemplateMail.mockClear()
    sendTemplateMail.mockResolvedValue(true)
    installQuery(fresh({ counts: [0, 0, 0], replayOutbox: true, staleOutbox: true }))
    expect(await submitJoinRequest(user, joinForm({ iban: britishIban }))).toEqual({ ok: true, handle: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) })
    expect(sendTemplateMail).toHaveBeenCalledTimes(2)
    expect(sendTemplateMail.mock.calls.filter((call) => call[0]?.addresses?.[0] === "ada@example.de")).toHaveLength(1)
    expect(sendTemplateMail.mock.calls.some((call) => call[0]?.addresses?.[0] === "alt@example.de")).toBe(true)
  })

  it("nimmt den Beitritt ohne Feedback-Adresse an", async () => {
    installQuery(fresh({ counts: [0, 0, 0] }))
    sendComposedMail.mockClear()
    sendTemplateMail.mockResolvedValueOnce(true)
    const missing = joinForm()
    expect(missing.get("feedbackEmail")).toBeNull()
    expect(await submitJoinRequest(user, missing)).toEqual({ ok: true, handle: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) })
    installQuery(fresh({ counts: [0, 0, 0] }))
    sendTemplateMail.mockResolvedValueOnce(true)
    expect(await submitJoinRequest(user, joinForm({ feedbackEmail: "   " }))).toEqual({ ok: true, handle: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) })
    expect(sendComposedMail.mock.calls.filter((call) => call[0]?.purpose === "beitritt-fehler")).toHaveLength(0)
  })
})

describe("confirm join", () => {
  it("liest und bestaetigt Entwuerfe und Anfragen", async () => {
    expect(await readJoinRequest("kurz")).toBeNull()
    const data = { accountHolder: "", givenName: "Ada", familyName: "Zed", email: "ada@example.de", contributionCents: 2500, iban: germanIban, joinedOn: "2024-01-02" }
    const token = "c".repeat(32)
    installQuery(fresh({
      drafts: [{ id: 3, payload: encryptMember(data), confirm_expires_at: new Date(Date.now() - 1000).toISOString() }],
    }))
    expect(await readJoinRequest(token)).toBeNull()
    installQuery(fresh({ drafts: [{ id: 3, payload: "kaputt", confirm_expires_at: new Date(Date.now() + 60000).toISOString() }] }))
    expect(await readJoinRequest(token)).toBeNull()
    installQuery(fresh({ drafts: [{ id: 3, payload: encryptMember(data), confirm_expires_at: new Date(Date.now() + 60000).toISOString() }] }))
    expect((await readJoinRequest(token)).accountHolder).toBe("Ada Zed")
    installQuery(fresh({ requests: [{ payload: encryptMember(data), expires_at: new Date(Date.now() - 1000).toISOString() }] }))
    expect(await readJoinRequest(token)).toBeNull()
    installQuery(fresh({ requests: [{ payload: "kaputt", expires_at: new Date(Date.now() + 60000).toISOString() }] }))
    expect(await readJoinRequest(token)).toBeNull()
    installQuery(fresh({ requests: [] }))
    expect(await readJoinRequest(token)).toBeNull()
    installQuery(fresh({ requests: [{ payload: encryptMember({ ...data, accountHolder: "Ada Zed" }), expires_at: new Date(Date.now() + 60000).toISOString() }] }))
    const shown = await readJoinRequest(token)
    expect(shown.ibanMasked).toContain("••••")
    expect(shown.mandate).toMatch(/1Schulverein/)
    expect(shown.mandate).toMatch(/DE64ZZZ00000104062/)
    installQuery(fresh({ requests: [{ payload: encryptMember({ ...data, accountHolder: "Ada Zed", memberNumber: "8" }), expires_at: new Date(Date.now() + 60000).toISOString() }] }))
    expect((await readJoinRequest(token)).mandate).toMatch(/8Schulverein/)
    installQuery(fresh({ requests: [{ payload: encryptMember({}), expires_at: new Date(Date.now() + 60000).toISOString() }] }))
    expect((await readJoinRequest(token)).accountHolder).toBe("")

    expect(await readJoinRequest()).toBeNull()
    expect(await confirmJoinRequest()).toEqual({ error: "ungueltig" })
    expect(await confirmJoinRequest("kurz", "x")).toEqual({ error: "ungueltig" })
    installQuery(fresh({
      drafts: [{ id: 3, payload: encryptMember(data), confirm_expires_at: new Date(Date.now() - 1000).toISOString() }],
    }))
    expect(await confirmJoinRequest(token, "x")).toEqual({ error: "ungueltig" })
    const text = joinMandate({ ...data, accountHolder: "Ada Zed", memberNumber: "1" })
    installQuery(fresh({
      drafts: [{ id: 3, payload: encryptMember(data), confirm_expires_at: new Date(Date.now() + 60000).toISOString() }],
    }))
    expect(await confirmJoinRequest(token, "falsch")).toEqual({ error: "neu" })
    installQuery(fresh({
      drafts: [{ id: 3, payload: encryptMember(data), confirm_expires_at: new Date(Date.now() + 60000).toISOString() }],
    }))
    expect((await confirmJoinRequest(token, mandateHash(text))).ok).toBe(true)
    const draftSave = globalThis.__pg.query.mock.calls.filter((call) => String(call[0]).includes("iban = $5")).at(-1)
    expect(draftSave[1][4]).toBe(germanIban)
    expect(decryptMember(draftSave[1][1]).iban).toBe(germanIban)
    expect(JSON.stringify(globalThis.__pg.query.mock.calls)).toContain(
      "Ada Zed hat die Mitgliedschaft und das Lastschriftmandat per E-Mail bestätigt.",
    )

    installQuery(fresh())
    expect(await confirmJoinRequest(token, mandateHash(text))).toEqual({ error: "ungueltig" })
    installQuery(fresh({
      requests: [{ id: 9, payload: encryptMember(data), expires_at: new Date(Date.now() - 1000).toISOString(), user_id: 4, user_name: "Neu" }],
    }))
    expect(await confirmJoinRequest(token, mandateHash(text))).toEqual({ error: "ungueltig" })
    installQuery(fresh({
      requests: [{ id: 9, payload: encryptMember(data), expires_at: new Date(Date.now() + 60000).toISOString(), user_id: 4, user_name: "Neu" }],
    }))
    expect(await confirmJoinRequest(token, "falsch")).toEqual({ error: "neu" })
    installQuery(fresh({
      requests: [{ id: 9, payload: encryptMember(data), expires_at: new Date(Date.now() + 60000).toISOString(), user_id: 4, user_name: "Neu" }],
      members: [{ payload: encryptMember({ accountHolder: "Jemand", email: "ada@example.de", iban: "" }) }],
    }))
    expect((await confirmJoinRequest(token, mandateHash(text))).ok).toBe(true)
    installQuery(fresh({
      requests: [{ id: 9, payload: encryptMember(data), expires_at: new Date(Date.now() + 60000).toISOString(), user_id: 4, user_name: "Neu" }],
      confirmedMembers: [{ payload: encryptMember({ accountHolder: "Jemand", email: "ada@example.de", iban: "" }) }],
    }))
    expect(await confirmJoinRequest(token, mandateHash(text))).toEqual({ error: "belegt" })
    installQuery(fresh({
      requests: [{ id: 9, payload: encryptMember(data), expires_at: new Date(Date.now() + 60000).toISOString(), user_id: 4, user_name: "Neu" }],
      members: [{ payload: encryptMember({ accountHolder: "Jemand", email: "ada@example.de", iban: "" }) }],
    }))
    joinDuplicateCheckEnabled.mockReturnValueOnce(false)
    expect((await confirmJoinRequest(token, mandateHash(text))).ok).toBe(true)
    installQuery(fresh({
      requests: [{ id: 9, payload: encryptMember(data), expires_at: new Date(Date.now() + 60000).toISOString(), user_id: 4, user_name: "Neu" }],
      memberInsertRows: [{}],
    }))
    expect((await confirmJoinRequest(token, mandateHash(text))).welcome.memberId).toBeNull()
    installQuery(fresh({
      requests: [{ id: 9, payload: encryptMember({ ...data, email: "" }), expires_at: new Date(Date.now() + 60000).toISOString(), user_id: 4, user_name: "Neu" }],
      numbers: [],
    }))
    const saved = joinMandate({ ...data, email: "", accountHolder: "Ada Zed", memberNumber: "1" })
    expect((await confirmJoinRequest(token, mandateHash(saved))).welcome.accountHolder).toBe("")
    const memberInsert = globalThis.__pg.query.mock.calls.filter((call) => String(call[0]).includes("INSERT INTO members")).at(-1)
    expect(memberInsert[1][4]).toBe(germanIban)
    expect(decryptMember(memberInsert[1][0]).iban).toBe(germanIban)
    expect(JSON.stringify(globalThis.__pg.query.mock.calls)).toContain(
      "Ada Zed hat die Mitgliedschaft und das Lastschriftmandat per E-Mail bestätigt.",
    )
    const bare = { contributionCents: 2500 }
    const bareText = joinMandate({ ...bare, memberNumber: "1" })
    installQuery(fresh({
      drafts: [{ id: 3, payload: encryptMember(bare), confirm_expires_at: new Date(Date.now() + 60000).toISOString() }],
    }))
    expect(await confirmJoinRequest(token, mandateHash(bareText))).toEqual({ error: "ungueltig" })
    installQuery(fresh({
      requests: [{ id: 9, payload: encryptMember(bare), expires_at: new Date(Date.now() + 60000).toISOString(), user_id: 4, user_name: "Neu" }],
      numbers: [],
    }))
    expect(await confirmJoinRequest(token, mandateHash(bareText))).toEqual({ error: "ungueltig" })
    const reserved = { ...data, accountHolder: "Ada Zed", memberNumber: "8" }
    const reservedText = joinMandate(reserved)
    installQuery(fresh({
      drafts: [{ id: 3, payload: encryptMember(reserved), confirm_expires_at: new Date(Date.now() + 60000).toISOString() }],
      numbers: [{ id: 3, payload: encryptMember(reserved) }],
    }))
    expect((await confirmJoinRequest(token, mandateHash(reservedText))).ok).toBe(true)
    installQuery(fresh({
      requests: [{ id: 9, payload: encryptMember(reserved), expires_at: new Date(Date.now() + 60000).toISOString(), user_id: 4, user_name: "Neu" }],
      pendingRequests: [
        { id: 9, payload: encryptMember(reserved) },
        { id: 10, payload: encryptMember({ memberNumber: "4" }) },
      ],
    }))
    expect((await confirmJoinRequest(token, mandateHash(reservedText))).ok).toBe(true)
    installQuery(fresh())
    globalThis.__pg.query.mockRejectedValue(new Error("db"))
    expect(await confirmJoinRequest(token, "x")).toEqual({ error: "ungueltig" })
  })
})

describe("resend join confirmation", () => {
  it("sendet denselben Antrag erneut und stellt den alten Link wieder her", async () => {
    const holder = encryptMember({ accountHolder: "Ada Zed", email: "ada@example.com" })
    const handle = "a".repeat(43)
    expect(await readJoinResume("")).toBe("")
    expect(await readJoinResume("kurz")).toBe("")
    installQuery(fresh({
      resumeRows: [{ payload: encryptMember({ email: "ada@example.com", accountHolder: "Ada" }) }],
    }))
    expect(await readJoinResume(handle)).toBe("a***@example.com")
    installQuery(fresh({ resumeRows: [{ payload: encryptMember({ accountHolder: "Ada" }) }] }))
    expect(await readJoinResume(handle)).toBe("")
    installQuery(fresh({ resumeRows: [{ payload: "kaputt" }] }))
    expect(await readJoinResume(handle)).toBe("")
    installQuery(fresh())
    expect(await readJoinResume(handle)).toBe("")
    expect(await resendJoinByHandle("")).toEqual({ error: "keine" })
    expect(await resendJoinByHandle("kurz")).toEqual({ error: "keine" })
    expect(await resendJoinConfirmationById("")).toEqual({ error: "keine" })
    expect(await resendJoinConfirmationById("x")).toEqual({ error: "keine" })
    expect(await resendJoinConfirmationById(1.5)).toEqual({ error: "keine" })
    expect(await resendJoinConfirmationById(0)).toEqual({ error: "keine" })
    expect(await resendJoinConfirmationById(-3)).toEqual({ error: "keine" })
    installQuery(fresh())
    expect(await resendJoinConfirmationById(9)).toEqual({ error: "keine" })
    installQuery(fresh({ pendingRequests: [{ payload: "kaputt" }] }))
    expect(await resendJoinConfirmationById(9)).toEqual({ error: "mail" })
    installQuery(fresh({ pendingRequests: [{ payload: encryptMember({ accountHolder: "Ada" }) }] }))
    expect(await resendJoinConfirmationById(9)).toEqual({ error: "email" })
    const byId = fresh({
      pendingRequests: [{ payload: holder }],
      resendRows: [{ id: 9, payload: holder, confirm_hash: "alt", resend_count: 0 }],
    })
    installQuery(byId)
    expect(await resendJoinConfirmationById(9)).toEqual({ ok: true })
    expect(byId.resent).toBe(1)
    expect(byId.resendHashes[0]).toBe(rateHash("join-mail:ada@example.com"))

    expect(await resendJoinConfirmation("kein")).toEqual({ error: "email" })
    expect(await resendJoinConfirmation("")).toEqual({ error: "email" })

    const missing = fresh()
    installQuery(missing)
    sendTemplateMail.mockClear()
    expect(await resendJoinConfirmation("ada@example.com")).toEqual({ error: "keine" })
    expect(sendTemplateMail).not.toHaveBeenCalled()

    const limited = fresh({
      resendRows: [{ id: 9, payload: holder, confirm_hash: "alt", resend_count: 5 }],
    })
    installQuery(limited)
    expect(await resendJoinConfirmation("ada@example.com")).toEqual({ error: "rate" })
    expect(limited.resent ?? 0).toBe(0)

    const broken = fresh({
      resendRows: [{ id: 9, payload: "kaputt", confirm_hash: "alt", resend_count: 0 }],
    })
    installQuery(broken)
    expect(await resendJoinConfirmation("ada@example.com")).toEqual({ error: "mail" })

    const sent = fresh({
      resendRows: [{ id: 9, payload: holder, confirm_hash: "alt", resend_count: 0 }],
    })
    installQuery(sent)
    expect(await resendJoinConfirmation("Ada@Example.com")).toEqual({ ok: true })
    expect(sent.resendHashes).toEqual([
      rateHash("join-mail:ada@example.com"),
      hashSecret("join-mail:ada@example.com"),
    ])
    expect(sent.resent).toBe(1)
    expect(sent.retired).toBe("beitritt:alt")
    expect(sendTemplateMail).toHaveBeenCalledWith(expect.objectContaining({
      templateId: "beitritt",
      addresses: ["Ada@Example.com"],
    }))

    sendTemplateMail.mockResolvedValueOnce(false)
    const failed = fresh({
      resendRows: [{ id: 9, payload: holder, confirm_hash: "alt", resend_count: 1 }],
    })
    installQuery(failed)
    expect(await resendJoinConfirmation("ada@example.com")).toEqual({ error: "mail" })
    expect(failed.outbox).toBe(true)
    expect(failed.restored).toBeUndefined()

    sendTemplateMail.mockResolvedValueOnce(false)
    const blank = fresh({
      resendRows: [{ id: 9, payload: holder, confirm_hash: "", resend_count: 0 }],
    })
    installQuery(blank)
    expect(await resendJoinConfirmation("ada@example.com")).toEqual({ error: "mail" })
    expect(blank.restored).toBeUndefined()

    const nameless = fresh({
      resendRows: [{ id: 9, payload: encryptMember({ accountHolder: "Ada" }), confirm_hash: "alt", resend_count: 0 }],
    })
    installQuery(nameless)
    expect(await resendJoinByHandle(handle)).toEqual({ error: "email" })
    const again = fresh({
      resendRows: [{ id: 9, payload: holder, confirm_hash: "alt", resend_count: 0 }],
    })
    installQuery(again)
    expect(await resendJoinByHandle(handle)).toEqual({ ok: true })
    expect(again.resent).toBe(1)
    expect(again.retired).toBe("beitritt:alt")

    sendTemplateMail.mockClear()
    const already = fresh({
      resendRows: [{ id: 9, payload: holder, confirm_hash: "alt", resend_count: 0 }],
      mailClaim: { sent_at: "2024-01-01", attempts: 1 },
    })
    installQuery(already)
    expect(await resendJoinConfirmation("ada@example.com")).toEqual({ ok: true })
    expect(sendTemplateMail).not.toHaveBeenCalled()

    const exhausted = fresh({
      resendRows: [{ id: 9, payload: holder, confirm_hash: "alt", resend_count: 0 }],
      mailClaim: { sent_at: null, attempts: 5 },
    })
    installQuery(exhausted)
    expect(await resendJoinConfirmation("ada@example.com")).toEqual({ error: "mail" })
    expect(sendTemplateMail).not.toHaveBeenCalled()

    const missingMail = fresh({
      resendRows: [{ id: 9, payload: holder, confirm_hash: "alt", resend_count: 0 }],
      mailMissing: true,
    })
    installQuery(missingMail)
    expect(await resendJoinConfirmation("ada@example.com")).toEqual({ error: "mail" })
  })
})
