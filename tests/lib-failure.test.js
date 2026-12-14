import { afterEach, describe, expect, it, vi } from "vitest"
import { reportFailure, setFailurePersist, sqlScope } from "../lib/failure.js"

describe("sqlScope", () => {
  it("benennt befehl und tabelle", () => {
    expect(sqlScope(null)).toBe("datenbank")
    expect(sqlScope("BEGIN")).toBe("datenbank begin")
    expect(sqlScope("commit")).toBe("datenbank commit")
    expect(sqlScope("Rollback")).toBe("datenbank rollback")
    expect(sqlScope("INSERT INTO meeting_protocols (id) VALUES (1)")).toBe("insert meeting_protocols")
    expect(sqlScope("insert into ")).toBe("insert")
    expect(sqlScope("UPDATE users SET name = 'a'")).toBe("update users")
    expect(sqlScope("update ")).toBe("update")
    expect(sqlScope("DELETE FROM sessions WHERE id = 1")).toBe("delete sessions")
    expect(sqlScope("delete from ")).toBe("delete")
    expect(sqlScope("/* neu */ SELECT id FROM members")).toBe("select members")
    expect(sqlScope("SELECT 1")).toBe("select")
    expect(sqlScope("VACUUM")).toBe("datenbank")
  })
})

describe("reportFailure", () => {
  const logged = []
  const saved = []
  let restoreLog = () => {}

  afterEach(() => {
    restoreLog()
    logged.length = 0
    saved.length = 0
  })

  function listen(persist) {
    setFailurePersist(persist ?? (async (entry) => {
      saved.push(entry)
    }))
    const spy = vi.spyOn(console, "error").mockImplementation((line) => {
      logged.push(String(line))
    })
    restoreLog = () => spy.mockRestore()
  }

  it("wirft navigation weiter und speichert technische fehler nur einmal", async () => {
    listen()
    for (const digest of ["NEXT_REDIRECT", "NEXT_HTTP_ERROR_FALLBACK", "NEXT_NOT_FOUND", "NEXT_REDIRECT;replace;/x;307;"]) {
      const error = new Error("weiter")
      error.digest = digest
      let thrown = null
      try {
        reportFailure("nav", error)
      } catch (caught) {
        thrown = caught
      }
      expect(thrown).toBe(error)
    }
    const other = new Error("anders")
    other.digest = "OTHER"
    await reportFailure("nav", other)
    expect(saved).toHaveLength(1)
    await reportFailure("nav", other)
    expect(saved).toHaveLength(1)
    await reportFailure("nav", "text")
    await reportFailure(null, null)
    await reportFailure("  \n  ", { code: "", message: 4, digest: 1 })
    await reportFailure(`zeile\nzwei ${"s".repeat(90)}`, { code: "bad code" })
    expect(logged.some((line) => line.includes("scope=unbekannt"))).toBe(true)
    expect(logged.some((line) => line.startsWith("fehler scope=zeile zwei"))).toBe(true)
    expect(logged.some((line) => line.includes("code=-"))).toBe(true)
  })

  it("entfernt geheimnisse und kuerzt den stack", async () => {
    listen()
    const frames = [
      "Error: geheim",
      `at query (C:\\Users\\mario\\Downloads\\schulverein\\lib\\db.js:10:1)`,
      "at run (/Users/mario/proj/lib/join.js:2:2)",
      "at work (/var/task/.next/server/app.js:3:3)",
      "at internal (node:internal/process:1:1)",
      "at bundled (node_modules/pg/lib/client.js:4:1)",
      "at frame4 (lib/a.js:4:1)",
      "at frame5 (lib/a.js:5:1)",
      "at frame6 (lib/a.js:6:1)",
      "at frame7 (lib/a.js:7:1)",
      `at frame8 (${"b".repeat(240)})`,
      "at frame9 (lib/a.js:9:1)",
    ]
    const error = {
      code: "42501",
      message: `postgres://u:p@host/db DE89 3704 0044 0532 0130 00 DE89370400440532013000 a@b.de ${"y".repeat(200)}\nzweite zeile`,
      stack: frames.join("\n"),
    }
    await reportFailure("datenbank", error)
    const entry = saved[0]
    expect(entry.code).toBe("42501")
    expect(entry.message.includes("postgres://")).toBe(false)
    expect(entry.message.includes("DE89370400440532013000")).toBe(false)
    expect(entry.message.includes("a@b.de")).toBe(false)
    expect(entry.message.includes("zweite zeile")).toBe(false)
    expect(entry.message.length).toBeLessThanOrEqual(180)
    expect(entry.stack.includes("mario")).toBe(false)
    expect(entry.stack.includes("node_modules")).toBe(false)
    expect(entry.stack.includes("node:")).toBe(false)
    expect(entry.stack.includes("/var/task/")).toBe(false)
    expect(entry.stack.includes("frame9")).toBe(false)
    expect(entry.stack.includes("frame8")).toBe(true)
    expect(entry.stack.split("\n").every((line) => line.length <= 200)).toBe(true)
    expect(logged[0].includes("code=42501")).toBe(true)
    const plain = { message: "kurz" }
    await reportFailure("hinweis", plain)
    expect(logged.at(-1).includes("\n")).toBe(false)
  })

  it("behaelt die antwort, wenn das speichern scheitert", async () => {
    listen(async () => {
      throw new Error("kaputt")
    })
    await expect(reportFailure("mail", { code: 12, message: "smtp" })).resolves.toBeUndefined()
    expect(logged[0].includes("scope=mail")).toBe(true)
    expect(logged.some((line) => line.includes("fehler persistenz"))).toBe(true)
  })
})
