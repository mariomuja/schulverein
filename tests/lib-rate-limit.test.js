import { describe, expect, it } from "vitest"
import { checkRateLimit } from "../lib/rate-limit.mjs"

describe("checkRateLimit", () => {
  it("erlaubt Anfragen unter dem Limit und sperrt danach", async () => {
    let count = 0
    globalThis.__pg.query.mockImplementation(async (text) => {
      const sql = String(text)
      if (sql.includes("DELETE FROM rate_limits")) return { rows: [], rowCount: 0 }
      if (sql.includes("COUNT")) return { rows: [{ cnt: count }], rowCount: 1 }
      count += 1
      return { rows: [], rowCount: 1 }
    })
    expect((await checkRateLimit("chat:1", { max: 2 })).allowed).toBe(true)
    expect((await checkRateLimit("chat:1", { max: 2 })).allowed).toBe(true)
    expect((await checkRateLimit("chat:1", { max: 2 })).allowed).toBe(false)
    globalThis.__pg.query.mockRejectedValue(new Error("down"))
    expect((await checkRateLimit("chat:1", { max: 2 })).allowed).toBe(true)
    process.env.RATE_LIMIT_FAIL_CLOSED = "1"
    expect((await checkRateLimit("chat:1", { max: 2 })).allowed).toBe(false)
    delete process.env.RATE_LIMIT_FAIL_CLOSED
  })
})
