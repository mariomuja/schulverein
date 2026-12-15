import { vi } from "vitest"
import React from "react"

process.env.TZ = "Europe/Berlin"

delete process.env.ALTCHA_HMAC_KEY
process.env.MEMBER_DATA_KEY = Buffer.alloc(32, 3).toString("base64")
process.env.JOIN_SEAL_SECRET = "test-join-seal-secret"
process.env.DATABASE_URL = "postgres://unit-test.invalid/schulverein"

function createPgMocks() {
  const query = vi.fn(async () => ({ rows: [], rowCount: 0 }))
  const clientQuery = vi.fn(async (text, params) => {
    if (text === "BEGIN" || text === "COMMIT" || text === "ROLLBACK") return { rows: [], rowCount: 0 }
    return query(text, params)
  })
  return { query, clientQuery, connects: 0 }
}

globalThis.__pg = createPgMocks()

vi.mock("pg", () => {
  class Pool {
    query(...args) {
      return globalThis.__pg.query(...args)
    }
    async connect() {
      globalThis.__pg.connects += 1
      return {
        query: (...args) => globalThis.__pg.clientQuery(...args),
        release() {},
      }
    }
    async end() {
      if (globalThis.__pg.endReject) {
        globalThis.__pg.endReject = false
        throw new Error("pool end failed")
      }
      return undefined
    }
  }
  return { default: { Pool } }
})

const cookies = new Map()
const headers = new Map()
globalThis.__next = { cookies, headers, redirects: [], revalidated: [] }

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get(name) {
      return globalThis.__next.cookies.has(name)
        ? { name, value: globalThis.__next.cookies.get(name) }
        : undefined
    },
    set(name, value) {
      globalThis.__next.cookies.set(name, String(value))
    },
    delete(name) {
      globalThis.__next.cookies.delete(name)
    },
  }),
  headers: async () => ({
    get(name) {
      const key = String(name).toLowerCase()
      return globalThis.__next.headers.has(key) ? globalThis.__next.headers.get(key) : null
    },
  }),
}))

vi.mock("next/navigation", () => ({
  redirect(url) {
    const error = new Error(`redirect ${url}`)
    error.url = url
    error.digest = "NEXT_REDIRECT"
    throw error
  },
  notFound() {
    const error = new Error("not found")
    error.notFound = true
    error.digest = "NEXT_NOT_FOUND"
    throw error
  },
  useRouter: () => globalThis.__next.router,
  usePathname: () => globalThis.__next.pathname,
  useSearchParams: () => globalThis.__next.searchParams,
}))

vi.mock("next/cache", () => ({
  revalidatePath(path) {
    globalThis.__next.revalidated.push(path)
  },
}))

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }) => {
    return React.createElement("a", { href: typeof href === "string" ? href : "", ...props }, children)
  },
}))

globalThis.__next.router = {
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}
globalThis.__next.pathname = "/"
globalThis.__next.searchParams = new URLSearchParams()
