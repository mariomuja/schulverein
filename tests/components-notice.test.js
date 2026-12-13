// @vitest-environment happy-dom
import { createElement as h } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, deferred } from "./components-support.js"
import NewApplicationNotice from "../components/NewApplicationNotice.js"
import OnlineArrivalNotice from "../components/OnlineArrivalNotice.js"
import SentMailNotice from "../components/SentMailNotice.js"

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
    expect(screen.getByText("Es gibt einen neuen Förderantrag.")).toBeTruthy()
    expect(screen.getByText("Es gibt ein neues Mitglied.")).toBeTruthy()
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

describe("OnlineArrivalNotice", () => {
  it("shows who just came online for five seconds", async () => {
    let online = [{ id: 4, name: "Meike" }]
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ online }),
    })))
    render(h(OnlineArrivalNotice))
    await settle()
    expect(screen.queryByRole("status")).toBeNull()

    online = [{ id: 4, name: "Meike" }, { id: 8, name: "Ida" }]
    await settle(5000)
    expect(screen.getByText("Ida ist jetzt online")).toBeTruthy()
    expect(document.querySelector("[data-notice='online']").className).toContain("alert-warning")
    const heard = vi.fn()
    window.addEventListener("sv-open-chat", heard)
    fireEvent.click(screen.getByText("Ida ist jetzt online"))
    fireEvent.click(screen.getByRole("button", { name: "Chat" }))
    expect(heard).toHaveBeenCalledTimes(2)
    expect(heard.mock.calls[0][0].detail).toEqual({ draft: "Hallo @Ida" })
    expect(heard.mock.calls[1][0].detail).toEqual({ draft: "Hallo @Ida" })
    window.removeEventListener("sv-open-chat", heard)
    await settle(4999)
    expect(screen.getByText("Ida ist jetzt online")).toBeTruthy()
    await settle(1)
    expect(screen.queryByText("Ida ist jetzt online")).toBeNull()

    online = []
    await settle(5000)
    expect(screen.queryByRole("status")).toBeNull()
    online = [{ id: 4, name: "Meike" }, { id: 9, name: "Bea" }]
    await settle(5000)
    expect(screen.getByText("Meike ist jetzt online")).toBeTruthy()
    expect(screen.getByText("Bea ist jetzt online")).toBeTruthy()
    expect(screen.getAllByRole("button", { name: "Chat" })).toHaveLength(2)
    const drafts = vi.fn()
    window.addEventListener("sv-open-chat", drafts)
    fireEvent.click(screen.getByText("Meike ist jetzt online"))
    fireEvent.click(screen.getByText("Bea ist jetzt online"))
    expect(drafts.mock.calls.map((call) => call[0].detail.draft)).toEqual(["Hallo @Meike", "Hallo @Bea"])
    window.removeEventListener("sv-open-chat", drafts)
  })

  it("shows a new chat message from someone else for five seconds", async () => {
    let messages = [{ id: 1, userId: 4, name: "Meike", text: "Hallo" }]
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ online: [], messages, selfId: 4 }),
    })))
    render(h(OnlineArrivalNotice))
    await settle()
    expect(screen.queryByText(/Eine neue Nachricht/)).toBeNull()

    messages = [
      { id: 1, userId: 4, name: "Meike", text: "Hallo" },
      { id: 2, userId: 4, name: "Meike", text: "von mir" },
      { id: 3, userId: 8, name: "Ida", text: "der ganze Text bleibt verborgen" },
    ]
    await settle(5000)
    expect(screen.getByText("Eine neue Nachricht im Chat von Ida.")).toBeTruthy()
    expect(screen.queryByText("Eine neue Nachricht im Chat von Meike.")).toBeNull()
    expect(screen.queryByText(/der ganze Text/)).toBeNull()
    expect(document.querySelector("[data-notice='nachricht']").className).toContain("alert-warning")
    const heard = vi.fn()
    window.addEventListener("sv-open-chat", heard)
    fireEvent.click(document.querySelector("[data-notice='nachricht']"))
    fireEvent.click(screen.getByRole("button", { name: "Antworten" }))
    expect(heard).toHaveBeenCalledTimes(2)
    window.removeEventListener("sv-open-chat", heard)
    await settle(4999)
    expect(screen.getByText("Eine neue Nachricht im Chat von Ida.")).toBeTruthy()
    await settle(1)
    expect(screen.queryByText("Eine neue Nachricht im Chat von Ida.")).toBeNull()

    messages = [
      ...messages,
      { id: 4, userId: 9, name: "Bea", text: "auch" },
    ]
    await settle(5000)
    expect(screen.getByText("Eine neue Nachricht im Chat von Bea.")).toBeTruthy()
    expect(screen.queryByText(/Eine neue Nachricht im Chat von Ida/)).toBeNull()
  })

  it("skips the sender even when someone else has the same given name", async () => {
    let messages = [{ id: 1, userId: 9, name: "Ida", text: "alt" }]
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ online: [], messages, selfId: 8 }),
    })))
    render(h(OnlineArrivalNotice))
    await settle()
    messages = [...messages, { id: 2, userId: 8, name: "Ida", text: "von mir" }]
    await settle(5000)
    expect(screen.queryByText(/Eine neue Nachricht/)).toBeNull()
    messages = [...messages, { id: 3, userId: 9, name: "Ida", text: "von der anderen Ida" }]
    await settle(5000)
    expect(screen.getByText("Eine neue Nachricht im Chat von Ida.")).toBeTruthy()
    expect(screen.queryByText(/von mir|von der anderen/)).toBeNull()
  })

  it("shows a stored mention once when that person is online again", async () => {
    let mentions = ["Bea"]
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ online: [], messages: [], selfId: 4, mentions }),
    })))
    render(h(OnlineArrivalNotice))
    await settle()
    expect(screen.getByText("Eine neue Nachricht im Chat von Bea.")).toBeTruthy()
    const heard = vi.fn()
    window.addEventListener("sv-open-chat", heard)
    fireEvent.click(screen.getByRole("button", { name: "Antworten" }))
    expect(heard).toHaveBeenCalledTimes(1)
    expect(heard.mock.calls[0][0].detail).toBeUndefined()
    window.removeEventListener("sv-open-chat", heard)
    mentions = []
    await settle(5000)
    expect(screen.queryByText(/Eine neue Nachricht/)).toBeNull()
    await settle(5000)
    expect(screen.queryByText(/Eine neue Nachricht/)).toBeNull()
  })

  it("places the chat notice above the greeting when that slot exists", async () => {
    const slot = document.createElement("div")
    slot.id = "sv-chat-message-notice"
    document.body.appendChild(slot)
    let messages = [{ id: 1, userId: 4, name: "Meike", text: "Hallo" }]
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ online: [], messages, selfId: 4 }),
    })))
    render(h(OnlineArrivalNotice))
    await settle()
    messages = [...messages, { id: 2, userId: 8, name: "Ida", text: "neu" }]
    await settle(5000)
    expect(slot.querySelector("[data-notice='nachricht']").textContent).toContain("Eine neue Nachricht im Chat von Ida.")
    expect(slot.querySelector("button").textContent).toBe("Antworten")
    slot.remove()
  })

  it("stays quiet when the request fails", async () => {
    const pending = deferred()
    vi.stubGlobal("fetch", vi.fn(() => pending.promise))
    const view = render(h(OnlineArrivalNotice))
    view.unmount()
    await act(async () => {
      pending.resolve({ ok: true, json: async () => ({ online: [{ id: 4, name: "Meike" }] }) })
      await pending.promise
    })
    expect(screen.queryByRole("status")).toBeNull()

    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("netz")
    }))
    render(h(OnlineArrivalNotice))
    await settle(5000)
    expect(screen.queryByRole("status")).toBeNull()

    cleanup()
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) })))
    render(h(OnlineArrivalNotice))
    await settle()
    expect(screen.queryByRole("status")).toBeNull()

    cleanup()
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("json")
      },
    })))
    render(h(OnlineArrivalNotice))
    await settle()
    expect(screen.queryByRole("status")).toBeNull()
  })
})

describe("SentMailNotice", () => {
  it("shows the arrival for five seconds and links to the emails tab", async () => {
    const view = render(h(SentMailNotice, { count: 1 }))
    const link = screen.getByRole("link", { name: "Es ist eine neue eMail eingegangen." })
    expect(link.getAttribute("href")).toBe("/emails")
    expect(link.className).toContain("alert-warning")
    await settle(4999)
    expect(screen.getByRole("link", { name: "Es ist eine neue eMail eingegangen." })).toBeTruthy()
    await settle(1)
    expect(screen.queryByRole("link", { name: /eingegangen/ })).toBeNull()
    view.unmount()

    render(h(SentMailNotice, { count: 4 }))
    expect(screen.getByRole("link", { name: "Es sind 4 neue eMails eingegangen." })).toBeTruthy()
    cleanup()
    render(h(SentMailNotice, { count: 0 }))
    expect(screen.queryByText(/eingegangen/)).toBeNull()
  })
})
