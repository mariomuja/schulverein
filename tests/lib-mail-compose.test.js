import { describe, expect, it } from "vitest"
import { joinMailAddresses, parseMailAddresses } from "../lib/mail-compose.mjs"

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