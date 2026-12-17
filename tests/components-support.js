import { act } from "react"
import { fireEvent } from "@testing-library/react"
import { vi } from "vitest"
import "../lib/db.js"

globalThis.__reactFlags = globalThis.__reactFlags || { freeze: 0, doubleEffect: false, skipEffect: false }

export { act }

export const DE_IBAN = "DE41500105170123456789"
export const AT_IBAN = "AT611904300234573201"
export const CH_IBAN = "CH5800762ABCDEF123456"
export const GB_IBAN = "GB29NWBK60161331926819"

export const layout = {
  clientWidth: 900,
  tableWidth: 700,
  thWidth: 100,
  thWidths: null,
  wordWidth: 12,
  wordWidthFor: null,
  buttonWidth: 48,
  mediaMatches: false,
  captureThrows: false,
  execCommandResult: true,
  writeText: null,
  devicePixelRatio: 1,
}

export const hooks = {
  querySelectorAll: null,
  closest: null,
  querySelector: null,
}

export const resizeObservers = []

export function resetLayout() {
  layout.clientWidth = 900
  layout.tableWidth = 700
  layout.thWidth = 100
  layout.thWidths = null
  layout.wordWidth = 12
  layout.wordWidthFor = null
  layout.buttonWidth = 48
  layout.mediaMatches = false
  layout.captureThrows = false
  layout.execCommandResult = true
  layout.writeText = null
  layout.devicePixelRatio = 1
  hooks.querySelectorAll = null
  hooks.closest = null
  hooks.querySelector = null
  resizeObservers.length = 0
}

function rect(width, height = 24) {
  return {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON() {
      return {}
    },
  }
}

