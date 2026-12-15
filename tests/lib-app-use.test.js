import { beforeEach, describe, expect, it, vi } from "vitest"
import { noteAppUse } from "../lib/app-use.js"
import { JOIN_FAILURE_MAIL_SUBJECT } from "../lib/join-failure-notice.mjs"

beforeEach(() => {
  globalThis.__pg.query.mockReset()
  vi.spyOn(console, "error").mockImplementation(() => {})
})

describe("noteAppUse", () => {
  it("merkt die erste Nutzung ohne Meldung und zählt spätere Mails", async () => {
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [{ last_used_at: null }] })
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [], rowCount: 1 })
    expect(await noteAppUse(5)).toBe(0)

    globalThis.__pg.query.mockReset()
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [] })
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [], rowCount: 1 })
    expect(await noteAppUse(3)).toBe(0)
    expect(globalThis.__pg.query).toHaveBeenCalledTimes(2)
    expect(String(globalThis.__pg.query.mock.calls[1][0])).toContain("last_used_at = NOW()")
    expect(globalThis.__pg.query.mock.calls[1][1]).toEqual([3])

    const seen = "2026-12-01T10:00:00.000Z"
    globalThis.__pg.query.mockReset()
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ last_used_at: seen }] })
      .mockResolvedValueOnce({ rows: [{ count: 2 }] })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
    expect(await noteAppUse(4)).toBe(2)
    expect(globalThis.__pg.query.mock.calls[1][1]).toEqual([seen, JOIN_FAILURE_MAIL_SUBJECT])
    expect(String(globalThis.__pg.query.mock.calls[1][0])).toContain("LIKE $2 || ';%'")

    globalThis.__pg.query.mockReset()
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ last_used_at: seen }] })
      .mockResolvedValueOnce({ rows: [{ count: "3" }] })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
    expect(await noteAppUse(4)).toBe(3)

    globalThis.__pg.query.mockReset()
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ last_used_at: seen }] })
      .mockResolvedValueOnce({ rows: [{ count: 0 }] })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
    expect(await noteAppUse(4)).toBe(0)

    globalThis.__pg.query.mockReset()
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ last_used_at: seen }] })
      .mockResolvedValueOnce({ rows: [{}] })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
    expect(await noteAppUse(4)).toBe(0)
    expect(globalThis.__pg.query).toHaveBeenCalledTimes(3)

    globalThis.__pg.query.mockReset()
    globalThis.__pg.query.mockRejectedValueOnce(new Error("db"))
    expect(await noteAppUse(4)).toBe(0)
  })
})
