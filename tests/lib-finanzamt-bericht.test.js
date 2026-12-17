import { PDFDocument } from "pdf-lib"
import { beforeEach, describe, expect, it } from "vitest"
import {
  buildFinanzamtBerichtModel,
  clubLegalName,
  finanzamtDerivedChapters,
  finanzamtExternalChapters,
  listApprovedApplicationsInYears,
} from "../lib/finanzamt-bericht.mjs"
import {
  defaultBerichtYears,
  parseBerichtYears,
  resolveBerichtYears,
  yearsWithLedgerBookings,
} from "../lib/finanzamt-bericht-years.mjs"
import { buildFinanzamtBerichtPdf } from "../lib/finanzamt-bericht-pdf.js"
import { resetAppState } from "./helpers.js"

beforeEach(() => {
  resetAppState()
})

describe("finanzamt bericht years", () => {
  it("lists booking years and parses selection", () => {
    expect(yearsWithLedgerBookings([])).toEqual([])
    expect(yearsWithLedgerBookings(null)).toEqual([])
    expect(
      yearsWithLedgerBookings([
        { bookedOn: "2026-01-02" },
        { bookedOn: "2024-12-31" },
        { bookedOn: "2026-06-01" },
        { bookedOn: "nope" },
        { bookedOn: "1899-01-01" },
        { bookedOn: "2101-01-01" },
        {},
      ])
    ).toEqual([2026, 2024])

    expect(parseBerichtYears(null)).toEqual([])
    expect(parseBerichtYears("2024, 2025;2024")).toEqual([2025, 2024])
    expect(parseBerichtYears(["2023", "x", "2023"])).toEqual([2023])
    expect(parseBerichtYears(new URLSearchParams("jahre=2026&jahre=2024&jahr=2025"))).toEqual([
      2026,
      2025,
      2024,
    ])
    expect(
      parseBerichtYears(
        new Map([
          ["jahre", "2022"],
          ["other", "1"],
          ["jahr", "2021"],
        ])
      )
    ).toEqual([2022, 2021])
    expect(parseBerichtYears({ getAll: undefined, [Symbol.iterator]: undefined })).toEqual([])
    expect(parseBerichtYears("2101")).toEqual([])

    expect(resolveBerichtYears([], [2026, 2025, 2024])).toEqual([2026, 2025, 2024])
    expect(resolveBerichtYears(null, [2026, 2025])).toEqual([2026, 2025])
    expect(resolveBerichtYears([2026, 2020], [2026, 2025])).toEqual([2026])
    expect(resolveBerichtYears([2026], null)).toEqual([])
    expect(defaultBerichtYears([2026, 2025, 2024, 2023])).toEqual([2026, 2025, 2024])
    expect(defaultBerichtYears([])).toEqual([])
    expect(defaultBerichtYears(null)).toEqual([])
    const mixedIterable = {
      *[Symbol.iterator]() {
        yield "skip"
        yield ["jahre", "2020"]
      },
    }
    expect(parseBerichtYears(mixedIterable)).toEqual([2020])
    expect(finanzamtDerivedChapters).toContain("jahresabschluss")
    expect(finanzamtExternalChapters).toEqual(["satzung", "mv-protokolle"])
  })
})

