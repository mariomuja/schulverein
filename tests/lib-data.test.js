import { beforeEach, describe, expect, it, vi } from "vitest"
import { accountLinks, requestOrigin } from "../lib/account-links.js"
import { getBoardChromeUser, getJoinUser, getUser, joinRecorder } from "../lib/auth.js"
import { findBankByBlz, findBankByIban, findBicsByIbans } from "../lib/banks.mjs"
import { loadAccounts, loadBoard, listRecentApprovedApplications } from "../lib/board.js"
import { query, withTransaction } from "../lib/db.js"
import { resetBackupAccessColumnCache, resetEmailColumnCache } from "../lib/user-columns.mjs"
import { joinFormQrSvg } from "../lib/form-qr.js"
import { createLoginSession, isJoinLoginToken, tokenMatchesSession } from "../lib/login.js"
import { decryptMember, encryptIban, encryptMember } from "../lib/member-secret.js"
import {
  countMembers,
  ensureMemberNumber,
  familyLetter,
  getMember,
  insertMember,
  listDeletedMembers,
  listMemberRecords,
  compareMembers,
  listMembers,
  listPendingJoins,
  memberDirectory,
  listMembershipEvents,
  markMemberDeleted,
  purgeUnconfirmedMember,
  memberEmailExists,
  memberFromFields,
  memberHolderExists,
  memberIbanExists,
  memberNameExists,
  nextMemberNumber,
  preserveBankData,
  replaceDraftConfirmation,
  restoreMember,
  sealMember,
  splitEmails,
  storedMemberData,
  updateMember,
  withoutBankData,
} from "../lib/members.js"
import {
  applicationVoterEmails,
  getMailTemplate,
  isApplicationVoterRole,
  listMailTemplates,
  sendComposedTemplateMail,
  sendTemplateMail,
  updateMailTemplate,
} from "../lib/outgoing-mail.js"
import { sendComposedMail, sendPlainMail } from "../lib/mail.mjs"
import { hashSecret } from "../lib/secret.js"
import { sealProof } from "../lib/seal.js"
import { resetAppState } from "./helpers.js"

vi.mock("../lib/mail.mjs", () => ({
  sendPlainMail: vi.fn(async () => true),
  sendPlainMails: vi.fn(async (messages) => messages.map(() => true)),
  sendComposedMail: vi.fn(async () => true),
}))

vi.mock("qrcode", () => ({
  default: { toString: vi.fn(async () => "<svg></svg>") },
}))

const germanIban = "DE89370400440532013000"
const britishIban = "GB82WEST12345698765432"

function payload(data) {
  return encryptMember(data)
}

beforeEach(() => {
  resetAppState()
  resetBackupAccessColumnCache()
  resetEmailColumnCache()
  sendPlainMail.mockReset()
  sendPlainMail.mockResolvedValue(true)
  sendComposedMail.mockReset()
  sendComposedMail.mockResolvedValue(true)
})

describe("database transactions", () => {
  it("schreibt fest und rollt zurueck", async () => {
    const done = await withTransaction(async (q) => {
      await q("SELECT 1")
      return "fertig"
    })
    expect(done).toBe("fertig")
    globalThis.__pg.clientQuery.mockImplementation(async (text) => {
      if (text === "ROLLBACK") return { rows: [] }
      if (text === "BEGIN") return { rows: [] }
      throw new Error("kaputt")
    })
    await expect(withTransaction(async () => {
      throw new Error("kaputt")
    })).rejects.toThrow("kaputt")
    globalThis.__pg.clientQuery.mockImplementation(async (text) => {
      if (text === "BEGIN") return { rows: [] }
      if (text === "ROLLBACK") throw new Error("weg")
      return { rows: [] }
    })
    await expect(withTransaction(async () => {
      throw new Error("kaputt")
    })).rejects.toThrow("kaputt")
  })

  it("schreibt fehlgeschlagene abfragen ins protokoll", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      globalThis.__pg.query.mockRejectedValueOnce(Object.assign(new Error("nein"), { code: "42501" }))
      await expect(query("SELECT id FROM members")).rejects.toThrow("nein")
      expect(logged.mock.calls.some((call) => String(call[0]).includes("scope=select members"))).toBe(true)
      expect(logged.mock.calls.some((call) => String(call[0]).includes("code=42501"))).toBe(true)
      globalThis.__pg.query.mockImplementation(async () => {
        throw new Error("weg")
      })
      await expect(query("SELECT 1")).rejects.toThrow("weg")
    } finally {
      logged.mockRestore()
    }
  })
})

describe("sessions", () => {
  function sessions(map, { backupColumn = false } = {}) {
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      const sql = String(text)
      if (sql.includes("column_name = 'backup_access'")) {
        return backupColumn ? { rows: [{ "?column?": 1 }], rowCount: 1 } : { rows: [], rowCount: 0 }
      }
      if (sql.includes("FROM sessions")) {
        const user = map[params[0]]
        return { rows: user ? [user] : [] }
      }
      if (sql.includes("join_link = TRUE")) {
        return { rows: [{ id: 10, join_link: true, name: "Neu" }] }
      }
      return { rows: [] }
    })
  }

  it("liest Beitritt und Vorstand", async () => {
    sessions({})
    expect(await getJoinUser()).toBeNull()
    expect(await getUser()).toBeNull()
    expect(await joinRecorder()).toMatchObject({ id: 10, join_link: true })

    globalThis.__next.cookies.set("sv_join", "join")
    sessions({ [hashSecret("join")]: { id: 10, join_link: true, name: "Neu" } })
    expect(await getJoinUser()).toMatchObject({ id: 10 })
    expect(await getUser()).toBeNull()
    expect(await joinRecorder()).toMatchObject({ id: 10 })

    globalThis.__next.cookies.set("sv_join", "board")
    globalThis.__next.cookies.set("sv_session", "legacy")
    sessions({
      [hashSecret("board")]: { id: 1, join_link: false, name: "Ada" },
      [hashSecret("legacy")]: { id: 10, join_link: true, name: "Neu" },
    })
    expect(await getJoinUser()).toMatchObject({ id: 10 })

    globalThis.__next.cookies.delete("sv_join")
    sessions({ [hashSecret("legacy")]: { id: 1, join_link: false, name: "Ada" } })
    expect(await getJoinUser()).toBeNull()
    expect(await getUser()).toMatchObject({ id: 1 })

    sessions({ [hashSecret("legacy")]: { id: 10, join_link: true } })
    expect(await getUser()).toBeNull()

    globalThis.__next.cookies.set("sv_session", "with-backup")
    resetBackupAccessColumnCache()
    sessions(
      { [hashSecret("with-backup")]: { id: 4, join_link: false, name: "Bo", backup_access: "write" } },
      { backupColumn: true }
    )
    expect(await getUser()).toMatchObject({ id: 4, backup_access: "write" })
    expect(
      globalThis.__pg.query.mock.calls.some((call) =>
        String(call[0]).includes("login_token IS NOT NULL")
      )
    ).toBe(true)

    globalThis.__next.cookies.set("sv_session", "legacy")
    sessions({ [hashSecret("legacy")]: { id: 1, join_link: false, name: "Ada" } })
    expect(await getBoardChromeUser()).toMatchObject({ id: 1 })
    globalThis.__next.headers.set("x-login-token", "a".repeat(20))
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      const sql = String(text)
      if (sql.includes("column_name = 'backup_access'")) return { rows: [], rowCount: 0 }
      if (sql.includes("FROM sessions")) {
        return { rows: [{ id: 1, join_link: false, name: "Ada" }] }
      }
      if (sql.includes("login_token = $2")) return { rows: [] }
      return { rows: [] }
    })
    expect(await getBoardChromeUser()).toBeNull()
    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("column_name = 'backup_access'")) return { rows: [], rowCount: 0 }
      if (sql.includes("FROM sessions")) {
        return { rows: [{ id: 1, join_link: false, name: "Ada" }] }
      }
      if (sql.includes("login_token = $2")) return { rows: [{ id: 1 }] }
      return { rows: [] }
    })
    expect(await getBoardChromeUser()).toMatchObject({ id: 1 })
    globalThis.__next.headers.delete("x-login-token")
    globalThis.__next.cookies.delete("sv_session")
    expect(await getBoardChromeUser()).toBeNull()

    globalThis.__pg.query.mockResolvedValue({ rows: [] })
    expect(await joinRecorder()).toBeNull()
    globalThis.__pg.query.mockResolvedValue({ rows: [{ id: 3, join_link: false }] })
    expect(await joinRecorder()).toBeNull()

    globalThis.__next.cookies.clear()
    globalThis.__pg.query.mockRejectedValueOnce(new Error('column "members_access" does not exist'))
    expect(await joinRecorder()).toBeNull()
  })
})

