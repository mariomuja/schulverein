import { describe, expect, it } from "vitest"
import { isSameOrigin } from "../lib/same-origin.js"

describe("isSameOrigin", () => {
  it("nimmt fehlenden Origin an und vergleicht sonst die Herkunft", () => {
    expect(isSameOrigin(null)).toBe(false)
    const url = "http://localhost/api/chat"
    expect(isSameOrigin({ url, headers: new Headers() })).toBe(true)
    expect(
      isSameOrigin({ url, headers: new Headers({ origin: "http://localhost" }) }),
    ).toBe(true)
    expect(
      isSameOrigin({ url, headers: new Headers({ origin: "https://evil.example" }) }),
    ).toBe(false)
    expect(isSameOrigin({ url, headers: new Headers({ origin: ":" }) })).toBe(false)
  })
})
