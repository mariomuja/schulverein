// @vitest-environment happy-dom
import { createElement as h } from "react"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("react", async () => {
  const actual = await vi.importActual("react")
  const { applyReactFlags } = await import("./components-react-flags.js")
  return applyReactFlags(actual)
})

vi.mock("../app/actions", () => ({
  addStatementFiles: vi.fn(),
  removeStatementFile: vi.fn(),
}))

import ApplicationFold from "../components/ApplicationFold.js"
import LedgerPanel from "../components/LedgerPanel.js"
import StatementFiles from "../components/StatementFiles.js"
import { installBrowser } from "./components-support.js"
import { useTestState } from "./helpers.js"

useTestState()

let restoreBrowser = () => {}

beforeEach(() => {
  restoreBrowser = installBrowser()
})

afterEach(() => {
  cleanup()
  restoreBrowser()
})

const entries = [
  { id: 1, kind: "income", bookedOn: "2026-01-02", purpose: "Beitrag Verein" },
  { id: 2, kind: "income", bookedOn: "2026-06-01", purpose: "Zins" },
  { id: 3, kind: "expense", bookedOn: "2026-03-04", purpose: "Material Farbe" },
]

function section(title) {
  return within(screen.getByRole("heading", { name: title }).closest("section"))
}

describe("Einnahmen und Ausgaben", () => {
  it("sucht, sortiert und lässt den Betrag weg", () => {
    render(h(LedgerPanel, { entries }))
    expect(screen.getByText("Aktueller Kontostand: 25.704,55 EUR")).toBeTruthy()
    expect(screen.getByText("Termingeld 6 Monate: 15.000 EUR")).toBeTruthy()
    expect(screen.getByText("Termingeld 3 Monate: 25.000 EUR")).toBeTruthy()
    expect(screen.queryByText("Kontoauszug importieren")).toBeNull()
    expect(screen.queryByRole("columnheader", { name: /Betrag/ })).toBeNull()
    expect(section("Einnahmen").getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      expect.stringContaining("Datum"),
      expect.stringContaining("Verwendungszweck"),
    ])

    const income = section("Einnahmen")
    expect(income.getAllByRole("row")[1].textContent).toContain("Zins")
    fireEvent.click(income.getByRole("button", { name: /Datum/ }))
    expect(income.getAllByRole("row")[1].textContent).toContain("Beitrag Verein")
    fireEvent.click(income.getByRole("button", { name: /Verwendungszweck/ }))
    expect(income.getAllByRole("row")[1].textContent).toContain("Beitrag Verein")
    expect(income.getAllByRole("row")[2].textContent).toContain("Zins")

    fireEvent.change(screen.getByLabelText("Suche"), { target: { value: "MATERIAL" } })
    expect(section("Einnahmen").getByText("Keine passenden Buchungen.")).toBeTruthy()
    expect(section("Ausgaben").getByText("Material Farbe")).toBeTruthy()
    fireEvent.change(screen.getByLabelText("Suche"), { target: { value: "" } })
    expect(section("Einnahmen").getByText("Zins")).toBeTruthy()
    expect(section("Ausgaben").getByText("Material Farbe")).toBeTruthy()
    fireEvent.change(screen.getByLabelText("Suche"), { target: { value: "02.01.2026" } })
    expect(section("Einnahmen").getByText("Beitrag Verein")).toBeTruthy()
    expect(section("Ausgaben").getByText("Keine passenden Buchungen.")).toBeTruthy()
  })

  it("öffnet die Kontoauszüge in derselben Vorschau wie Belege", () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("offline")
    }))
    render(h(ApplicationFold, { title: "Kontoauszüge" }, h(StatementFiles, {
      files: [{ id: 4, name: "Auszug.pdf" }],
    })))
    fireEvent.click(screen.getByText("Kontoauszüge"))
    expect(screen.getByLabelText("Kontoauszug hinzufügen")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Auszug.pdf", exact: true }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByRole("heading", { name: "Auszug.pdf" })).toBeTruthy()
    expect(within(dialog).getByRole("link", { name: "Herunterladen" }).getAttribute("href")).toBe("/kontoauszug/4")
    vi.unstubAllGlobals()
  })
})