describe("banks and login", () => {
  it("findet Banken nur fuer deutsche IBAN", async () => {
    expect(await findBankByBlz("123")).toBeNull()
    globalThis.__pg.query.mockResolvedValue({ rows: [{}] })
    expect(await findBankByBlz("20050550")).toBeNull()
    globalThis.__pg.query.mockResolvedValue({ rows: [{ bic: "HASPDEHH", name: "Haspa" }] })
    expect(await findBankByBlz("20050550")).toEqual({ bic: "HASPDEHH", name: "Haspa" })
    expect(await findBankByIban(britishIban)).toBeNull()
    expect((await findBankByIban(germanIban)).name).toBe("Haspa")
    expect(await findBicsByIbans(["nein", britishIban])).toEqual(new Map())
    globalThis.__pg.query.mockResolvedValue({ rows: [{ blz: "37040044", bic: "" }, { blz: "37040044", bic: "COBADEFF" }] })
    const found = await findBicsByIbans([germanIban, `${germanIban.slice(0, 4)} ${germanIban.slice(4)}`, "kurz"])
    expect(found.get(germanIban)).toBe("COBADEFF")
  })

  it("legt Sitzungen an", async () => {
    expect(await isJoinLoginToken("kurz")).toBe(false)
    globalThis.__pg.query.mockResolvedValue({ rows: [] })
    expect(await isJoinLoginToken("a".repeat(20))).toBe(false)
    globalThis.__pg.query.mockResolvedValue({ rows: [{ join_link: true }] })
    expect(await isJoinLoginToken("a".repeat(20))).toBe(true)
    expect(await tokenMatchesSession(null, "a".repeat(20))).toBe(false)
    expect(await tokenMatchesSession({ id: 1 }, "kurz")).toBe(false)
    globalThis.__pg.query.mockResolvedValue({ rows: [] })
    expect(await tokenMatchesSession({ id: 1 }, "a".repeat(20))).toBe(false)
    globalThis.__pg.query.mockResolvedValue({ rows: [{ id: 1 }] })
    expect(await tokenMatchesSession({ id: 1 }, "a".repeat(20))).toBe(true)
    expect(await createLoginSession("kurz")).toBeNull()
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [] })
    expect(await createLoginSession("b".repeat(20))).toBeNull()
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ id: 10, join_link: true }] })
      .mockResolvedValueOnce({ rows: [{ login_count: 1, token_hint_pending: true }] })
      .mockResolvedValueOnce({ rows: [] })
    const joined = await createLoginSession("b".repeat(20))
    expect(joined.join).toBe(true)
    expect(joined.showTokenHint).toBe(false)
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ id: 2, join_link: false }] })
      .mockResolvedValueOnce({ rows: [{ login_count: 10, token_hint_pending: false }] })
      .mockResolvedValueOnce({ rows: [] })
    expect((await createLoginSession("c".repeat(20))).showTokenHint).toBe(true)
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ id: 2, join_link: false }] })
      .mockResolvedValueOnce({ rows: [{}] })
      .mockResolvedValueOnce({ rows: [] })
    expect((await createLoginSession("d".repeat(20))).showTokenHint).toBe(false)
  })
})

