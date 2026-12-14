import { describe, expect, it } from "vitest"
import { contentSecurityPolicy, scriptSrc, scriptSrcAllowsEval } from "../lib/csp.mjs"

function directive(policy, name) {
  return policy
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name} `))
}

describe("content security policy", () => {
  it("keeps Next.js hydration and WASM for every client page in production", () => {
    const policy = contentSecurityPolicy({ production: true })
    const scripts = directive(policy, "script-src")
    expect(scripts).toBe(scriptSrc({ production: true }))
    expect(scripts).toContain("'unsafe-inline'")
    expect(scripts).toContain("'wasm-unsafe-eval'")
    expect(scripts).toContain("'self'")
    expect(scriptSrcAllowsEval(scripts)).toBe(false)
    expect(policy).toContain("worker-src 'self' blob:")
    expect(policy).toContain("connect-src 'self'")
    expect(policy).not.toContain("cdn.jsdelivr.net")
    expect(policy).toContain("form-action 'self'")
  })

  it("allows webpack eval only outside production", () => {
    const scripts = scriptSrc({ production: false })
    expect(scriptSrcAllowsEval(scripts)).toBe(true)
    expect(scripts).toContain("'unsafe-inline'")
    expect(scripts).toContain("'wasm-unsafe-eval'")
    expect(contentSecurityPolicy({ production: false })).toContain(scripts)
    expect(contentSecurityPolicy({ production: false })).not.toContain("cdn.jsdelivr.net")
    expect(contentSecurityPolicy()).toBe(contentSecurityPolicy({ production: true }))
    expect(scriptSrc()).toBe(scriptSrc({ production: true }))
    expect(scriptSrcAllowsEval("")).toBe(false)
  })
})
