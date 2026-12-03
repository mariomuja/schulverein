import { beforeEach, expect } from "vitest"

export function resetAppState() {
  globalThis.__pg.query.mockReset()
  globalThis.__pg.clientQuery.mockReset()
  globalThis.__pg.query.mockImplementation(async () => ({ rows: [], rowCount: 0 }))
  globalThis.__pg.clientQuery.mockImplementation(async (text, params) => {
    if (text === "BEGIN" || text === "COMMIT" || text === "ROLLBACK") return { rows: [], rowCount: 0 }
    return globalThis.__pg.query(text, params)
  })
  globalThis.__pg.connects = 0
  globalThis.__next.cookies.clear()
  globalThis.__next.headers.clear()
  globalThis.__next.redirects.length = 0
  globalThis.__next.revalidated.length = 0
  globalThis.__next.pathname = "/"
  globalThis.__next.searchParams = new URLSearchParams()
  globalThis.__next.router.push.mockReset()
  globalThis.__next.router.replace.mockReset()
  globalThis.__next.router.refresh.mockReset()
  process.env.MEMBER_DATA_KEY = Buffer.alloc(32, 3).toString("base64")
  process.env.JOIN_SEAL_SECRET = "test-join-seal-secret"
  process.env.DATABASE_URL = "postgres://unit-test.invalid/schulverein"
}

export function useTestState() {
  beforeEach(() => {
    resetAppState()
  })
}

export function formData(entries = {}) {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) {
    if (value == null) continue
    if (Array.isArray(value)) value.forEach((item) => data.append(key, item))
    else data.set(key, value)
  }
  return data
}

export async function redirected(run) {
  try {
    const result = await run()
    return { result, url: null }
  } catch (error) {
    if (error?.digest === "NEXT_REDIRECT") return { result: null, url: error.url }
    throw error
  }
}

export function expectRedirect(url) {
  return expect(url).toBeTruthy()
}

export function sqlIncludes(call, snippet) {
  return String(call?.[0] ?? "").includes(snippet)
}
