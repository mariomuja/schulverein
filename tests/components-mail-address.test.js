// @vitest-environment happy-dom
import { createElement as h } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("react", async () => {
  const actual = await vi.importActual("react")
  const { applyReactFlags } = await import("./components-react-flags.js")
  return applyReactFlags(actual)
})

const ask = vi.fn()
let composeEnabled = true

vi.mock("../components/ComposeMailProvider.js", () => ({
  useComposeMail: () => ({ enabled: composeEnabled, ask }),
}))

import ApplicantAddress from "../components/ApplicantAddress.js"
import MailAddressLink from "../components/MailAddressLink.js"
import { useTestState } from "./helpers.js"

useTestState()

afterEach(() => {
  cleanup()
  ask.mockReset()
  composeEnabled = true
})

describe("MailAddressLink", () => {
  it("asks before composing", () => {
    render(h(MailAddressLink, { address: "ada@example.com", className: "member-mail-link" }))
    const button = screen.getByRole("button", { name: "ada@example.com" })
    expect(button.className).toContain("member-mail-link")
    fireEvent.click(button)
    expect(ask).toHaveBeenCalledWith("ada@example.com")
  })

  it("shows plain text without compose access or invalid mail", () => {
    composeEnabled = false
    render(h(MailAddressLink, { address: "ada@example.com" }))
    expect(screen.getByText("ada@example.com").tagName).toBe("SPAN")
    cleanup()
    render(h(MailAddressLink, { address: "Ada Lovelace" }))
    expect(screen.getByText("Ada Lovelace").tagName).toBe("SPAN")
  })
})

describe("ApplicantAddress", () => {
  it("uses the mail link for email applicants", () => {
    render(h(ApplicantAddress, { applicant: "ada@example.com" }))
    const applicant = screen.getByRole("button", { name: "ada@example.com" })
    expect(applicant.className).not.toContain("member-mail-link")
    cleanup()
    render(h(ApplicantAddress, { applicant: "Ada Lovelace" }))
    expect(screen.getByText("Ada Lovelace")).toBeTruthy()
  })
})