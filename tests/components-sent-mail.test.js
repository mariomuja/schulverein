// @vitest-environment happy-dom
import { createElement as h } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("react", async () => {
  const actual = await vi.importActual("react")
  const { applyReactFlags } = await import("./components-react-flags.js")
  return applyReactFlags(actual)
})

import { useTestState } from "./helpers.js"
import SentMailList from "../components/SentMailList.js"

useTestState()

afterEach(() => {
  cleanup()
})

const full = {
  id: 1,
  sentAt: "09.12.2026, 23:36",
  subject: "Hallo",
  sender: "Verein",
  recipient: "ada@example.test",
  copyTo: "kasse@example.test",
  body: "Guten Tag",
  attachments: ["beleg.pdf", "note.txt"],
}

const empty = {
  id: 2,
  sentAt: "",
  subject: "",
  sender: "",
  recipient: "",
  copyTo: "",
  body: "",
  attachments: "keine",
}

describe("SentMailList", () => {
  it("shows an empty note", () => {
    render(h(SentMailList))
    expect(screen.getByText("Im Ordner Gesendet liegen keine Mails.")).toBeTruthy()
    cleanup()
    render(h(SentMailList, { mails: null }))
    expect(screen.getByText("Im Ordner Gesendet liegen keine Mails.")).toBeTruthy()
  })

  it("opens a hovered row and closes the mail", () => {
    const view = render(h(SentMailList, { mails: [full, empty] }))
    const fullRow = screen.getByText("Hallo").closest("tr")
    expect(fullRow.className).toContain("sent-mail-row")
    expect(screen.getByText("09.12.2026, 23:36").className).toContain("small")
    expect(screen.queryByText("Guten Tag")).toBeNull()
    fireEvent.keyDown(fullRow, { key: "a" })
    expect(screen.queryByRole("dialog")).toBeNull()
    fireEvent.keyDown(fullRow, { key: "Enter" })
    expect(screen.getByText("Guten Tag")).toBeTruthy()
    expect(screen.getByText(/kasse@example.test/)).toBeTruthy()
    expect(screen.getByText(/beleg.pdf, note.txt/)).toBeTruthy()
    fireEvent.keyDown(document.body, { key: "Enter" })
    expect(screen.getByRole("dialog")).toBeTruthy()
    fireEvent.click(screen.getByRole("dialog"))
    expect(screen.getByRole("dialog")).toBeTruthy()
    fireEvent.click(document.querySelector(".modal-backdrop"))
    expect(screen.queryByRole("dialog")).toBeNull()

    const emptyRow = screen.getByText("(ohne Betreff)").closest("tr")
    fireEvent.keyDown(emptyRow, { key: " " })
    expect(screen.getByText("Diese Mail hat keinen Text.")).toBeTruthy()
    expect(screen.queryByText(/^CC:/)).toBeNull()
    expect(screen.queryByText(/^Anhänge:/)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Schließen" }))
    expect(screen.queryByRole("dialog")).toBeNull()

    fireEvent.click(fullRow)
    expect(screen.getByRole("dialog")).toBeTruthy()
    fireEvent.click(document.querySelector(".member-delete-modal"))
    expect(screen.queryByRole("dialog")).toBeNull()

    fireEvent.click(fullRow)
    fireEvent.keyDown(document.body, { key: "Escape" })
    expect(screen.queryByRole("dialog")).toBeNull()
    fireEvent.click(fullRow)
    view.unmount()
    fireEvent.keyDown(document.body, { key: "Escape" })
  })

  it("shows a link at the end when further mails can be loaded", () => {
    render(h(SentMailList, { mails: [full, empty], moreHref: "/emails?anzahl=20" }))
    const link = screen.getByRole("link", { name: "Weitere Mails laden" })
    expect(link.getAttribute("href")).toBe("/emails?anzahl=20")
    const row = screen.getByText("Hallo").closest("tr")
    expect(row.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    cleanup()
    render(h(SentMailList, { mails: [full], moreHref: "" }))
    expect(screen.queryByRole("link", { name: "Weitere Mails laden" })).toBeNull()
    cleanup()
    render(h(SentMailList, {
      mails: [],
      caption: "Posteingang",
      emptyText: "Im Posteingang liegen keine Mails.",
      whenLabel: "Empfangen",
    }))
    expect(screen.getByText("Im Posteingang liegen keine Mails.")).toBeTruthy()
  })

  it("asks before deleting a mail and leaves the row when the deletion fails", async () => {
    const onDelete = vi.fn(async () => ({ ok: false, error: "loeschen" }))
    render(h(SentMailList, { mails: [full, empty], onDelete }))
    fireEvent.click(screen.getAllByRole("button", { name: "Mail löschen" })[0])
    expect(screen.queryByText("Guten Tag")).toBeNull()
    expect(screen.getByText(/wirklich löschen/)).toBeTruthy()
    fireEvent.click(screen.getByRole("dialog"))
    expect(screen.getByRole("dialog")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(onDelete).not.toHaveBeenCalled()

    fireEvent.click(screen.getAllByRole("button", { name: "Mail löschen" })[0])
    fireEvent.click(document.querySelector(".member-delete-backdrop"))
    expect(screen.queryByRole("dialog")).toBeNull()

    fireEvent.click(screen.getAllByRole("button", { name: "Mail löschen" })[0])
    fireEvent.keyDown(document.body, { key: "Escape" })
    expect(screen.queryByRole("dialog")).toBeNull()

    fireEvent.click(screen.getAllByRole("button", { name: "Mail löschen" })[1])
    expect(screen.getByText(/\(ohne Betreff\) wirklich löschen/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Schließen" }))
    expect(screen.queryByRole("dialog")).toBeNull()

    fireEvent.click(screen.getAllByRole("button", { name: "Mail löschen" })[0])
    fireEvent.click(screen.getByRole("button", { name: "Löschen" }))
    await act(async () => {})
    expect(onDelete).toHaveBeenCalledWith(full)
    expect(screen.getByText("Die Mail konnte nicht gelöscht werden.")).toBeTruthy()
    expect(screen.getByRole("cell", { name: "Hallo" })).toBeTruthy()

    cleanup()
    const hanging = vi.fn(() => new Promise((resolve) => {
      hanging.release = resolve
    }))
    render(h(SentMailList, { mails: [full], onDelete: hanging }))
    fireEvent.click(screen.getByRole("button", { name: "Mail löschen" }))
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Löschen" }))
    })
    expect(screen.getByRole("button", { name: "Löschen" }).disabled).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Löschen" }))
    expect(hanging).toHaveBeenCalledTimes(1)
    await act(async () => {
      hanging.release({ ok: true })
    })
    expect(screen.queryByRole("dialog")).toBeNull()

    cleanup()
    render(h(SentMailList, { mails: [full] }))
    fireEvent.click(screen.getByRole("button", { name: "Mail löschen" }))
    fireEvent.click(screen.getByRole("button", { name: "Löschen" }))
    await act(async () => {})
    expect(screen.getByText("Die Mail konnte nicht gelöscht werden.")).toBeTruthy()
  })
})
