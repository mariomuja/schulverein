// @vitest-environment happy-dom
import { createElement as h, useRef } from "react"
import { cleanup, fireEvent, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import Dialog, { restoreDialogFocus, trapDialogTab } from "../components/Dialog.js"

afterEach(() => {
  cleanup()
  document.body.className = ""
})

function Panel({ onClose, closeOnEscape = true, dismissable = true, named = "", described = false, focus = false }) {
  const focusRef = useRef(null)
  return h(
    "div",
    null,
    focus ? h("button", { type: "button", ref: focusRef }, "ziel") : null,
    h(
      Dialog,
      {
        onClose,
        titleId: described ? "" : "titel",
        describedBy: described ? "hinweis" : undefined,
        role: described ? "alertdialog" : "dialog",
        className: "modal-dialog",
        modalClassName: named,
        backdropClassName: named ? `${named}-backdrop` : "",
        closeOnEscape,
        dismissable,
        focusRef: focus ? focusRef : undefined,
        dir: described ? "rtl" : undefined,
        lang: described ? "ar" : undefined,
      },
      h("button", { type: "button" }, "eins"),
      h("button", { type: "button" }, "zwei"),
      h("button", { type: "button" }, "drei"),
    ),
  )
}

describe("dialog", () => {
  it("keeps tab inside the panel and restores a real element", () => {
    const root = document.createElement("div")
    root.tabIndex = -1
    const first = document.createElement("button")
    const middle = document.createElement("button")
    const last = document.createElement("button")
    const outside = document.createElement("button")
    root.append(first, middle, last)
    document.body.append(root, outside)
    first.focus()
    const backward = { shiftKey: true, preventDefault() { this.prevented = true } }
    trapDialogTab(backward, root)
    expect(backward.prevented).toBe(true)
    expect(document.activeElement).toBe(last)
    middle.focus()
    const stay = { shiftKey: true, preventDefault() { this.prevented = true } }
    trapDialogTab(stay, root)
    expect(stay.prevented).toBeUndefined()
    outside.focus()
    const fromOutside = { shiftKey: true, preventDefault() { this.prevented = true } }
    trapDialogTab(fromOutside, root)
    expect(document.activeElement).toBe(last)
    last.focus()
    const wrap = { preventDefault() { this.prevented = true } }
    trapDialogTab(wrap, root)
    expect(document.activeElement).toBe(first)
    middle.focus()
    const forward = { preventDefault() { this.prevented = true } }
    trapDialogTab(forward, root)
    expect(forward.prevented).toBeUndefined()
    outside.focus()
    const enter = { preventDefault() { this.prevented = true } }
    trapDialogTab(enter, root)
    expect(document.activeElement).toBe(first)
    const empty = document.createElement("div")
    empty.tabIndex = -1
    document.body.append(empty)
    const bare = { preventDefault() { this.prevented = true } }
    trapDialogTab(bare, empty)
    expect(bare.prevented).toBe(true)
    expect(document.activeElement).toBe(empty)
    const detached = document.createElement("button")
    restoreDialogFocus(detached)
    restoreDialogFocus("text")
    outside.focus()
    restoreDialogFocus(outside)
    expect(document.activeElement).toBe(outside)
    root.remove()
    outside.remove()
    empty.remove()
  })

  it("closes only the top dialog and returns focus to the opener", () => {
    const opener = document.createElement("button")
    document.body.append(opener)
    opener.focus()
    const onClose = vi.fn()
    const onNested = vi.fn()
    const view = render(
      h(
        "div",
        null,
        h(Panel, { onClose, named: "aussen" }),
        h(Dialog, { onClose: onNested, titleId: "innen", className: "modal-dialog" }, h("button", { type: "button" }, "oben")),
      ),
    )
    expect(document.querySelector(".aussen")).toBeTruthy()
    expect(document.querySelector(".aussen-backdrop")).toBeTruthy()
    expect(document.body.classList.contains("modal-open")).toBe(true)
    fireEvent.keyDown(document, { key: "Enter" })
    fireEvent.keyDown(document, { key: "Escape" })
    expect(onNested).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(view.getAllByRole("dialog")[0])
    expect(onClose).not.toHaveBeenCalled()
    view.unmount()
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })

  it("can keep a dialog open and focus a chosen control", () => {
    const onClose = vi.fn()
    const view = render(h(Panel, { onClose, closeOnEscape: false, dismissable: false, focus: true, described: true }))
    expect(document.activeElement.textContent).toBe("ziel")
    expect(view.getByRole("alertdialog").getAttribute("lang")).toBe("ar")
    const buttons = view.getByRole("alertdialog").querySelectorAll("button")
    buttons[buttons.length - 1].focus()
    fireEvent.keyDown(document, { key: "Tab" })
    expect(document.activeElement).toBe(buttons[0])
    fireEvent.keyDown(document, { key: "Escape" })
    fireEvent.click(document.querySelector(".modal-backdrop"))
    expect(onClose).not.toHaveBeenCalled()
    view.unmount()
    expect(document.body.classList.contains("modal-open")).toBe(false)
  })
})