export function installBrowser() {
  resetLayout()
  if (globalThis.__reactFlags) {
    globalThis.__reactFlags.freeze = 0
    globalThis.__reactFlags.doubleEffect = false
    globalThis.__reactFlags.skipEffect = false
  }
  const restores = []

  function patch(obj, key, value) {
    const previous = Object.getOwnPropertyDescriptor(obj, key)
    Object.defineProperty(obj, key, { configurable: true, writable: true, value })
    restores.push(() => {
      if (previous) Object.defineProperty(obj, key, previous)
      else delete obj[key]
    })
  }

  if (!/^https?:/.test(window.location.protocol)) window.location.href = "http://localhost/"
  const assign = vi.spyOn(window.location, "assign").mockImplementation(() => {})
  const reload = vi.spyOn(window.location, "reload").mockImplementation(() => {})
  const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {})
  restores.push(() => {
    assign.mockRestore()
    reload.mockRestore()
    replace.mockRestore()
  })

  const origRect = Element.prototype.getBoundingClientRect
  Element.prototype.getBoundingClientRect = function getBoundingClientRect() {
    if (this.tagName === "TABLE") return rect(layout.tableWidth, 220)
    if (this.tagName === "TH" || this.tagName === "TD") {
      const width = layout.thWidths ? layout.thWidths[this.cellIndex] ?? layout.thWidth : layout.thWidth
      return rect(width, 32)
    }
    if (
      this.classList?.contains("col-head-word") ||
      this.classList?.contains("date-sort") ||
      this.classList?.contains("member-sort-label")
    ) {
      const text = this.textContent || ""
      const width = layout.wordWidthFor ? layout.wordWidthFor(text, this) : layout.wordWidth
      return rect(width, 16)
    }
    if (this.tagName === "BUTTON") return rect(layout.buttonWidth, 32)
    return rect(80, 20)
  }
  restores.push(() => {
    Element.prototype.getBoundingClientRect = origRect
  })

  const clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth")
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get() {
      return layout.clientWidth
    },
  })
  restores.push(() => {
    if (clientWidth) Object.defineProperty(HTMLElement.prototype, "clientWidth", clientWidth)
  })

  const origStyle = window.getComputedStyle.bind(window)
  window.getComputedStyle = (element) => {
    const style = origStyle(element)
    return new Proxy(style, {
      get(target, prop) {
        if (prop === "paddingLeft" || prop === "paddingRight" || prop === "borderLeftWidth" || prop === "borderRightWidth") {
          return "0px"
        }
        const value = target[prop]
        return typeof value === "function" ? value.bind(target) : value
      },
    })
  }
  restores.push(() => {
    window.getComputedStyle = origStyle
  })

  const origQSA = Element.prototype.querySelectorAll
  Element.prototype.querySelectorAll = function querySelectorAll(sel) {
    if (hooks.querySelectorAll) {
      const custom = hooks.querySelectorAll(this, sel, origQSA)
      if (custom !== undefined) return custom
    }
    return origQSA.call(this, sel)
  }
  restores.push(() => {
    Element.prototype.querySelectorAll = origQSA
  })

  const origQS = Element.prototype.querySelector
  Element.prototype.querySelector = function querySelector(sel) {
    if (hooks.querySelector) {
      const custom = hooks.querySelector(this, sel, origQS)
      if (custom !== undefined) return custom
    }
    return origQS.call(this, sel)
  }
  restores.push(() => {
    Element.prototype.querySelector = origQS
  })

  const origClosest = Element.prototype.closest
  Element.prototype.closest = function closest(sel) {
    if (hooks.closest) {
      const custom = hooks.closest(this, sel, origClosest)
      if (custom !== undefined) return custom
    }
    return origClosest.call(this, sel)
  }
  restores.push(() => {
    Element.prototype.closest = origClosest
  })

  const origCapture = HTMLElement.prototype.setPointerCapture
  HTMLElement.prototype.setPointerCapture = function setPointerCapture(id) {
    if (layout.captureThrows) throw new Error("capture")
    return origCapture.call(this, id)
  }
  restores.push(() => {
    HTMLElement.prototype.setPointerCapture = origCapture
  })

  const OrigRO = globalThis.ResizeObserver
  globalThis.ResizeObserver = class ResizeObserver {
    constructor(callback) {
      this.callback = callback
      resizeObservers.push(this)
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  restores.push(() => {
    globalThis.ResizeObserver = OrigRO
  })

  const origMatch = window.matchMedia
  window.matchMedia = (query) => ({
    matches: layout.mediaMatches,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return false
    },
  })
  restores.push(() => {
    window.matchMedia = origMatch
  })

  document.execCommand = (command) => {
    layout.execCommandCalls = (layout.execCommandCalls || 0) + (command === "copy" ? 1 : 0)
    return layout.execCommandResult
  }
  restores.push(() => {
    delete document.execCommand
  })

  const writeText = vi.fn(async (value) => {
    if (layout.writeText) return layout.writeText(value)
  })
  const clipboard = Object.getOwnPropertyDescriptor(Navigator.prototype, "clipboard")
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  })
  restores.push(() => {
    if (clipboard) Object.defineProperty(Navigator.prototype, "clipboard", clipboard)
    else delete navigator.clipboard
  })

  Object.defineProperty(window, "devicePixelRatio", {
    configurable: true,
    get() {
      return layout.devicePixelRatio
    },
  })
  restores.push(() => {
    delete window.devicePixelRatio
  })

  localStorage.clear()
  sessionStorage.clear()

  return function restoreBrowser() {
    for (const restore of restores.reverse()) restore()
    resetLayout()
  }
}

export function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

export async function submitForm(form) {
  form.noValidate = true
  const button = [...form.querySelectorAll("button")].find((item) => item.type === "submit")
  if (!button) throw new Error("submit button missing")
  button.disabled = false
  await act(async () => {
    form.requestSubmit(button)
  })
}

export async function freezeNullRefs(count) {
  globalThis.__reactFlags.freeze = count
  return () => {
    globalThis.__reactFlags.freeze = 0
  }
}

export function application(overrides = {}) {
  return {
    id: 1,
    application_date: "2024-06-01",
    applicant: "Ada Lovelace",
    purpose: "Buecher fuer die Bibliothek",
    amount_cents: 12500,
    voting_closed: false,
    sealed: false,
    approved: false,
    votes: {},
    voters: [{ id: 7, name: "Max Mustermann", role_label: "Beisitzer" }],
    files: [],
    hasVotes: false,
    proofOk: true,
    sealedAt: null,
    sealedByName: "",
    legacyExternal: false,
    ...overrides,
  }
}

export function boardUser(overrides = {}) {
  return { id: 7, name: "Max Mustermann", can_write: true, is_treasurer: true, ...overrides }
}
