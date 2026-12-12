// @vitest-environment happy-dom
import { createElement as h } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import BoardError from "../app/error.js"

afterEach(() => cleanup())

describe("Fehlerseite", () => {
  it("erklaert den Fehler auf Deutsch und versucht es erneut", () => {
    const retry = vi.fn()
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {})
    const failure = new Error("kaputt")
    try {
      render(h(BoardError, { error: failure, retry }))
      const alert = screen.getByRole("alert")
      expect(alert.textContent).toContain("Die Seite konnte nicht geladen werden.")
      expect(alert.textContent).toContain("Bitte den Vorgang erneut versuchen.")
      const button = screen.getByRole("button", { name: "Erneut versuchen" })
      expect(button.className).toContain("w-100")
      expect(button.className).toContain("text-wrap")
      fireEvent.click(button)
      expect(retry).toHaveBeenCalledTimes(1)
      expect(errorLog).toHaveBeenCalledWith(failure)
    } finally {
      errorLog.mockRestore()
    }
  })
})
