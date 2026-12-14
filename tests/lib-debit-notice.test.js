import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("../lib/outgoing-mail.js", () => ({
  getMailTemplate: vi.fn(),
}))

vi.mock("../lib/members.js", () => ({
  listMemberRecords: vi.fn(),
  splitEmails: (value) => String(value ?? "")
    .split(/[;,\s]+/)
    .map((part) => part.trim())
    .filter((part) => part.includes("@")),
}))

vi.mock("../lib/mail.mjs", () => ({
  sendPlainMails: vi.fn(),
}))

import { debitNoticeSent, deliverDebitNotice } from "../lib/debit-notice.js"
import { sendPlainMails } from "../lib/mail.mjs"
import { listMemberRecords } from "../lib/members.js"
import { getMailTemplate } from "../lib/outgoing-mail.js"

const user = { id: 1, name: "Ada" }
const template = {
  subject: "Vorankündigung der Abbuchung",
  body: "Liebes Mitglied,\n\nHinweis an schulverein@gymnasium-heidberg.de",
}

beforeEach(() => {
  getMailTemplate.mockReset()
  listMemberRecords.mockReset()
  sendPlainMails.mockReset()
  globalThis.__pg.query.mockClear()
})

describe("Vorankündigung", () => {
  it("erkennt eine Vorankündigung aus diesem Jahr", async () => {
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [] })
    expect(await debitNoticeSent()).toBe(false)
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [{ id: 1 }] })
    expect(await debitNoticeSent(2026)).toBe(true)
    const lookup = globalThis.__pg.query.mock.calls.at(-1)
    expect(String(lookup[0])).toContain("vorankuendigung")
    expect(lookup[1]).toEqual([2026])
  })

  it("lehnt eine fehlende oder leere Vorlage ab", async () => {
    getMailTemplate.mockResolvedValueOnce(null)
    expect((await deliverDebitNotice({ user })).error).toContain("fehlt")
    getMailTemplate.mockResolvedValueOnce({ subject: "  ", body: "Text" })
    expect((await deliverDebitNotice({ user })).error).toContain("leer")
    getMailTemplate.mockResolvedValueOnce({ subject: "Hinweis", body: "  " })
    expect((await deliverDebitNotice({ user })).error).toContain("leer")
  })

  it("sendet dieselbe Mail einzeln und zählt Fehlschläge", async () => {
    getMailTemplate.mockResolvedValue(template)
    listMemberRecords.mockResolvedValueOnce([])
    expect((await deliverDebitNotice({ user })).error).toContain("keine Mitglieder")

    listMemberRecords.mockResolvedValueOnce([
      { email: "Ada@Example.de ada@example.de kein a@b bea@example.de" },
      { email: "ada@example.de" },
      { email: "" },
    ])
    sendPlainMails.mockResolvedValueOnce([true, false])
    const partial = await deliverDebitNotice({ user })
    expect(partial.message).toContain("1 Adressen")
    expect(partial.message).toContain("1 Zustellungen")
    const sent = sendPlainMails.mock.calls[0][0]
    expect(sent.map((message) => message.to)).toEqual(["Ada@Example.de", "bea@example.de"])
    expect(sent[0].text).toBe(sent[1].text)
    expect(sent[0].subject).toBe("Vorankündigung der Abbuchung")

    listMemberRecords.mockResolvedValueOnce([{ email: "ada@example.de" }])
    sendPlainMails.mockResolvedValueOnce([false])
    expect((await deliverDebitNotice({ user })).error).toContain("nicht zugestellt")

    listMemberRecords.mockResolvedValueOnce([{ email: "ada@example.de" }, { email: "bea@example.de" }])
    sendPlainMails.mockResolvedValueOnce([true, true])
    const done = await deliverDebitNotice({ user })
    expect(done.message).toBe("Die Vorankündigung wurde an 2 Adressen gesendet.")
    const logged = globalThis.__pg.query.mock.calls.findLast((call) => String(call[0]).includes("audit_log"))
    expect(logged[1][2]).toBe("vorankuendigung")
    expect(logged[1][4]).toContain("2 Adressen")
  })
})