describe("origin and mail templates", () => {
  it("baut Links und rendert Vorlagen", async () => {
    globalThis.__next.headers.set("x-forwarded-host", "schulverein.vercel.app")
    globalThis.__next.headers.set("x-forwarded-proto", "https")
    expect(await requestOrigin()).toBe("https://schulverein.vercel.app")
    globalThis.__next.headers.clear()
    globalThis.__next.headers.set("host", "localhost:3000")
    expect(await requestOrigin()).toBe("http://localhost:3000")
    globalThis.__next.headers.set("host", "verein.example")
    expect(await requestOrigin()).toBe("https://schulverein.vercel.app")
    globalThis.__next.headers.clear()
    expect(await requestOrigin()).toBe("https://schulverein.vercel.app")
    process.env.APP_URL = "https://verein.example"
    expect(await requestOrigin()).toBe("https://verein.example")
    delete process.env.APP_URL

    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("FROM users")) {
        return {
          rows: [
            { id: 1, name: "Ada", email: " ada@example.de ", role_label: "Vorsitz", can_write: true, members_access: "write", has_voted: true, token_active: true, join_link: false, changes_access: "write", stats_access: "none" },
            { id: 2, name: "Bea", email: null, role_label: "Kasse", can_write: false, members_access: "read", has_voted: false, token_active: false, join_link: false, emails_access: "none", ledger_access: "none" },
            { id: 3, name: "Cleo", role_label: "Beirat", can_write: false, members_access: "sonst", has_voted: false, token_active: false, join_link: false, documents_access: "none", mails_access: "none", applications_access: "none" },
            { id: 10, name: "Neu", role_label: "Link", can_write: false, members_access: "read", has_voted: false, token_active: true, join_link: true },
          ],
        }
      }
      return { rows: [], rowCount: 1 }
    })
    const links = await accountLinks()
    expect(links.map((item) => item.id)).toEqual([1, 2, 3])
    expect(links[0].email).toBe("ada@example.de")
    expect(links[1].email).toBe("")
    expect(links[2].email).toBe("")

    resetEmailColumnCache()
    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("column_name = 'email'")) return { rows: [], rowCount: 0 }
      if (sql.includes("FROM users")) {
        return {
          rows: [
            { id: 1, name: "Ada", role_label: "Vorsitz", can_write: true, members_access: "write", has_voted: false, token_active: true, join_link: false },
          ],
        }
      }
      return { rows: [], rowCount: 0 }
    })
    globalThis.__pg.query.mockClear()
    const withoutEmail = await loadAccounts()
    expect(withoutEmail[0].email).toBeUndefined()
    const accountsSql = String(
      globalThis.__pg.query.mock.calls.find(([sql]) => String(sql).includes("FROM users u"))[0]
    )
    expect(accountsSql).toMatch(/SELECT u\.id, u\.name,/)
    expect(accountsSql).not.toMatch(/u\.name,\s*u\.email/)
    expect(links[0].documentsAccess).toBe("write")
    expect(links[0].mailsAccess).toBe("write")
    expect(links[0].emailsAccess).toBe("read")
    expect(links[0].changesAccess).toBe("read")
    expect(links[0].statsAccess).toBe("none")
    expect(links[1].membersAccess).toBe("read")
    expect(links[1].emailsAccess).toBe("none")
    expect(links[0].ledgerAccess).toBe("read")
    expect(links[1].ledgerAccess).toBe("none")
    expect(links[1].changesAccess).toBe("read")
    expect(links[1].statsAccess).toBe("read")
    expect(links[0].applicationsAccess).toBe("write")
    expect(links[0].canWrite).toBe(true)
    expect(links[1].applicationsAccess).toBe("read")
    expect(links[1].canWrite).toBe(false)
    expect(links[2].membersAccess).toBe("none")
    expect(links[2].documentsAccess).toBe("none")
    expect(links[2].mailsAccess).toBe("none")
    expect(links[2].applicationsAccess).toBe("none")

    globalThis.__pg.query.mockRejectedValueOnce(new Error("fehlt"))
    const defaults = await listMailTemplates()
    expect(defaults[0].id).toBe("beitritt")
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [{ id: "beitritt", subject: "Guten Tag {Vorname},", body: "Hallo" }],
    })
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 1 })
    const updated = await listMailTemplates()
    expect(updated.find((item) => item.id === "beitritt").subject).toBe("Liebes Mitglied,")
    // Vorlagen tab is source of truth: custom body is kept (not replaced by defaults).
    expect(updated.find((item) => item.id === "beitritt").body).toBe("Hallo")
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [{ id: "beitritt", subject: "Liebes Mitglied,", body: "Der Button heißt „zahlungspflichtig bestellen“." }],
    })
    expect((await listMailTemplates()).find((item) => item.id === "beitritt").body).toContain("zahlungspflichtig bestellen")
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [{ id: "beitritt", subject: "Liebes Mitglied,", body: "   " }],
    })
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 1 })
    expect((await listMailTemplates()).find((item) => item.id === "beitritt").body).toContain("zahlungspflichtig bestellen")
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [
        {
          id: "neues-mitglied",
          subject: "Neues Mitglied: {Kontoinhaber}",
          body: "wir haben ein neues Mitglied :-) :-)\n{Anzahl}",
        },
      ],
    })
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 1 })
    const neues = (await listMailTemplates()).find((item) => item.id === "neues-mitglied")
    expect(neues.body).toContain(":-)")
    expect(neues.body).not.toMatch(/:-\)\s*:-\)/)
    expect(neues.body).toContain("{Anzahl}")
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [
        {
          id: "neues-mitglied",
          subject: "Neues Mitglied: {Kontoinhaber}",
          body: "Mit Dir hat der Verein undefined Mitglieder.",
        },
      ],
    })
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 1 })
    const repaired = (await listMailTemplates()).find((item) => item.id === "neues-mitglied")
    expect(repaired.body).toContain("{Anzahl}")
    expect(repaired.body).not.toMatch(/undefined\s+Mitglieder/i)
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [
        {
          id: "neues-mitglied",
          subject: "Neues Mitglied: {Kontoinhaber}",
          body: "Kein Platzhalter mehr.",
        },
      ],
    })
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 1 })
    const restored = (await listMailTemplates()).find((item) => item.id === "neues-mitglied")
    expect(restored.body).toContain("{Anzahl}")
    expect(restored.body).not.toBe("Kein Platzhalter mehr.")
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [{ id: "willkommen", subject: "Bleibt", body: "Bleibt" }],
    })
    expect((await listMailTemplates()).find((item) => item.id === "willkommen").body).toBe("Bleibt")
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [{ id: "austritt", subject: "Bestätigung deines Austritts", body: "Weg" }],
    })
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 1 })
    expect((await listMailTemplates()).find((item) => item.id === "austritt").subject).toBe(
      "Bestätigung deines Austritts: {Kontoinhaber}"
    )
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [{ id: "antrag-genehmigt", subject: "Ihr Förderantrag wurde genehmigt", body: "Ok" }],
    })
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 1 })
    expect((await listMailTemplates()).find((item) => item.id === "antrag-genehmigt").subject).toBe(
      "Ihr Förderantrag wurde genehmigt: {Zweck}"
    )
    expect(await getMailTemplate("fehlt")).toBeNull()
    expect(await updateMailTemplate("fehlt", "A", "B")).toBe(false)
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 0 })
    expect(await updateMailTemplate("beitritt", "A", "B")).toBe(false)
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 1 })
    expect(await updateMailTemplate("beitritt", "A", "B")).toBe(true)
    const saved = String(globalThis.__pg.query.mock.calls.at(-1)[0])
    expect(saved).toContain("ON CONFLICT")
    expect(globalThis.__pg.query.mock.calls.at(-1)[1][1]).toBe("Mitgliedschaft bestätigen")
    expect(await sendTemplateMail({ templateId: "fehlt", addresses: ["a@b.de"], values: {} })).toBe(false)
    globalThis.__pg.query.mockRejectedValue(new Error("fehlt"))
    expect(await sendTemplateMail({ templateId: "beitritt", addresses: [], values: {} })).toBe(false)
    sendPlainMail.mockResolvedValue(false)
    expect(await sendTemplateMail({ templateId: "beitritt", addresses: ["a@b.de"], values: { Link: "https://example.test" } })).toBe(false)
    sendPlainMail.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    expect(await sendTemplateMail({
      templateId: "beitritt",
      addresses: ["a@b.de", "b@b.de"],
      values: { Link: "https://example.test" },
    })).toBe("partial")
    sendPlainMail.mockResolvedValue(true)
    expect(await sendTemplateMail({
      templateId: "beitritt",
      addresses: ["a@b.de"],
      values: { Link: "https://example.test" },
    })).toBe(true)
    const mailed = sendPlainMail.mock.calls.at(-1)[0]
    expect(mailed.html).toContain('<a href="https://example.test">https://example.test</a>')
    expect(
      await sendTemplateMail({
        templateId: "beitritt",
        addresses: ["a@b.de"],
        cc: [null, "", "schulverein@gymnasium-heidberg.de", "a@b.de"],
        values: { Link: "https://example.test" },
      })
    ).toBe(true)
    expect(sendPlainMail.mock.calls.at(-1)[0].cc).toBe("schulverein@gymnasium-heidberg.de")
    expect(
      await sendTemplateMail({
        templateId: "beitritt",
        addresses: ["a@b.de"],
        cc: "schulverein@gymnasium-heidberg.de",
        values: { Link: "https://example.test" },
      })
    ).toBe(true)
    expect(sendPlainMail.mock.calls.at(-1)[0].cc).toBe("schulverein@gymnasium-heidberg.de")
    expect(await sendTemplateMail({ templateId: "beitritt", addresses: "a@b.de", values: {} })).toBe(false)
    globalThis.__pg.query.mockImplementation(async () => ({
      rows: [{ id: "beitritt", subject: " ", body: " " }],
      rowCount: 1,
    }))
    expect(await sendTemplateMail({ templateId: "beitritt", addresses: ["a@b.de"], values: {} })).toBe(false)

    expect(isApplicationVoterRole("Vorsitzender und Schatzmeister")).toBe(true)
    expect(isApplicationVoterRole("Stellvertretende Vorsitzende")).toBe(true)
    expect(isApplicationVoterRole("Beisitzer im Vorstand")).toBe(true)
    expect(isApplicationVoterRole("Kassenprüfung")).toBe(false)
    expect(isApplicationVoterRole("")).toBe(false)
    expect(isApplicationVoterRole(null)).toBe(false)
    expect(isApplicationVoterRole(undefined)).toBe(false)
    expect(isApplicationVoterRole("   ")).toBe(false)

    resetEmailColumnCache()
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("column_name = 'email'")) return { rows: [{ "?column?": 1 }], rowCount: 1 }
      if (String(text).includes("FROM users") && String(text).includes("role_label")) {
        return {
          rows: [
            { email: "vorsitz@example.de", role_label: "Vorsitzender" },
            { email: "bei@example.de", role_label: "Beisitzer" },
            { email: "kasse@example.de", role_label: "Kassenprüfung" },
            { email: "vorsitz@example.de", role_label: "Stellvertretende Vorsitzende" },
            { email: "nope", role_label: "Beisitzer" },
            { email: null, role_label: "Beisitzer" },
          ],
        }
      }
      return { rows: [], rowCount: 0 }
    })
    expect(await applicationVoterEmails()).toEqual(["vorsitz@example.de", "bei@example.de"])

    resetEmailColumnCache()
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("column_name = 'email'")) return { rows: [], rowCount: 0 }
      return { rows: [], rowCount: 0 }
    })
    expect(await applicationVoterEmails()).toEqual([])

    globalThis.__pg.query.mockRejectedValue(new Error("fehlt"))
    sendComposedMail.mockClear()
    expect(
      await sendComposedTemplateMail({
        templateId: "neuer-antrag",
        to: ["vorsitz@example.de"],
        cc: ["bei@example.de"],
        values: {
          Datum: "06.05.24",
          Antragsteller: "ada@example.de",
          Zweck: "Bücher",
          Betrag: "12,50 €",
        },
      })
    ).toBe(true)
    expect(sendComposedMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ["vorsitz@example.de"],
        cc: ["bei@example.de"],
        purpose: "neuer-antrag",
      })
    )
    expect(await sendComposedTemplateMail({ templateId: "fehlt", to: ["a@b.de"], values: {} })).toBe(false)
    expect(await sendComposedTemplateMail({ templateId: "neuer-antrag", to: ["nope"], values: {} })).toBe(false)

    globalThis.__pg.query.mockImplementation(async () => ({
      rows: [{ id: "neuer-antrag", subject: " ", body: " " }],
      rowCount: 1,
    }))
    expect(
      await sendComposedTemplateMail({
        templateId: "neuer-antrag",
        to: "vorsitz@example.de",
        cc: "bei@example.de",
        values: {},
      })
    ).toBe(false)

    globalThis.__pg.query.mockRejectedValue(new Error("fehlt"))
    sendComposedMail.mockClear()
    expect(
      await sendComposedTemplateMail({
        templateId: "neuer-antrag",
        to: [null, "vorsitz@example.de"],
        cc: [null, "", "bei@example.de"],
        values: {
          Datum: "06.05.24",
          Antragsteller: "ada@example.de",
          Zweck: "Bücher",
          Betrag: "12,50 €",
        },
      })
    ).toBe(true)
    expect(sendComposedMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ["vorsitz@example.de"],
        cc: ["bei@example.de"],
      })
    )
    sendComposedMail.mockClear()
    expect(
      await sendComposedTemplateMail({
        templateId: "neuer-antrag",
        to: "vorsitz@example.de",
        cc: null,
        values: {
          Datum: "06.05.24",
          Antragsteller: "ada@example.de",
          Zweck: "Bücher",
          Betrag: "12,50 €",
        },
      })
    ).toBe(true)
    expect(sendComposedMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ["vorsitz@example.de"],
        cc: [],
      })
    )
    sendComposedMail.mockClear()
    expect(
      await sendComposedTemplateMail({
        templateId: "neuer-antrag",
        to: "vorsitz@example.de",
        cc: "",
        values: {
          Datum: "06.05.24",
          Antragsteller: "ada@example.de",
          Zweck: "Bücher",
          Betrag: "12,50 €",
        },
      })
    ).toBe(true)
    expect(sendComposedMail.mock.calls.at(-1)[0].cc).toEqual([])
    globalThis.__pg.query.mockImplementation(async () => ({
      rows: [{ id: "neuer-antrag", subject: "", body: "Hallo" }],
      rowCount: 1,
    }))
    expect(
      await sendComposedTemplateMail({
        templateId: "neuer-antrag",
        to: "vorsitz@example.de",
        values: {},
      })
    ).toBe(false)
  })
})