describe("finanzamt bericht model", () => {
  it("builds EÜR, Tätigkeit and gaps from app data", () => {
    const model = buildFinanzamtBerichtModel({
      years: [2026],
      entries: [
        {
          id: 1,
          kind: "income",
          bookedOn: "2026-02-01",
          purpose: "Mitgliedsbeitrag",
          amountCents: 2500,
          accountNumber: "31838740",
        },
        {
          id: 2,
          kind: "expense",
          bookedOn: "2026-03-01",
          purpose: "Material Workshop",
          amountCents: 1000,
          accountNumber: "31838740",
        },
        {
          id: 3,
          kind: "income",
          bookedOn: "2025-01-01",
          purpose: "Alt",
          amountCents: 100,
          accountNumber: "31838740",
        },
      ],
      applications: [
        {
          id: 9,
          application_date: "2026-04-01",
          applicant: "Ada",
          purpose: "Instrumente für AG",
          amountCents: 12000,
        },
      ],
      balances: {
        currentCents: 10000,
        currentOn: "2026-11-30",
        termingeld6Cents: 0,
        termingeld6On: "",
        termingeld3Cents: NaN,
        termingeld3On: "",
      },
    })

    expect(model.clubName).toBe(clubLegalName)
    expect(model.years).toEqual([2026])
    expect(model.intro.join(" ")).toMatch(/§ 5 Abs\. 1 Nr\. 9 KStG/)
    expect(model.intro.join(" ")).toMatch(/Gemeinnütz/)
    const year = model.yearSections[0]
    expect(year.chapters.jahresabschluss.incomeCents).toBe(2500)
    expect(year.chapters.jahresabschluss.expenseCents).toBe(1000)
    expect(year.chapters.jahresabschluss.surplusCents).toBe(1500)
    expect(year.chapters.jahresabschluss.income).toHaveLength(1)
    expect(year.chapters.taetigkeitsbericht.lines.join(" ")).toContain("Instrumente")
    expect(year.chapters.taetigkeitsbericht.lines.join(" ")).toMatch(/§ 52/)
    expect(year.chapters.vermoegen.summaries.some((line) => line.includes("Kontostand"))).toBe(true)
    expect(year.gaps.some((gap) => gap.includes("Sphären"))).toBe(true)
    expect(year.gaps.some((gap) => gap.includes("Satzung"))).toBe(true)
    expect(model.globalGaps.some((gap) => gap.includes("Mitgliederversammlung"))).toBe(true)
  })

  it("flags missing applications and empty years", () => {
    const empty = buildFinanzamtBerichtModel({ years: [], entries: [], applications: [] })
    expect(empty.globalGaps[0]).toMatch(/Keine Jahre/)
    const thin = buildFinanzamtBerichtModel({
      years: [2024],
      entries: [],
      applications: [],
      balances: {},
    })
    expect(thin.yearSections[0].gaps.some((gap) => /Keine importierten/.test(gap))).toBe(true)
    expect(thin.yearSections[0].gaps.some((gap) => /Keine genehmigten/.test(gap))).toBe(true)
    expect(thin.yearSections[0].chapters.taetigkeitsbericht.lines.join(" ")).toMatch(/keine genehmigten/)

    const multi = buildFinanzamtBerichtModel({
      years: [2026],
      entries: [
        {
          id: 1,
          kind: "income",
          bookedOn: "2026-01-01",
          purpose: "A",
          amountCents: 100,
          accountNumber: "10000001",
        },
        {
          id: 2,
          kind: "expense",
          bookedOn: "2026-02-01",
          purpose: "B",
          amountCents: 50,
          accountNumber: "10000002",
        },
        {
          id: 3,
          kind: "income",
          bookedOn: "2026-03-01",
          purpose: "C",
          amountCents: 10,
          accountNumber: "",
        },
      ],
      applications: [
        {
          id: 1,
          applicationDate: "2026-04-01",
          purpose: "",
          amountCents: 1,
        },
        { id: 2 },
      ],
      balances: { termingeld6Cents: 500, termingeld6On: "2026-01-01" },
    })
    expect(multi.yearSections[0].chapters.vermoegen.accounts.map((row) => row.accountNumber)).toEqual([
      "10000001",
      "10000002",
    ])
    expect(multi.yearSections[0].chapters.taetigkeitsbericht.lines.join(" ")).toContain("Förderung")
    expect(multi.yearSections[0].gaps.some((gap) => /Kontostände/.test(gap))).toBe(false)

    expect(buildFinanzamtBerichtModel().years).toEqual([])

    const odd = buildFinanzamtBerichtModel({
      years: [2026, "x"],
      entries: [
        {
          id: 1,
          kind: "expense",
          bookedOn: "2026-01-01",
          purpose: "X",
          amountCents: undefined,
          accountNumber: "99999999",
        },
        {
          id: 2,
          kind: "income",
          bookedOn: "2026-02-01",
          purpose: "Nur Einnahme",
          amountCents: 100,
          accountNumber: "99999999",
        },
      ],
      applications: [],
      balances: { currentCents: "nope", termingeld6Cents: "nope", termingeld3Cents: 25 },
    })
    expect(odd.years).toEqual([2026])
    expect(odd.yearSections[0].chapters.jahresabschluss.incomeCents).toBe(100)
    expect(odd.yearSections[0].gaps.some((gap) => /Keine importierten/.test(gap))).toBe(false)
    expect(odd.yearSections[0].gaps.some((gap) => /Kontostände/.test(gap))).toBe(false)
  })
})

describe("finanzamt bericht query", () => {
  it("loads approved applications for years", async () => {
    expect(await listApprovedApplicationsInYears([])).toEqual([])
    expect(await listApprovedApplicationsInYears(null)).toEqual([])

    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          application_date: "2026-01-02",
          applicant: "Ada",
          purpose: "Bücher",
          amount_cents: 5000,
          sealed: true,
          sealed_approved: true,
          writers: 2,
          yes_count: 0,
        },
        {
          id: 2,
          application_date: "2026-02-02",
          applicant: "Bea",
          purpose: "Nein",
          amount_cents: 100,
          sealed: true,
          sealed_approved: false,
          writers: 2,
          yes_count: 2,
        },
        {
          id: 3,
          application_date: "2026-03-02",
          applicant: "Cleo",
          purpose: "Werkstatt",
          amount_cents: 8000,
          sealed: false,
          sealed_approved: null,
          writers: 3,
          yes_count: 2,
        },
        {
          id: 4,
          application_date: "2026-04-02",
          applicant: null,
          purpose: null,
          amount_cents: "kaputt",
          sealed: true,
          sealed_approved: true,
          writers: 1,
          yes_count: 1,
        },
      ],
    })
    expect(await listApprovedApplicationsInYears([2026])).toEqual([
      {
        id: 1,
        application_date: "2026-01-02",
        applicant: "Ada",
        purpose: "Bücher",
        amountCents: 5000,
      },
      {
        id: 3,
        application_date: "2026-03-02",
        applicant: "Cleo",
        purpose: "Werkstatt",
        amountCents: 8000,
      },
      {
        id: 4,
        application_date: "2026-04-02",
        applicant: "",
        purpose: "",
        amountCents: 0,
      },
    ])
  })
})

describe("finanzamt bericht pdf", () => {
  it("renders a multi-year PDF", async () => {
    const bytes = await buildFinanzamtBerichtPdf({
      years: [2026, 2025],
      entries: [
        {
          id: 1,
          kind: "income",
          bookedOn: "2026-01-02",
          purpose: "Beitrag",
          amountCents: 2500,
          accountNumber: "31838740",
        },
        {
          id: 2,
          kind: "expense",
          bookedOn: "2025-06-01",
          purpose: "Material",
          amountCents: 500,
          accountNumber: "31838740",
        },
      ],
      applications: [
        {
          id: 1,
          application_date: "2026-05-01",
          applicant: "Ada",
          purpose: "Förderung AG",
          amountCents: 10000,
        },
      ],
      balances: { currentCents: 12345, currentOn: "2026-11-30" },
    })
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-")
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0)

    const empty = await buildFinanzamtBerichtPdf({ years: [], entries: [] })
    expect(Buffer.from(empty).subarray(0, 5).toString()).toBe("%PDF-")
  })
})
