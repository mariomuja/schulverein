import { describe, expect, it } from "vitest"
import { GET } from "../app/api/health/route.js"

describe("api health", () => {
  it("meldet die datenbank als verbunden oder getrennt", async () => {
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [{ "?column?": 1 }] })
    const ok = await GET()
    expect(ok.status).toBe(200)
    expect(ok.headers.get("Cache-Control")).toBe("no-store")
    const body = await ok.json()
    expect(body.status).toBe("ok")
    expect(body.database).toBe("connected")
    expect(body.timestamp).toBeTruthy()

    globalThis.__pg.query.mockRejectedValueOnce(new Error("down"))
    const down = await GET()
    expect(down.status).toBe(503)
    expect(await down.json()).toMatchObject({ status: "degraded", database: "disconnected" })
  })
})
