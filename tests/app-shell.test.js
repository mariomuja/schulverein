// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { middleware } from "../middleware.js"
import "../lib/db.js"
import { resetAppState } from "./helpers.js"

const user = {
  id: 1,
  name: "Ada",
  role_label: "Vorsitzende",
  can_write: true,
  is_treasurer: true,
  members_access: "write",
  join_link: false,
}

function signIn(next = user) {
  globalThis.__next.cookies.set("sv_session", "session")
  globalThis.__pg.query.mockImplementation(async (text) => {
    const sql = String(text)
    if (sql.includes("FROM sessions")) return { rows: next ? [next] : [] }
    if (sql.includes("COUNT(*)")) return { rows: [{ count: 0 }], rowCount: 1 }
    if (sql.includes("FROM applications a")) {
      return {
        rows: [
          { id: 1, application_date: "2024-01-02", purpose: "Werkstatt", sealed: false, yes_count: 1, writers: 1 },
          { id: 2, application_date: null, purpose: null, sealed: false, yes_count: 0, writers: 0 },
        ],
      }
    }
    return { rows: [], rowCount: 1 }
  })
}

async function shown(node) {
  const view = await node
  render(view)
  return view
}

beforeEach(() => {
  resetAppState()
  globalThis.__next.headers.set("x-forwarded-host", "schulverein.vercel.app")
  globalThis.__next.headers.set("x-forwarded-proto", "https")
})

function request(pathname, { cookie = "", method = "GET", headers = {} } = {}) {
  return {
    headers: new Headers(headers),
    nextUrl: new URL(`http://localhost${pathname}`),
    url: `http://localhost${pathname}`,
    method,
    cookies: { get: (name) => (cookie && name === "sv_join" ? { value: cookie } : undefined) },
  }
}

describe("middleware and config", () => {
  it("laesst den Vorstand durch und haelt die Beitrittssitzung auf der Seite", () => {
    expect(middleware(request("/mitglieder")).headers.get("x-middleware-request-x-join-page")).toBeNull()
    const join = middleware(request("/beitritt/plakat", { headers: { "x-join-page": "0" } }))
    expect(join.headers.get("x-middleware-request-x-join-page")).toBe("1")
    expect(middleware(request("/export", { cookie: "abc" })).headers.get("location")).toContain("/beitritt")
    expect(middleware(request("/export", { cookie: "abc", method: "HEAD" })).headers.get("location")).toContain("/beitritt")
    expect(middleware(request("/export", { cookie: "abc", method: "POST" })).status).toBe(403)
    expect(middleware(request("/mitglieder/sepa", { cookie: "abc" })).status).toBe(307)
    expect(middleware(request("/kurz", { cookie: "abc" })).status).toBe(307)
    expect(middleware(request("/" + "a".repeat(20), { cookie: "abc" })).status).toBe(200)
    expect(middleware(request("/api", { cookie: "abc" })).status).toBe(307)
    expect(middleware(request("/beitritt", { cookie: "abc" })).status).toBe(200)
  })

  it("setzt die Sicherheitsheader in beiden Umgebungen", async () => {
    vi.resetModules()
    process.env.NODE_ENV = "production"
    const production = (await import("../next.config.mjs")).default
    const secured = await production.headers()
    expect(secured[0].headers.some((header) => header.key === "Strict-Transport-Security")).toBe(true)
    const productionCsp = secured[0].headers.find((header) => header.key === "Content-Security-Policy").value
    expect(productionCsp).toContain("'unsafe-inline'")
    expect(productionCsp).toContain("'wasm-unsafe-eval'")
    expect(productionCsp.split(/\s+/).includes("'unsafe-eval'")).toBe(false)

    vi.resetModules()
    process.env.NODE_ENV = "test"
    const development = (await import("../next.config.mjs")).default
    const local = await development.headers()
    expect(local[0].headers.some((header) => header.key === "Strict-Transport-Security")).toBe(false)
    const localCsp = local[0].headers.find((header) => header.key === "Content-Security-Policy").value
    expect(localCsp).toContain("'unsafe-inline'")
    expect(localCsp.split(/\s+/).includes("'unsafe-eval'")).toBe(true)
    expect(development.poweredByHeader).toBe(false)
  })
})

describe("routes", () => {
  it("liefert Exporte, Belege und Poster", async () => {
    const { GET: login } = await import("../app/anmelden/[token]/route.js")
    const redirected = await login(new Request("http://localhost/anmelden/abc"), { params: Promise.resolve({ token: "abc" }) })
    expect(redirected.headers.get("location")).toContain("/abc")

    const { GET: poster } = await import("../app/beitritt/plakat/route.js")
    const german = await poster(new Request("http://localhost/beitritt/plakat"))
    expect(german.headers.get("content-type")).toContain("pdf")
    const english = await poster(new Request("http://localhost/beitritt/plakat?sprache=en"))
    expect(english.headers.get("content-disposition")).toContain("werde-mitglied-en.pdf")

    const { GET: ids } = await import("../app/api/antraege/route.js")
    expect((await ids()).status).toBe(401)
    signIn()
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("FROM sessions")) return { rows: [user] }
      if (String(text).includes("FROM applications")) return { rows: [{ id: 4 }, { id: 9 }] }
      return { rows: [], rowCount: 0 }
    })
    expect(await (await ids()).json()).toEqual({ ids: [4, 9], members: [] })

    const { GET: csv } = await import("../app/export/route.js")
    resetAppState()
    const anonymous = await csv(new Request("http://localhost/export"))
    expect(anonymous.status).toBeGreaterThanOrEqual(300)
    signIn()
    const file = await csv(new Request("http://localhost/export?sort=asc"))
    expect(file.headers.get("content-type")).toContain("csv")
  })
})

describe("pages", () => {
  it("zeigt die Startseite ohne und mit Sitzung", async () => {
    const { HomeScreen } = await import("../app/(board)/page.js")
    await shown(HomeScreen({ searchParams: Promise.resolve({}) }))
    expect(screen.getByRole("status").textContent).toMatch(/persönlichen Link/)

    signIn()
    const board = await HomeScreen({ searchParams: Promise.resolve({ hinweis: ["recht"], sort: "asc", filter: ["offen"], edit: ["2"] }) })
    expect(board.type).toBeTruthy()
  })
})
