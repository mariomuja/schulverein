import { PDFDocument, StandardFonts } from "pdf-lib"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { boardUser } from "../lib/auth.js"
import { compareApplications } from "../lib/board.js"
import { findBankByBlz, findBicsByIbans } from "../lib/banks.mjs"
import { createLoginSession, isJoinLoginToken, tokenMatchesSession } from "../lib/login.js"
import { encryptMember } from "../lib/member-secret.js"
import { listMemberRecords } from "../lib/members.js"
import { listMailTemplates } from "../lib/outgoing-mail.js"
import { wrap } from "../lib/join-poster.js"
import { verifyTurnstile } from "../lib/turnstile.js"
import { resetAppState } from "./helpers.js"

beforeEach(() => {
  resetAppState()
})

describe("verbleibende Zweige", () => {
  it("legt den Datenbankpool in beiden Faellen an", async () => {
    const saved = process.env.DATABASE_URL
    delete globalThis.schulvereinPool
    vi.resetModules()
    process.env.DATABASE_URL = "postgres://unit-test.invalid/schulverein"
    await import("../lib/db.js")
    const pooled = globalThis.schulvereinPool
    vi.resetModules()
    await import("../lib/db.js")
    expect(globalThis.schulvereinPool).toBe(pooled)

    delete globalThis.schulvereinPool
    delete process.env.DATABASE_URL
    vi.resetModules()
    await import("../lib/db.js")
    expect(globalThis.schulvereinPool).toBeTruthy()

    process.env.DATABASE_URL = saved
    delete globalThis.schulvereinPool
    vi.resetModules()
    await import("../lib/db.js")
  })

  it("trifft die restlichen Bank-, Login- und Turnstile-Faelle", async () => {
    expect(await boardUser()).toBeNull()
    const older = { id: 1, application_date: "2024-01-01" }
    const newer = { id: 2, application_date: "2024-02-01" }
    const same = { id: 3, application_date: "2024-02-01" }
    expect(compareApplications(older, newer, "asc")).toBeLessThan(0)
    expect(compareApplications(newer, older, "asc")).toBeGreaterThan(0)
    expect(compareApplications(older, newer, "desc")).toBeGreaterThan(0)
    expect(compareApplications(newer, older, "desc")).toBeLessThan(0)
    expect(compareApplications(newer, same, "asc")).toBeLessThan(0)
    expect(compareApplications(same, newer, "desc")).toBeLessThan(0)
    expect(await findBankByBlz()).toBeNull()
    globalThis.__pg.query.mockResolvedValue({ rows: [] })
    expect(await findBankByBlz("20050550")).toBeNull()
    globalThis.__pg.query.mockResolvedValue({ rows: [{ bic: "HASPDEHH" }] })
    expect(await findBankByBlz("20050550")).toBeNull()
    globalThis.__pg.query.mockResolvedValue({ rows: [{ blz: "00000000", bic: "XXXXDEFF" }] })
    expect((await findBicsByIbans(["DE89370400440532013000"])).size).toBe(0)

    expect(await isJoinLoginToken()).toBe(false)
    expect(await tokenMatchesSession({ id: 1 })).toBe(false)
    expect(await createLoginSession()).toBeNull()
    globalThis.__pg.query.mockResolvedValue({ rows: [{ join_link: false }] })
    expect(await isJoinLoginToken("e".repeat(20))).toBe(false)
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ id: 2, join_link: false }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
    expect((await createLoginSession("e".repeat(20))).showTokenHint).toBe(false)

    process.env.TURNSTILE_SITE_KEY = "site"
    process.env.TURNSTILE_SECRET_KEY = "secret"
    vi.stubGlobal("fetch", vi.fn(async () => ({ json: async () => ({ success: false, hostname: "schulverein.vercel.app" }) })))
    expect(await verifyTurnstile()).toEqual({ ok: false })
    vi.unstubAllGlobals()
    delete process.env.TURNSTILE_SITE_KEY
    delete process.env.TURNSTILE_SECRET_KEY
  })

  it("sortiert unvollstaendige Mitglieder und bricht lange Posterzeilen um", async () => {
    const rows = [
      { familyName: "Zed", givenName: "Ada", accountHolder: "A" },
      { familyName: "Zed", givenName: "Ada" },
      {},
    ].map((member, index) => ({
      id: index + 1,
      payload: encryptMember(member),
      confirmed_at: "2024-01-01",
      confirmation_note: null,
    }))
    globalThis.__pg.query.mockResolvedValue({ rows })
    const listed = await listMemberRecords()
    expect(listed.map((member) => member.accountHolder ?? "")).toEqual(["", "", "A"])

    globalThis.__pg.query.mockResolvedValue({
      rows: [{ id: "beitritt", subject: null, body: null }],
    })
    const templates = await listMailTemplates()
    expect(templates.find((template) => template.id === "beitritt").subject).toBe("")

    const pdf = await PDFDocument.create()
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    expect(wrap("", font, 12, 100)).toEqual([])
    expect(wrap("X".repeat(80), font, 32, 10).length).toBe(1)
    expect(wrap("Ada Zed", font, 12, 20).length).toBeGreaterThan(1)
  })
})
