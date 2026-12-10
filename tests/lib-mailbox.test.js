import { describe, expect, it } from "vitest"
import { mailboxTask, resetMailboxTask } from "../lib/mailbox-task.js"
import { emailsHref, mailboxSlice } from "../lib/mailbox-view.mjs"

describe("mailbox snapshot", () => {
  it("keeps one load for the whole app session", async () => {
    resetMailboxTask()
    let calls = 0
    const first = mailboxTask(async () => {
      calls += 1
      return "geladen"
    })
    const second = mailboxTask(async () => {
      calls += 1
      return "erneut"
    })
    expect(await first).toBe("geladen")
    expect(await second).toBe("geladen")
    expect(calls).toBe(1)
    resetMailboxTask()
    expect(await mailboxTask(async () => "neu")).toBe("neu")
  })

  it("slices the stored mailbox without reading it again", () => {
    expect(emailsHref(5, 5)).toBe("/emails")
    expect(emailsHref(10, 5)).toBe("/emails?anzahl=10")
    expect(emailsHref(5, 10)).toBe("/emails?eingang=10")
    expect(emailsHref(10, 15)).toBe("/emails?anzahl=10&eingang=15")

    const five = Array.from({ length: 5 }, (_, index) => index)
    expect(mailboxSlice(null, 5)).toEqual({ mails: [], more: false, next: 10, error: "" })
    expect(mailboxSlice({ mails: "nein", error: "abruf" }, 5)).toEqual({
      mails: [],
      more: false,
      next: 10,
      error: "abruf",
    })
    expect(mailboxSlice({ mails: five, more: true }, 5).more).toBe(true)
    expect(mailboxSlice({ mails: five.concat([6]), more: false }, 5)).toMatchObject({
      mails: five,
      more: true,
      next: 10,
    })
    expect(mailboxSlice({ mails: five, more: true }, 1000).more).toBe(false)
  })
})