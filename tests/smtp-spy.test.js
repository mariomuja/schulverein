import { expect, it, vi } from "vitest"
import net from "net"
import { sendPlainMails } from "../lib/mail.mjs"

it("sees the socket mock", async () => {
  const spy = vi.spyOn(net, "connect").mockImplementation(() => {
    throw new Error("mocked")
  })
  process.env.MAIL_HOST = "smtp.example.test"
  process.env.MAIL_USER = "mailer"
  process.env.MAIL_PASSWORD = "secret"
  process.env.MAIL_FROM = "mailer@example.test"
  const result = await sendPlainMails([{ to: "ada@example.de", subject: "Hi", text: "Text" }])
  expect(spy).toHaveBeenCalled()
  expect(result).toEqual([false])
}, 2000)
