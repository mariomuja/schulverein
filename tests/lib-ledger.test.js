import { describe, expect, it } from "vitest"
import { ledgerDateLabel, ledgerMatches, sortLedgerEntries } from "../lib/ledger-view.mjs"
import { parseStatementItems } from "../lib/statement.mjs"

function item(page, x, y, str) {
  return { page, x, y, str }
}

function fixture() {
  return [
    item(1, 335, 732, "VReG-Termingeld"),
    item(1, 431, 732, "6"),
    item(1, 443, 732, "Monate"),
    item(1, 510, 690, "Nr."),
    item(1, 544, 690, "1/2026"),
    item(1, 40, 526, "Bu-Tag"),
    item(1, 90, 526, "Wert"),
    item(1, 124, 526, "Vorgang"),
    item(1, 256, 512, "alter"),
    item(1, 292, 512, "Kontostand"),
    item(1, 358, 512, "vom"),
    item(1, 382, 512, "15.12.2025"),
    item(1, 514, 512, "100,00"),
    item(1, 574, 512, "H"),
    item(1, 40, 500, "20.12."),
    item(1, 82, 500, "20.12."),
    item(1, 124, 500, "Zins"),
    item(1, 538, 500, "1,00"),
    item(1, 574, 500, "H"),
    item(1, 40, 470, "02.01."),
    item(1, 82, 470, "02.01."),
    item(1, 124, 470, "Beitrag"),
    item(1, 538, 470, "25,00"),
    item(1, 574, 470, "H"),
    item(1, 40, 450, "03.01."),
    item(1, 82, 450, "03.01."),
    item(1, 124, 450, "Material"),
    item(1, 538, 450, "10,50"),
    item(1, 574, 450, "S"),
    item(1, 124, 438, "Farbe"),
    item(1, 180, 438, "IBAN:"),
    item(1, 230, 438, "DE00000000000000000000"),
    item(1, 300, 438, "CRED:"),
    item(1, 340, 438, "DE00ZZZ00000000000"),
    item(1, 124, 426, "Werk"),
    item(1, 420, 426, "scha"),
    item(1, 124, 414, "tzraum"),
    item(1, 256, 390, "neuer"),
    item(1, 292, 390, "Kontostand"),
    item(1, 358, 390, "vom"),
    item(1, 382, 390, "31.01.2026"),
    item(1, 514, 390, "115,50"),
    item(1, 574, 390, "H"),
    item(1, 55, 360, "Sie"),
    item(1, 90, 360, "haben"),
    item(1, 140, 360, "eine"),
    item(1, 180, 360, "Bankmitteilung"),
  ]
}

describe("Kontoauszug", () => {
  it("trennt Einnahmen und Ausgaben und lässt Kontostand und IBAN weg", () => {
    const parsed = parseStatementItems(fixture())
    expect(parsed.ok).toBe(true)
    expect(parsed.entries.map((entry) => [entry.kind, entry.bookedOn, entry.purpose])).toEqual([
      ["income", "2025-12-20", "Zins"],
      ["income", "2026-01-02", "Beitrag"],
      ["expense", "2026-01-03", "Material Farbe Werk schatzraum"],
    ])
    expect(parsed.entries.some((entry) => /DE\d|IBAN/i.test(entry.purpose))).toBe(false)
    expect(parsed.entries.some((entry) => entry.purpose.includes("Bankmitteilung"))).toBe(false)
    expect(parsed.entries.some((entry) => entry.purpose.includes("Kontostand"))).toBe(false)
    const again = parseStatementItems(fixture())
    expect(again.entries.map((entry) => entry.entryKey)).toEqual(parsed.entries.map((entry) => entry.entryKey))
  })

  it("lehnt ein Dokument ohne Buchungsspalten ab", () => {
    expect(parseStatementItems([item(1, 40, 100, "01.01."), item(1, 574, 100, "H")]).ok).toBe(false)
  })
})

describe("Suche und Sortierung", () => {
  const rows = [
    { id: 1, kind: "income", bookedOn: "2026-01-02", purpose: "Beitrag Verein" },
    { id: 2, kind: "income", bookedOn: "2026-06-01", purpose: "Zins" },
    { id: 3, kind: "expense", bookedOn: "2026-03-04", purpose: "Material Farbe" },
  ]

  it("findet Datum und Verwendungszweck ohne Großschreibung und zeigt bei leerer Suche alles", () => {
    expect(rows.filter((row) => ledgerMatches(row, "")).map((row) => row.id)).toEqual([1, 2, 3])
    expect(rows.filter((row) => ledgerMatches(row, "  ")).map((row) => row.id)).toEqual([1, 2, 3])
    expect(rows.filter((row) => ledgerMatches(row, "BEITRAG")).map((row) => row.id)).toEqual([1])
    expect(rows.filter((row) => ledgerMatches(row, "02.01.2026")).map((row) => row.id)).toEqual([1])
    expect(rows.filter((row) => ledgerMatches(row, "material")).map((row) => row.id)).toEqual([3])
    expect(rows.filter((row) => ledgerMatches(row, "kein-treffer"))).toEqual([])
    expect(ledgerDateLabel("2026-01-02")).toBe("02.01.2026")
  })

  it("sortiert nach Datum und Verwendungszweck", () => {
    expect(sortLedgerEntries(rows, "date", "desc").map((row) => row.id)).toEqual([2, 3, 1])
    expect(sortLedgerEntries(rows, "date", "asc").map((row) => row.id)).toEqual([1, 3, 2])
    expect(sortLedgerEntries(rows, "purpose", "asc").map((row) => row.purpose)).toEqual([
      "Beitrag Verein",
      "Material Farbe",
      "Zins",
    ])
    expect(sortLedgerEntries(rows, "purpose", "desc").map((row) => row.purpose)[0]).toBe("Zins")
  })
})