describe("qr", () => {
  it("nimmt nur ein SVG ohne Skript", async () => {
    const QRCode = (await import("qrcode")).default
    QRCode.toString.mockResolvedValueOnce("<?xml version=\"1.0\"?><svg></svg>")
    expect(await joinFormQrSvg()).toBe("<svg></svg>")
    QRCode.toString.mockResolvedValueOnce("<svg><script></script></svg>")
    expect(await joinFormQrSvg()).toBe("")
    QRCode.toString.mockResolvedValueOnce("kein svg")
    expect(await joinFormQrSvg()).toBe("")
  })
})

describe("members and board", () => {
  function asJoin() {
    globalThis.__next.cookies.set("sv_join", "join")
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      if (String(text).includes("FROM sessions") && params?.[0] === hashSecret("join")) {
        return { rows: [{ id: 10, join_link: true }] }
      }
      return { rows: [], rowCount: 0 }
    })
  }

  it("verwaltet Mitgliedsdaten", async () => {
    expect(withoutBankData(null)).toBeNull()
    expect(withoutBankData({ iban: "DE", mandateText: "x", name: "Ada" })).toEqual({ name: "Ada" })
    expect(storedMemberData(null)).toBeNull()
    expect(storedMemberData({ memberNumber: "7", mandateId: "M-1" })).toEqual({ memberNumber: "7" })
    expect(preserveBankData({ name: "Ada" }, null)).toMatchObject({ bic: "", mandateText: "" })
    expect(preserveBankData({ name: "Ada" }, { iban: germanIban, mandateAcceptedAt: "2026-01-01" }).iban).toBe(germanIban)
    expect(compareMembers({ givenName: "Ada" }, {})).toBeGreaterThan(0)
    expect(compareMembers({ accountHolder: "Ada" }, {})).toBeGreaterThan(0)
    expect(compareMembers({ accountHolder: "Dr. Esther Maria Quante" }, { familyName: "Dahl" })).toBeGreaterThan(0)
    expect(familyLetter("Dr. Esther Maria Quante")).toBe("D")
    expect(compareMembers({ familyName: "Quante", givenName: "Clara" }, { accountHolder: "Dr. Esther Maria Quante" })).toBeGreaterThan(0)
    expect(familyLetter()).toBe("")
    expect(familyLetter("")).toBe("")
    expect(familyLetter("äpfel")).toBe("A")
    expect(familyLetter("öl")).toBe("O")
    expect(familyLetter("über")).toBe("U")
    expect(familyLetter("ß")).toBe("S")
    expect(familyLetter("1")).toBe("")
    expect(splitEmails("a@b.de, nein; c@d.de")).toEqual(["a@b.de", "c@d.de"])
    expect(splitEmails(null)).toEqual([])

    const ada = payload({ memberNumber: "2", givenName: "Ada", familyName: "Zed", email: "ada@example.de", iban: germanIban, accountHolder: "Ada Zed", joinedOn: "2024-01-01" })
    const bad = "kein-schluesseltext"
    function memberQuery(rows) {
      globalThis.__pg.query.mockImplementation(async (text) => {
        if (String(text).includes("join_requests")) return { rows: [] }
        return { rows }
      })
    }
    memberQuery([{ id: 1, payload: ada }, { id: 2, payload: bad }])
    const kept = await ensureMemberNumber({ memberNumber: "2" }, globalThis.__pg.query, 1)
    expect(kept.memberNumber).toBe("2")
    const next = await ensureMemberNumber({ memberNumber: "2" })
    expect(next.memberNumber).toBe("3")
    memberQuery([{ id: 4, payload: payload({}) }])
    expect((await ensureMemberNumber({})).memberNumber).toBe("1")
    memberQuery([])
    expect(await nextMemberNumber()).toBe("1")
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("join_requests")) return { rows: [{ payload: bad }, { payload: ada }] }
      return { rows: [] }
    })
    expect((await ensureMemberNumber({})).memberNumber).toBe("3")
    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("join_requests")) {
        return { rows: [{ id: 9, payload: ada }, { id: 10, payload: payload({ memberNumber: "5" }) }] }
      }
      if (sql.includes("INSERT INTO member_numbers")) return { rows: [{ number: 1 }], rowCount: 1 }
      return { rows: [] }
    })
    expect((await ensureMemberNumber({ memberNumber: "2" }, globalThis.__pg.query, null, 9)).memberNumber).toBe("2")
    expect((await ensureMemberNumber({ memberNumber: "5" }, globalThis.__pg.query, null, 9)).memberNumber).toBe("6")
    expect(await memberNameExists("", "Zed")).toBe(false)
    globalThis.__pg.query.mockResolvedValue({ rows: [{ id: 1, payload: ada }, { id: 2, payload: bad }] })
    expect(await memberNameExists("Ada", "Zed", 1)).toBe(false)
    expect(await memberNameExists("Ada", "Zed")).toBe(true)
    expect(await memberEmailExists("nein")).toBe(false)
    expect(await memberEmailExists("ada@example.de")).toBe(true)
    expect(String(globalThis.__pg.query.mock.calls.at(-1)[0])).not.toContain("confirmed_at")
    expect(await memberEmailExists("ada@example.de", { confirmedOnly: true })).toBe(true)
    expect(String(globalThis.__pg.query.mock.calls.at(-1)[0])).toContain("confirmed_at IS NOT NULL")
    expect(await memberIbanExists(germanIban, { confirmedOnly: true })).toBe(true)
    expect(await memberHolderExists("Ada Zed", { confirmedOnly: true })).toBe(true)
    expect(await memberIbanExists("")).toBe(false)
    expect(await memberIbanExists(germanIban)).toBe(true)
    expect(await memberHolderExists("")).toBe(false)
    expect(await memberHolderExists("Ada Zed")).toBe(true)
    globalThis.__pg.query.mockResolvedValue({ rows: [{ payload: bad }, { payload: payload({ givenName: "Ada", familyName: "Zed", accountHolder: "" }) }] })
    expect(await memberHolderExists("Ada Zed")).toBe(true)
    globalThis.__pg.query.mockResolvedValue({ rows: [{ payload: payload({ givenName: "Ada", familyName: "Zed", accountHolder: "anders" }) }] })
    expect(await memberHolderExists("Zed Ada")).toBe(true)
    globalThis.__pg.query.mockResolvedValue({ rows: [{ payload: payload({ givenName: "Ada", familyName: "Zed", accountHolder: "anders" }) }] })
    expect(await memberHolderExists("Zed, Ada")).toBe(true)
    globalThis.__pg.query.mockResolvedValue({ rows: [{ payload: bad }] })
    expect(await memberHolderExists("niemand")).toBe(false)
    globalThis.__pg.query.mockResolvedValue({ rows: [{ payload: bad }] })
    expect(await memberEmailExists("ada@example.de")).toBe(false)
    expect(await memberIbanExists(germanIban)).toBe(false)
    globalThis.__pg.query.mockResolvedValue({ rows: [{ id: 1, payload: ada }, { id: 2, payload: bad }] })
    globalThis.__pg.query.mockResolvedValue({ rows: [] })
    expect(await countMembers()).toBe(0)
    globalThis.__pg.query.mockResolvedValue({ rows: [{ count: 4 }] })
    expect(await countMembers()).toBe(4)

    expect(memberFromFields({ accountHolder: "", contribution: "25", ibanRequired: false })).toBeNull()
    expect(memberFromFields({ accountHolder: "Ada", contribution: "10", ibanRequired: false })).toBeNull()
    expect(memberFromFields({ accountHolder: "Ada", contribution: "0,01", minimumCents: 1, ibanRequired: false }).contributionCents).toBe(1)
    expect(memberFromFields({ accountHolder: "Ada", contribution: "1000,01", ibanRequired: false })).toBeNull()
    expect(memberFromFields({ accountHolder: "Ada", contribution: "25", email: "kaputt", ibanRequired: false })).toBeNull()
    expect(memberFromFields({ accountHolder: "Ada", contribution: "25", iban: "DE00" })).toBeNull()
    expect(memberFromFields({ accountHolder: "Ada", contribution: "25", iban: britishIban, bic: "NEIN" })).toBeNull()
    expect(memberFromFields({ accountHolder: "Ada", contribution: "25", joinedOn: "gestern", ibanRequired: false })).toBeNull()
    expect(memberFromFields({
      accountHolder: "Ada Zed",
      contribution: "25",
      iban: britishIban,
      bic: "WESTGB2L",
      joinedOn: "",
    }).joinedOn).toBe("")
    expect(memberFromFields({
      accountHolder: "Ada Zed",
      contribution: "25",
      joinedOn: "2024-01-02",
    })).toBeNull()
    const created = memberFromFields({
      accountHolder: "Ada Zed",
      contribution: "25",
      iban: britishIban,
      bic: "westgb2l",
      email: "ada@example.de",
      joinedOn: "2024-01-02",
    })
    expect(created.bic).toBe("WESTGB2L")
    expect(created.iban).toBe(britishIban)

    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("INSERT INTO members")) return { rows: [{ id: 8 }], rowCount: 1 }
      if (sql.includes("INSERT INTO member_numbers")) return { rows: [{ number: 1 }], rowCount: 1 }
      if (sql.includes("FROM member_numbers")) return { rows: [], rowCount: 0 }
      if (sql.includes("UPDATE members") && sql.includes("confirm_hash")) {
        return { rows: [], rowCount: 1 }
      }
      return { rows: [], rowCount: 0 }
    })
    expect(await insertMember(1, created, { draft: true, confirmHash: "h", note: "" })).toBe(8)
    expect(await insertMember(1, created, { note: "Hinweis" })).toBe(8)
    expect(await insertMember(1, { ...created, mandateId: "M-1" })).toBe(8)
    const sealed = sealMember({ ...created, memberNumber: "7", mandateId: "M-1" })
    expect(decryptMember(sealed.payload).mandateId).toBeUndefined()
    expect(decryptMember(sealed.payload).memberNumber).toBe("7")
    expect(await replaceDraftConfirmation(8, created, "h", "")).toBe(true)
    globalThis.__pg.query.mockResolvedValue({ rowCount: 0 })
    expect(await updateMember(8, created)).toBe(false)
    expect(await markMemberDeleted(8)).toBe(false)
    expect(await restoreMember(8)).toBe(false)
    expect(await purgeUnconfirmedMember(8)).toBe(false)
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [], rowCount: 1 })
    expect(await purgeUnconfirmedMember(3)).toBe(true)

    asJoin()
    await expect(listMembers()).rejects.toThrow("forbidden")
    await expect(listPendingJoins()).rejects.toThrow("forbidden")
    await expect(listMemberRecords()).rejects.toThrow("forbidden")
    await expect(listDeletedMembers()).rejects.toThrow("forbidden")
    await expect(memberDirectory()).rejects.toThrow("forbidden")
    await expect(getMember(1)).rejects.toThrow("forbidden")
    await expect(listMembershipEvents()).rejects.toThrow("forbidden")
    await expect(loadBoard()).rejects.toThrow("forbidden")
    await expect(loadAccounts()).rejects.toThrow("forbidden")
  })

  it("listet Mitglieder und Antraege", async () => {
    const ada = payload({ memberNumber: "2", givenName: "Bea", familyName: "Ahl", email: "b@e.de", accountHolder: "Bea Ahl", bic: "HASPDEHH", iban: germanIban, joinedOn: "2024-05-01", mandateId: "M-1" })
    const cleo = payload({ memberNumber: "1", givenName: "Ada", familyName: "Ahl", email: "", accountHolder: "Zed", joinedOn: "" })
    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("WHERE id = $1")) return { rows: [] }
      if (sql.includes("deleted_at IS NOT NULL")) {
        return { rows: [{ id: 3, payload: ada }, { id: 4, payload: "kaputt" }] }
      }
      if (sql.includes("SELECT payload, deleted_at")) {
        return { rows: [{ payload: ada, deleted_at: "kein-datum" }, { payload: payload({}), deleted_at: null }, { payload: "kaputt", deleted_at: new Date("2025-06-01T12:00:00Z") }] }
      }
      if (sql.includes("confirmed_at IS NOT NULL")) {
        return { rows: [{ id: 1, payload: ada, confirmed_at: "2024-01-01", confirmation_note: null }, { id: 9, payload: "kaputt", confirmed_at: "2024-01-01" }] }
      }
      if (sql.includes("deleted_at IS NULL")) {
        return {
          rows: [
            { id: 1, payload: ada, confirmed_at: null, confirmation_note: "offen" },
            { id: 2, payload: cleo },
            { id: 6, payload: payload({ accountHolder: "Nur Konto" }) },
            { id: 7, payload: payload({}) },
            { id: 8, payload: payload({}) },
            { id: 5, payload: "kaputt" },
            { id: 11, payload: payload({ accountHolder: "Dr. Esther Maria Quante", familyName: "", givenName: "" }), confirmed_at: "2024-01-01" },
          ],
        }
      }
      return { rows: [], rowCount: 0 }
    })
    const visible = await listMembers()
    expect(visible.some((member) => member.unreadable)).toBe(true)
    expect(visible.find((member) => member.id === 1).draft).toBe(true)
    expect(visible.find((member) => member.id === 2).draft).toBe(false)
    expect(visible.find((member) => member.id === 11).letter).toBe("Q")
    expect(visible.find((member) => member.id === 1).mandateId).toBe("2Schulverein")
    const full = await listMemberRecords()
    expect(full).toHaveLength(1)
    expect(full[0].iban).toBe(germanIban)
    expect(full[0].mandateId).toBe("2Schulverein")
    const deleted = await listDeletedMembers()
    expect(deleted.some((member) => member.unreadable)).toBe(true)
    const events = await listMembershipEvents()
    expect(events.some((event) => event.joinedOn === "2024-05-01")).toBe(true)
    expect(events.some((event) => event.leftOn === "")).toBe(true)
    expect(await getMember(1)).toBeNull()
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("WHERE id = $1")) return { rows: [{ id: 1, payload: "kaputt", confirmed_at: "2024-01-01" }] }
      return { rows: [] }
    })
    expect(await getMember(1)).toBeNull()
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("WHERE id = $1")) {
        return { rows: [{ id: 1, payload: ada, confirmed_at: "2024-01-01", confirmation_note: "" }] }
      }
      return { rows: [] }
    })
    expect((await getMember(1)).accountHolder).toBe("Bea Ahl")
    expect((await getMember(1)).mandateId).toBe("2Schulverein")

    const openJoin = payload({
      accountHolder: "Dr. Esther Maria Quante",
      familyName: "",
      givenName: "",
      email: "a@b.de",
      memberNumber: "4",
      contributionCents: 2500,
    })
    const namedJoin = payload({
      accountHolder: "Ada Ahl",
      familyName: "Ahl",
      givenName: "Ada",
      email: "ada@example.de",
      memberNumber: "5",
    })
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("FROM join_requests WHERE expires_at > NOW() ORDER BY created_at")) {
        return {
          rows: [
            { id: 3, payload: openJoin },
            { id: 4, payload: namedJoin },
            { id: 5, payload: "kaputt" },
          ],
        }
      }
      return { rows: [] }
    })
    const pending = await listPendingJoins()
    expect(pending.map((member) => [member.id, member.letter, member.pending])).toEqual([
      ["antrag-3", "Q", true],
      ["antrag-4", "A", true],
    ])

    const active = payload({ accountHolder: "Ada Aktiv", email: "ada@example.de", iban: germanIban, memberNumber: "1", contributionCents: 2500 })
    const openMember = payload({ accountHolder: "Bea Offen", email: "bea@example.de", iban: germanIban, memberNumber: "2", contributionCents: 2500 })
    const removed = payload({ accountHolder: "Cleo Weg", email: "cleo@example.de", iban: germanIban, memberNumber: "3", contributionCents: 2500 })
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("deleted_at IS NULL AND confirmed_at IS NOT NULL")) {
        return {
          rows: [
            { id: 1, payload: active, confirmed_at: "2024-01-01", deleted_at: null },
            { id: 2, payload: openMember, confirmed_at: null, deleted_at: null },
            { id: 3, payload: removed, confirmed_at: "2024-01-01", deleted_at: "2024-06-01" },
          ],
        }
      }
      return { rows: [] }
    })
    expect((await listMemberRecords()).map((member) => member.accountHolder)).toEqual(["Ada Aktiv"])

    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("join_requests")) return { rows: [{ id: 3, payload: openJoin }, { id: 5, payload: "kaputt" }] }
      if (sql.includes("deleted_at IS NOT NULL")) return { rows: [{ id: 9, payload: removed }, { id: 10, payload: "kaputt" }] }
      if (sql.includes("deleted_at IS NULL")) {
        return { rows: [{ id: 1, payload: active, confirmed_at: "2024-01-01", confirmation_note: "" }, { id: 2, payload: "kaputt" }] }
      }
      return { rows: [] }
    })
    const directory = await memberDirectory({ deleted: true })
    expect(directory.members.find((member) => member.id === 1).accountHolder).toBe("Ada Aktiv")
    expect(directory.members.some((member) => member.unreadable)).toBe(true)
    expect(directory.pending.map((member) => member.id)).toEqual(["antrag-3"])
    expect(directory.deleted.find((member) => member.id === 9).accountHolder).toBe("Cleo Weg")
    expect(directory.deleted.some((member) => member.unreadable)).toBe(true)
    expect(directory.nextNumber).toBe("5")
    const seen = []
    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      seen.push(sql)
      if (sql.includes("join_requests")) return { rows: [] }
      if (sql.includes("deleted_at IS NULL")) return { rows: [{ id: 1, payload: active, confirmed_at: "2024-01-01" }] }
      return { rows: [] }
    })
    expect((await memberDirectory()).nextNumber).toBe("2")
    expect(seen.some((sql) => sql.includes("deleted_at IS NOT NULL"))).toBe(false)

    const ballots = [
      { user_id: 1, voter_name: "Ada", voter_role: "Vorsitz", decision: "yes" },
      { user_id: 2, voter_name: "Bea", voter_role: null, decision: "later" },
      { user_id: 3, voter_name: "Cleo", voter_role: "Kasse", decision: "no" },
    ]
    const proof = sealProof({
      applicationId: 4,
      applicationDate: "2026-01-02",
      applicant: "Ada",
      purpose: "Werkstatt",
      amountCents: 100,
      eligibleCount: 3,
      yesCount: 1,
      noCount: 1,
      approved: true,
      closedAt: "2026-02-01T10:00:00Z",
      closedByName: "Ada",
      closedByRole: "Vorsitz",
      ballots: ballots.map((ballot) => ({
        userId: ballot.user_id,
        name: ballot.voter_name,
        role: ballot.voter_role,
        decision: ballot.decision,
      })),
    })
    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("FROM users")) return { rows: [{ id: 1, name: "Ada", role_label: "Vorsitz" }, { id: 2, name: "Bea", role_label: "Kasse" }] }
      if (sql.includes("FROM applications")) {
        return {
          rows: [
            { id: 4, application_date: "2026-01-02", applicant: "alt", purpose: "alt", amount_cents: 1, voting_closed: false },
            { id: 5, application_date: "2026-01-02", applicant: "neu", purpose: "neu", amount_cents: 2, voting_closed: false, payment_iban: encryptIban("DE41500105170123456789") },
            { id: 3, application_date: "2026-01-01", applicant: "frueh", purpose: "frueh", amount_cents: 3, voting_closed: false },
          ],
        }
      }
      if (sql.includes("FROM votes")) return { rows: [{ application_id: 5, user_id: 1, decision: "yes" }, { application_id: 5, user_id: 2, decision: "no" }, { application_id: 5, user_id: 9, decision: "no" }] }
      if (sql.includes("FROM vote_records")) {
        return {
          rows: [{
            application_id: 4,
            closed_at: "2026-02-01T10:00:00.000Z",
            closed_by_name: "Ada",
            closed_by_role: "Vorsitz",
            application_date: "2026-01-02",
            applicant: "Ada",
            purpose: "Werkstatt",
            amount_cents: 100,
            eligible_count: 3,
            yes_count: 1,
            no_count: 1,
            approved: true,
            proof,
            adopted: false,
          }],
        }
      }
      if (sql.includes("vote_record_ballots")) {
        return { rows: ballots.map((ballot) => ({ ...ballot, application_id: 4 })) }
      }
      if (sql.includes("application_files")) return { rows: [{ id: 1, application_id: 5, file_name: "a.pdf" }, { id: 2, application_id: 5, file_name: "b.pdf" }] }
      return { rows: [] }
    })
    const board = await loadBoard("asc")
    expect(board.applications.map((item) => item.id)).toEqual([3, 4, 5])
    expect(board.applications.find((item) => item.id === 4).proofOk).toBe(true)
    expect(board.applications.find((item) => item.id === 4).sealedAt).toBeTruthy()
    expect(board.applications.find((item) => item.id === 5).payment_iban).toBe("DE41 •••• 6789")
    const revealed = await loadBoard("asc", { revealPayment: true })
    expect(revealed.applications.find((item) => item.id === 5).payment_iban).toBe("DE41500105170123456789")
    const desc = await loadBoard("desc")
    expect(desc.applications[0].id).not.toBe(3)
    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("FROM users")) return { rows: [] }
      if (sql.includes("FROM applications")) return { rows: [{ id: 4, application_date: "2026-01-02", applicant: "a", purpose: "p", amount_cents: 1, voting_closed: false, payment_iban: "iban:ab" }] }
      if (sql.includes("FROM vote_records")) {
        return { rows: [{ application_id: 4, application_date: "2026-01-02", applicant: "a", purpose: "p", amount_cents: 1, eligible_count: 0, yes_count: 0, no_count: 0, approved: false, proof: "falsch", closed_at: "2026-02-01T10:00:00Z", closed_by_name: "Ada", closed_by_role: "", adopted: true }] }
      }
      if (sql.includes("vote_record_ballots")) return { rows: [] }
      return { rows: [] }
    })
    const broken = await loadBoard()
    expect(broken.applications[0].proofOk).toBe(false)
    expect(broken.applications[0].sealedAt).toBeNull()
    expect(broken.applications[0].payment_iban).toBe("")
    expect(broken.applications[0].legacyExternal).toBe(false)

    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("FROM users")) return { rows: [{ id: 1, name: "Ada", role_label: "Vorsitz" }] }
      if (sql.includes("FROM applications")) {
        return {
          rows: [{
            id: 9,
            application_date: "2023-09-06",
            applicant: "Volker Blum",
            purpose: "Law for School",
            amount_cents: 41650,
            voting_closed: true,
            payment_holder: "Volker Blum",
            payment_iban: "",
          }],
        }
      }
      if (sql.includes("FROM vote_records")) {
        return {
          rows: [{
            application_id: 9,
            closed_at: "2023-09-15T12:00:00Z",
            closed_by_name: "Volksbank-Import",
            closed_by_role: null,
            application_date: "2023-09-06",
            applicant: "Volker Blum",
            purpose: "Law for School",
            amount_cents: 41650,
            eligible_count: 0,
            yes_count: 0,
            no_count: 0,
            approved: true,
            proof: "legacy-external-v1:abc",
            adopted: false,
          }],
        }
      }
      if (sql.includes("vote_record_ballots")) return { rows: [] }
      if (sql.includes("application_files")) return { rows: [] }
      return { rows: [] }
    })
    const legacy = await loadBoard("desc")
    expect(legacy.applications[0].legacyExternal).toBe(true)
    expect(legacy.applications[0].proofOk).toBe(true)
    expect(legacy.applications[0].approved).toBe(true)
    expect(legacy.applications[0].voters).toEqual([])

    globalThis.__pg.query.mockResolvedValue({
      rows: [
        { id: 1, purpose: "Bewirtung", sealed: false, yes_count: 2, writers: 2 },

        { id: 2, purpose: "Präsent", sealed: true, sealed_approved: true, yes_count: 0, writers: 2 },
        { id: 3, purpose: "Werkstatt", sealed: true, sealed_approved: false, yes_count: 2, writers: 2 },
        { id: 4, purpose: "Instrumente", sealed: true, sealed_approved: true, yes_count: 0, writers: 2 },
        { id: 5, purpose: "Papier", sealed: false, yes_count: 2, writers: 3 },
        { id: 6, purpose: "Farbe", sealed: false, yes_count: 1, writers: 3 },
        { id: 7, purpose: null, sealed: false, yes_count: 0, writers: 0 },
      ],
    })
    expect((await listRecentApprovedApplications(99)).map((row) => row.id)).toEqual([4, 5])
    expect(await listRecentApprovedApplications(0)).toHaveLength(2)
    expect((await listRecentApprovedApplications(1))).toHaveLength(1)
    expect(String(globalThis.__pg.query.mock.calls.at(-1)[0])).toContain("LIMIT")

    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("closed_count")) return { rows: [{ closed_count: 4 }] }
      if (sql.includes("FROM users")) return { rows: [{ id: 1, name: "Ada", role_label: "Vorsitz" }] }
      if (sql.includes("voting_closed = FALSE")) {
        return { rows: [{ id: 1, application_date: "2026-02-01", applicant: "offen", purpose: "neu", amount_cents: 1, voting_closed: false }] }
      }
      if (sql.includes("LIMIT")) {
        return { rows: [{ id: 2, application_date: "2026-01-01", applicant: "zu", purpose: "alt", amount_cents: 2, voting_closed: true }] }
      }
      if (sql.includes("ANY")) return { rows: [] }
      return { rows: [] }
    })
    const page = await loadBoard("desc", { closedCount: 10 })
    expect(page.closedTotal).toBe(4)
    expect(page.applications.map((item) => item.id)).toEqual([1, 2])

    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("closed_count")) return { rows: [] }
      if (sql.includes("FROM users")) return { rows: [] }
      return { rows: [] }
    })
    const empty = await loadBoard("desc", { closedCount: "nein" })
    expect(empty.closedTotal).toBe(0)
    expect(empty.applications).toEqual([])
  })
})
