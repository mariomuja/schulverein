// @vitest-environment happy-dom
import { createElement as h } from "react"
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("react", async () => {
  const actual = await vi.importActual("react")
  const { applyReactFlags } = await import("./components-react-flags.js")
  return applyReactFlags(actual)
})

const openNew = vi.fn()

vi.mock("../components/ComposeMailProvider.js", () => ({
  useComposeMail: () => ({ enabled: true, openNew }),
}))

vi.mock("../app/emails/load.js", () => ({
  deleteMailboxMail: vi.fn(),
}))

import MailboxLists from "../components/MailboxLists.js"
import { MailboxContext } from "../components/MailboxProvider.js"
import { useTestState } from "./helpers.js"

useTestState()

afterEach(() => {
  cleanup()
  openNew.mockReset()
})

describe("MailboxLists", () => {
  it("shows the new mail button with a loaded mailbox", () => {
    const mailbox = {
      snapshot: {
        sent: { mails: [], more: false },
        inbox: { mails: [], more: false },
        sentCount: 5,
        inboxCount: 5,
      },
      reload: vi.fn(),
      pending: false,
      dismiss: vi.fn(),
    }
    render(h(MailboxContext.Provider, { value: mailbox }, h(MailboxLists, { sentCount: 5, inboxCount: 5 })))
    expect(screen.getByRole("button", { name: "Neue Mail" })).toBeTruthy()
  })
})