import { afterEach, describe, expect, it, vi } from "vitest"
import { DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT } from "../app/api/posteingang/route.js"
import { readInbox } from "../lib/inbox.mjs"

vi.mock("../lib/inbox.mjs", async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    readInbox: vi.fn(async () => ({ mails: [], error: "" })),
  }
})

const secret = "c".repeat(32)

function request(authorization) {
  const headers = authorization ? { authorization } : undefined
  return new Request("https://example.test/api/posteingang", { headers })
}

afterEach(() => {
  delete process.env.INBOX_READ_TOKEN
  readInbox.mockReset()
  readInbox.mockResolvedValue({ mails: [], error: "" })
})

describe("hidden inbox route", () => {
  it("stays hidden without the bearer secret", async () => {
    process.env.INBOX_READ_TOKEN = secret
    for (const respond of [POST, PUT, PATCH, DELETE, HEAD, OPTIONS]) {
      const response = respond()
      expect(response.status).toBe(404)
      expect(await response.text()).toBe("")
    }
    const missing = await GET(request())
    expect(missing.status).toBe(404)
    const wrong = await GET(request(`Bearer ${"d".repeat(32)}`))
    expect(wrong.status).toBe(404)
    expect(readInbox).not.toHaveBeenCalled()
  })

  it("returns the inbox only for the bearer secret", async () => {
    process.env.INBOX_READ_TOKEN = secret
    readInbox.mockResolvedValueOnce({
      mails: [{ sentAt: "10.12.2026, 11:30", subject: "Unzustellbar", sender: "Mailer", body: "Hinweis" }],
      error: "",
    })
    const allowed = await GET(request(`Bearer ${secret}`))
    expect(allowed.status).toBe(200)
    expect(allowed.headers.get("x-robots-tag")).toBe("noindex")
    expect(await allowed.json()).toEqual({
      mails: [{ sentAt: "10.12.2026, 11:30", subject: "Unzustellbar", sender: "Mailer", body: "Hinweis" }],
      error: "",
    })
    expect(readInbox).toHaveBeenCalledWith(20)

    readInbox.mockResolvedValueOnce({ mails: [], error: "abruf" })
    const failed = await GET(request(secret))
    expect(await failed.json()).toEqual({ mails: [], error: "abruf" })
  })
})
