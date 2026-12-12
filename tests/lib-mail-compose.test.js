import { describe, expect, it } from "vitest"
import { composeTextGap, joinMailAddresses, parseMailAddresses } from "../lib/mail-compose.mjs"

describe("parseMailAddresses", () => {
  it("splits and deduplicates valid addresses", () => {
    expect(parseMailAddresses("ada@example.com, Ada@example.com; other@example.org")).toEqual([
      "ada@example.com",
      "other@example.org",
    ])
    expect(joinMailAddresses(parseMailAddresses("a@b.co"))).toBe("a@b.co")
    expect(parseMailAddresses("ungültig")).toEqual([])
  })
})

describe("composeTextGap", () => {
  it("fordert Betreff und Text und wertet Leerzeichen als leer", () => {
    expect(composeTextGap(null, undefined)).toEqual({ subject: true, body: true })
    expect(composeTextGap("", "Text")).toEqual({ subject: true, body: false })
    expect(composeTextGap(" \n\t ", "Text")).toEqual({ subject: true, body: false })
    expect(composeTextGap("\u00a0", "Hinweis")).toEqual({ subject: true, body: false })
    expect(composeTextGap("Betreff", "")).toEqual({ subject: false, body: true })
    expect(composeTextGap("Betreff", " \n\t ")).toEqual({ subject: false, body: true })
    expect(composeTextGap("  Betreff\nZeile  ", " Text ")).toBeNull()
  })
})
