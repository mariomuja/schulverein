// @vitest-environment happy-dom
import { createElement as h } from "react"
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act } from "./components-support.js"
import NewApplicationNotice from "../components/NewApplicationNotice.js"

vi.mock("react", async () => {
  const actual = await vi.importActual("react")
  const { applyReactFlags } = await import("./components-react-flags.js")
  return applyReactFlags(actual)
})

let body = { ids: [1], members: [4] }

beforeEach(() => {
  vi.useFakeTimers()
  body = { ids: [1], members: [4] }
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => body,
  })))
  globalThis.__next.pathname = "/"
  globalThis.__next.router.push.mockReset()
  globalThis.__next.router.refresh.mockReset()
  window.history.replaceState({}, "", "/")
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function settle(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe("NewApplicationNotice", () => {
  it("shows a new application and a new member for five seconds", async () => {
    render(h(NewApplicationNotice))
    await settle()
    expect(screen.queryByText(/Förderantrag|Mitglied/)).toBeNull()

    body = { ids: [1, 2], members: [4, 8] }
    await settle(2000)
    expect(screen.getByText("Es gibt einen neuen Förderantrag.")).toBeTruthy()
    expect(screen.getByText("Es gibt ein neues Mitglied.")).toBeTruthy()
    expect(globalThis.__next.router.refresh).toHaveBeenCalled()

    await settle(4999)
    expect(screen.getByText("Es gibt einen neuen Förderantrag.")).toBeTruthy()
    await settle(1)
    expect(document.querySelector("[data-notice='antrag']").className).toContain("d-none")

    body = { ids: [1, 2, 3], members: [4, 8, 9] }
    await settle(2000)
    expect(screen.getByText("Es gibt neue Förderanträge.")).toBeTruthy()
    expect(screen.getByText("Es gibt neue Mitglieder.")).toBeTruthy()
  })

  it("opens the application list when the current filter would hide the new one", async () => {
    window.history.replaceState({}, "", "/?filter=abgeschlossen&sort=asc")
    render(h(NewApplicationNotice))
    await settle()
    body = { ids: [1, 2], members: [4] }
    await settle(2000)
    expect(globalThis.__next.router.push).toHaveBeenCalledWith("/?sort=asc")
    expect(globalThis.__next.router.refresh).not.toHaveBeenCalled()
  })

  it("stays off the join page", async () => {
    globalThis.__next.pathname = "/beitritt"
    render(h(NewApplicationNotice))
    await settle(2000)
    expect(document.querySelector("[data-notice='antrag']")).toBeNull()
    expect(globalThis.fetch).not.toHaveBeenCalled()

    cleanup()
    globalThis.__next.pathname = "/beitritt/bestaetigt"
    render(h(NewApplicationNotice))
    await settle()
    expect(document.querySelector("[data-notice='antrag']")).toBeNull()
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it("stays quiet when the request fails or nothing is new", async () => {
    globalThis.fetch.mockRejectedValueOnce(new Error("netz"))
    render(h(NewApplicationNotice))
    await settle()
    expect(document.querySelector("[data-notice='antrag']").dataset.status).toBe("fetch-failed")

    globalThis.fetch.mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) })
    await settle(2000)
    expect(document.querySelector("[data-notice='antrag']").dataset.status).toBe("http-401")

    globalThis.fetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ids: "nein", members: null }) })
    await settle(2000)
    expect(screen.queryByText(/Förderantrag|Mitglied/)).toBeNull()
    expect(globalThis.__next.router.refresh).not.toHaveBeenCalled()
  })
})
