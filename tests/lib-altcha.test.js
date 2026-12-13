import { solveChallenge } from "altcha-lib"
import { deriveKey } from "altcha-lib/algorithms/sha"
import { afterEach, describe, expect, it } from "vitest"
import { createJoinChallenge, verifyAltcha } from "../lib/altcha.js"

function payloadFor(challenge, solution) {
  return Buffer.from(JSON.stringify({ challenge, solution })).toString("base64")
}

afterEach(() => {
  delete process.env.ALTCHA_HMAC_KEY
})

describe("altcha", () => {
  it("skips the check until a key is configured", async () => {
    delete process.env.ALTCHA_HMAC_KEY
    expect(await createJoinChallenge("n")).toBeNull()
    expect(await verifyAltcha(undefined, "n")).toEqual({ ok: true, skipped: true })
    process.env.ALTCHA_HMAC_KEY = "   "
    expect(await verifyAltcha("", "n")).toEqual({ ok: true, skipped: true })
  })

  it("accepts a solved challenge for the same form and rejects the rest", async () => {
    process.env.ALTCHA_HMAC_KEY = "first-secret"
    const first = await createJoinChallenge("form-nonce")
    const again = await createJoinChallenge("form-nonce")
    expect(first.parameters.data.challengeId).toBe("form-nonce")
    expect(again.parameters.data.challengeId).toBe("form-nonce")
    process.env.ALTCHA_HMAC_KEY = "second-secret"
    const rotated = await createJoinChallenge("other")
    expect(rotated.parameters.data.challengeId).toBe("other")
    process.env.ALTCHA_HMAC_KEY = "first-secret"

    const solution = await solveChallenge({ challenge: first, deriveKey })
    const payload = payloadFor(first, solution)
    expect(await verifyAltcha(`  ${payload}  `, "form-nonce")).toEqual({ ok: true })
    expect(await verifyAltcha(payload, "someone-else")).toEqual({ ok: false })
    expect(await verifyAltcha(payload, undefined)).toEqual({ ok: false })
    expect(await verifyAltcha("", "form-nonce")).toEqual({ ok: false })
    expect(await verifyAltcha("   ", "form-nonce")).toEqual({ ok: false })
    expect(await verifyAltcha("x".repeat(8193), "form-nonce")).toEqual({ ok: false })
    expect(await verifyAltcha("not-a-payload", "form-nonce")).toEqual({ ok: false })

    const tampered = JSON.parse(Buffer.from(payload, "base64").toString())
    tampered.challenge.parameters.data.challengeId = "someone-else"
    expect(await verifyAltcha(Buffer.from(JSON.stringify(tampered)).toString("base64"), "someone-else")).toEqual({ ok: false })
  })
})
