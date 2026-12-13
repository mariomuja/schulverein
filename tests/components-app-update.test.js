// @vitest-environment happy-dom
import { createElement as h } from "react"
import { cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("react", async () => {
  const actual = await vi.importActual("react")
  const { applyReactFlags } = await import("./components-react-flags.js")
  return applyReactFlags(actual)
})

import { act, deferred, installBrowser } from "./components-support.js"
import AppUpdate from "../components/AppUpdate.js"

let restoreBrowser = () => {}
let visibility = "visible"
let payload = { ok: true, body: { version: "sha-1" } }

beforeEach(() => {
  restoreBrowser = installBrowser()
  vi.useFakeTimers()
  visibility = "visible"
  payload = { ok: true, body: { version: "sha-1" } }
  sessionStorage.clear()
  delete process.env.NEXT_PUBLIC_APP_VERSION
  delete process.env.VERCEL_GIT_COMMIT_SHA
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get() {
      return visibility
    },
  })
  vi.stubGlobal("fetch", vi.fn(async () => {
    if (payload.reject) throw new Error("netz")
    return {
      ok: payload.ok !== false,
      json: async () => {
        if (payload.jsonReject) throw new Error("json")
        return payload.body
      },
    }
  }))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  sessionStorage.clear()
  delete process.env.NEXT_PUBLIC_APP_VERSION
  delete process.env.VERCEL_GIT_COMMIT_SHA
  restoreBrowser()
})

async function settle(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

function showAgain() {
  document.dispatchEvent(new Event("visibilitychange"))
}

describe("AppUpdate", () => {
  it("stays quiet on a local build", async () => {
    render(h(AppUpdate))
    await settle(30000)
    expect(fetch).not.toHaveBeenCalled()
    expect(window.location.reload).not.toHaveBeenCalled()
  })

  it("reloads once when a newer build is published", async () => {
    process.env.NEXT_PUBLIC_APP_VERSION = "sha-1"
    visibility = "hidden"
    render(h(AppUpdate))
    await settle(30000)
    expect(fetch).not.toHaveBeenCalled()

    visibility = "visible"
    showAgain()
    await settle()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(window.location.reload).not.toHaveBeenCalled()

    payload = { ok: false, body: { version: "sha-2" } }
    showAgain()
    await settle()
    payload = { ok: true, body: null }
    showAgain()
    await settle()
    payload = { ok: true, body: { version: 2 } }
    showAgain()
    await settle()
    payload = { ok: true, body: { version: "  " } }
    showAgain()
    await settle()
    payload = { ok: true, body: { version: "local" } }
    showAgain()
    await settle()
    payload = { ok: true, body: { version: "sha-1" } }
    showAgain()
    await settle()
    payload = { reject: true }
    showAgain()
    await settle()
    payload = { jsonReject: true, body: { version: "sha-2" } }
    showAgain()
    await settle()
    expect(window.location.reload).not.toHaveBeenCalled()

    payload = { ok: true, body: { version: "sha-2" } }
    sessionStorage.setItem("sv-app-version", "sha-2")
    showAgain()
    await settle()
    expect(window.location.reload).not.toHaveBeenCalled()

    sessionStorage.removeItem("sv-app-version")
    const calls = fetch.mock.calls.length
    visibility = "hidden"
    await settle(30000)
    expect(fetch.mock.calls.length).toBe(calls)
    visibility = "visible"
    showAgain()
    await settle()
    expect(window.location.reload).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem("sv-app-version")).toBe("sha-2")

    showAgain()
    await settle(30000)
    expect(fetch.mock.calls.length).toBeGreaterThanOrEqual(calls + 1)
    expect(window.location.reload).toHaveBeenCalledTimes(1)
  })

  it("ignores a version that arrives after the page is gone", async () => {
    process.env.NEXT_PUBLIC_APP_VERSION = "sha-1"
    const pending = deferred()
    vi.stubGlobal("fetch", vi.fn(() => pending.promise))
    const view = render(h(AppUpdate))
    await settle()
    expect(fetch).toHaveBeenCalledTimes(1)
    view.unmount()
    await act(async () => {
      pending.resolve({
        ok: true,
        json: async () => ({ version: "sha-2" }),
      })
      await pending.promise
    })
    expect(window.location.reload).not.toHaveBeenCalled()
  })
})
