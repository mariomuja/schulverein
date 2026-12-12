import { describe, expect, it } from "vitest"
import { middleware, config } from "../middleware.js"

function call({ pathname = "/", method = "GET", cookie, headers = {}, query = "" } = {}) {
  const request = {
    headers: new Headers(headers),
    nextUrl: new URL(`https://example.test${pathname}${query ? `?${query}` : ""}`),
    method,
    url: `https://example.test${pathname}`,
    cookies: {
      get(name) {
        if (name !== "sv_join" || cookie === undefined) return undefined
        return { name, value: cookie }
      },
    },
  }
  return middleware(request)
}

function joinHeader(response) {
  return response.headers.get("x-middleware-request-x-join-page")
}

describe("middleware", () => {
  it("publishes a matcher", () => {
    expect(Array.isArray(config.matcher)).toBe(true)
    expect(typeof config.matcher[0]).toBe("string")
    expect(config.matcher[0].length).toBeGreaterThan(0)
  })

  it("continues without a join cookie and strips a client join header", () => {
    const response = call({ pathname: "/mitglieder", headers: { "x-join-page": "1", "x-join-form": "1", "x-join-lang": "en" } })
    expect(response.status).toBe(200)
    expect(joinHeader(response)).toBeNull()
    expect(response.headers.get("x-middleware-request-x-join-form")).toBeNull()
    expect(response.headers.get("x-middleware-request-x-join-lang")).toBeNull()
    expect(response.headers.get("location")).toBeNull()
  })

  it("treats an empty join cookie as no session", () => {
    const response = call({ pathname: "/export", cookie: "" })
    expect(response.status).toBe(200)
    expect(response.headers.get("location")).toBeNull()
  })

  it("marks the join page and replaces a client join header", () => {
    const exact = call({ pathname: "/beitritt", query: "sprache=en", headers: { "x-join-page": "0", "x-join-form": "0" } })
    expect(exact.status).toBe(200)
    expect(joinHeader(exact)).toBe("1")
    expect(exact.headers.get("x-middleware-request-x-join-form")).toBe("1")
    expect(exact.headers.get("x-middleware-request-x-join-lang")).toBe("en")

    const nested = call({ pathname: "/beitritt/bestaetigt", cookie: "join-session" })
    expect(nested.status).toBe(200)
    expect(joinHeader(nested)).toBe("1")
    expect(nested.headers.get("x-middleware-request-x-join-form")).toBeNull()
  })

  it("allows a token-shaped path for a join session", () => {
    const response = call({ pathname: `/${"a".repeat(20)}`, cookie: "join-session" })
    expect(response.status).toBe(200)
    expect(response.headers.get("location")).toBeNull()
    expect(joinHeader(response)).toBeNull()
  })

  it("redirects a join session away from reserved and other blocked paths", () => {
    const reserved = call({ pathname: "/mitglieder", cookie: "join-session" })
    expect(reserved.status).toBe(307)
    expect(reserved.headers.get("location")).toBe("https://example.test/beitritt")

    const head = call({ pathname: "/api", method: "HEAD", cookie: "join-session" })
    expect(head.status).toBe(307)
    expect(head.headers.get("location")).toBe("https://example.test/beitritt")

    const root = call({ pathname: "/", cookie: "join-session" })
    expect(root.status).toBe(307)

    const nested = call({ pathname: "/export/pdf", cookie: "join-session" })
    expect(nested.status).toBe(307)

    const short = call({ pathname: "/beitrittX", cookie: "join-session" })
    expect(short.status).toBe(307)

    for (const pathname of ["/vorlagen", "/emails", "/statistik", "/einnahmen", "/kontoauszug", "/aenderungen", "/export", "/beleg", "/protokoll", "/protokolle", "/dokumente", "/anmelden"]) {
      expect(call({ pathname, cookie: "join-session" }).status).toBe(307)
    }
  })

  it("lets a join session read the app version", () => {
    const response = call({ pathname: "/api/version", cookie: "join-session" })
    expect(response.status).toBe(200)
    expect(response.headers.get("location")).toBeNull()
  })

  it("rejects blocked non-GET requests from a join session", () => {
    const post = call({ pathname: "/mitglieder", method: "POST", cookie: "join-session" })
    expect(post.status).toBe(403)
    expect(post.headers.get("location")).toBeNull()

    const put = call({ pathname: "/", method: "PUT", cookie: "join-session" })
    expect(put.status).toBe(403)
  })
})
