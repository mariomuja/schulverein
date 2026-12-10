import { afterEach, describe, expect, it } from "vitest"
import { GET } from "../app/api/version/route.js"
import { appVersion } from "../lib/app-version.mjs"

afterEach(() => {
  delete process.env.NEXT_PUBLIC_APP_VERSION
  delete process.env.VERCEL_GIT_COMMIT_SHA
})

describe("app version", () => {
  it("uses the published version, then the commit, then local", () => {
    delete process.env.NEXT_PUBLIC_APP_VERSION
    delete process.env.VERCEL_GIT_COMMIT_SHA
    expect(appVersion()).toBe("local")
    process.env.NEXT_PUBLIC_APP_VERSION = "  "
    expect(appVersion()).toBe("local")
    delete process.env.NEXT_PUBLIC_APP_VERSION
    process.env.VERCEL_GIT_COMMIT_SHA = " abc "
    expect(appVersion()).toBe("abc")
    process.env.NEXT_PUBLIC_APP_VERSION = " sha "
    expect(appVersion()).toBe("sha")
  })

  it("returns the current version without caching", async () => {
    process.env.NEXT_PUBLIC_APP_VERSION = "sha-1"
    const response = GET()
    expect(response.headers.get("Cache-Control")).toBe("no-store")
    expect(await response.json()).toEqual({ version: "sha-1" })
  })
})
