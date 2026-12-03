// @vitest-environment happy-dom
import { createElement as h } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("react", async () => {
  const actual = await vi.importActual("react")
  const { applyReactFlags } = await import("./components-react-flags.js")
  return applyReactFlags(actual)
})
import { useTestState } from "./helpers.js"
import { act, AT_IBAN, CH_IBAN, DE_IBAN, deferred, freezeNullRefs, GB_IBAN, installBrowser } from "./components-support.js"
import JoinFeedback from "../components/JoinFeedback.js"
import JoinForm from "../components/JoinForm.js"
import JoinImpressum from "../components/JoinImpressum.js"
import JoinLanguage from "../components/JoinLanguage.js"
import JoinScope from "../components/JoinScope.js"
import TurnstileCheck from "../components/TurnstileCheck.js"

const actions = vi.hoisted(() => ({
  lookupBank: vi.fn(),
  submitJoin: vi.fn(),
  submitJoinFeedback: vi.fn(),
  lockJoinSession: vi.fn(),
}))

vi.mock("../app/actions", () => actions)

useTestState()

const copy = {
  angaben: "angaben",
  nameform: "nameform",
  emailInvalid: "email-invalid",
  ibanInvalid: "iban-invalid",
  bankMissing: "bank-missing",
  bicInvalid: "bic-invalid",
  mailFail: "mail-fail",
  rate: "rate",
  disposable: "disposable",
  minimum: "minimum",
  human: "human",
  rejected: "rejected",
  checking: "checking",
  sent: "sent-ok",
  javascript: "javascript",
  accountHolder: "Kontoinhaber",
  accountHolderHint: "hint-name",
  email: "E-Mail",
  emailHint: "hint-email",
  contribution: "Beitrag",
  otherAmount: "Anderer Betrag",
  amountLabel: "Betrag",
  ibanHelpLabel: "Hilfe IBAN",
  ibanHelp: "iban-hilfe",
  ibanHint: "iban-hint",
  bankLooking: "bank-looking",
  bank: "Bank",
  bicLabel: "BIC",
  bicHint: "bic-hint",
  submit: "Senden",
  submitting: "Sendet",
  feedbackEmpty: "leer-text",
  feedbackLong: "lang-text",
  feedbackRate: "rate-text",
  feedbackMail: "mail-text",
  feedbackTitle: "Rueckmeldung",
  feedbackLabel: "Nachricht",
  feedbackSending: "Sendet Feedback",
  feedbackSend: "Feedback senden",
  feedbackThanks: "Danke",
  dir: "ltr",
  impressum: "Impressum",
  privacy: "Datenschutz",
  impressumClose: "Hinweis schliessen",
  impressumLaw: "Gesetz",
  impressumName: "Verein",
  impressumStreet: "Strasse",
  impressumCity: "Stadt",
  impressumEmailLabel: "E-Mail",
  impressumEmail: "verein@example.com",
  impressumRegister: "Register",
  impressumRepresentative: "Vorstand",
  impressumResponsible: "Verantwortlich",
  privacy1: "P1",
  privacy2: "P2",
  privacy3: "P3",
  privacy4: "P4",
}

const languages = [
  { id: "de", label: "Deutsch" },
  { id: "en", label: "English" },
  { id: "fr", label: "Francais" },
]

let restoreBrowser = () => {}
const formGet = FormData.prototype.get

beforeEach(() => {
  restoreBrowser = installBrowser()
  for (const fn of Object.values(actions)) fn.mockReset()
  actions.lookupBank.mockResolvedValue({ name: "VR Bank" })
  actions.submitJoin.mockResolvedValue({ ok: true })
  actions.submitJoinFeedback.mockResolvedValue({ ok: true })
  actions.lockJoinSession.mockResolvedValue({ moved: false })
  globalThis.__next.pathname = "/beitritt"
  globalThis.__next.searchParams = new URLSearchParams()
  delete window.turnstile
  document.querySelectorAll("script[data-turnstile]").forEach((node) => node.remove())
})

afterEach(() => {
  cleanup()
  FormData.prototype.get = formGet
  restoreBrowser()
})

function renderForm(props = {}) {
  return render(
    h(JoinForm, {
      ticket: { issued: "1", nonce: "n", seal: "s" },
      copy,
      lang: "de",
      siteKey: "",
      ...props,
    }),
  )
}

function setField(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

async function submitJoinForm() {
  const form = document.querySelector("form")
  form.noValidate = true
  const button = [...form.querySelectorAll("button")].find((item) => item.type === "submit")
  button.disabled = false
  await act(async () => {
    form.requestSubmit(button)
  })
}

async function fillBase({ iban = DE_IBAN, email = "ada@example.com", name = "Ada Lovelace", amount = null } = {}) {
  setField(copy.accountHolder, name)
  setField(copy.email, email)
  fireEvent.blur(screen.getByLabelText(copy.email))
  if (amount != null) {
    fireEvent.click(screen.getByLabelText(copy.otherAmount))
    setField(copy.amountLabel, amount)
  }
  setField("IBAN", iban)
  fireEvent.blur(screen.getByLabelText("IBAN"))
  await act(async () => {
    await Promise.resolve()
  })
}

describe("JoinScope", () => {
  it("reloads when the session moves and ignores a second run", async () => {
    globalThis.__reactFlags.doubleEffect = true
    actions.lockJoinSession.mockResolvedValueOnce({ moved: true })
    render(h(JoinScope))
    await act(async () => {
      await Promise.resolve()
    })
    expect(window.location.reload).toHaveBeenCalled()
    expect(actions.lockJoinSession).toHaveBeenCalledTimes(1)
    globalThis.__reactFlags.doubleEffect = false
  })

  it("stays quiet when nothing moves or the call fails", async () => {
    actions.lockJoinSession.mockResolvedValueOnce({ moved: false })
    const view = render(h(JoinScope))
    await act(async () => {
      await Promise.resolve()
    })
    expect(window.location.reload).not.toHaveBeenCalled()
    view.unmount()
    actions.lockJoinSession.mockResolvedValueOnce(undefined)
    const empty = render(h(JoinScope))
    await act(async () => {
      await Promise.resolve()
    })
    expect(window.location.reload).not.toHaveBeenCalled()
    empty.unmount()
    actions.lockJoinSession.mockResolvedValueOnce(null)
    const nil = render(h(JoinScope))
    await act(async () => {
      await Promise.resolve()
    })
    expect(window.location.reload).not.toHaveBeenCalled()
    nil.unmount()
    actions.lockJoinSession.mockRejectedValueOnce(new Error("x"))
    render(h(JoinScope))
    await act(async () => {
      await Promise.resolve()
    })
    expect(window.location.reload).not.toHaveBeenCalled()
  })
})

describe("JoinLanguage", () => {
  it("chooses a language from the pointer and the keyboard", () => {
    globalThis.__next.searchParams = new URLSearchParams("foo=1&sprache=en")
    const view = render(h(JoinLanguage, { label: "Sprache", languages }))
    const button = screen.getByRole("button", { name: "Sprache: English" })
    fireEvent.keyDown(button, { key: "a" })
    fireEvent.keyDown(button, { key: "ArrowDown" })
    const list = screen.getByRole("listbox", { name: "Sprache" })
    fireEvent.keyDown(list, { key: "ArrowDown" })
    fireEvent.keyDown(list, { key: "ArrowUp" })
    fireEvent.keyDown(list, { key: "Home" })
    fireEvent.keyDown(list, { key: "End" })
    fireEvent.keyDown(list, { key: "a" })
    fireEvent.keyDown(list, { key: "Enter" })
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith("/beitritt?foo=1&sprache=fr")
    fireEvent.click(button)
    fireEvent.click(button)
    expect(screen.queryByRole("listbox")).toBeNull()
    fireEvent.click(button)
    fireEvent.click(screen.getByRole("option", { name: "Deutsch" }))
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith("/beitritt?foo=1")
    fireEvent.click(button)
    fireEvent.mouseDown(button)
    expect(screen.getByRole("listbox")).toBeTruthy()
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole("listbox")).toBeNull()
    fireEvent.keyDown(button, { key: "Enter" })
    fireEvent.keyDown(screen.getByRole("listbox"), { key: " " })
    fireEvent.keyDown(button, { key: " " })
    fireEvent.mouseEnter(screen.getByRole("option", { name: "English" }))
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" })
    expect(screen.queryByRole("listbox")).toBeNull()
    fireEvent.keyDown(button, { key: "ArrowUp" })
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Tab" })
    expect(screen.queryByRole("listbox")).toBeNull()
    view.rerender(h(JoinLanguage, { label: "Sprache", languages: [{ id: "en", label: "English" }] }))
    globalThis.__next.searchParams = new URLSearchParams("sprache=xx")
    view.rerender(h(JoinLanguage, { label: "Sprache", languages: [{ id: "en", label: "English" }] }))
    expect(screen.getByRole("button", { name: "Sprache: English" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Sprache: English" }))
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "ArrowUp" })
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "ArrowDown" })
  })

  it("drops the query when German is the only change", () => {
    globalThis.__next.pathname = "/beitritt"
    render(h(JoinLanguage, { label: "Sprache", languages }))
    fireEvent.click(screen.getByRole("button", { name: "Sprache: Deutsch" }))
    fireEvent.click(screen.getByRole("option", { name: "Deutsch" }))
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith("/beitritt")
  })

  it("moves from a language that disappeared", () => {
    const view = render(h(JoinLanguage, { label: "Sprache", languages }))
    fireEvent.click(screen.getByRole("button"))
    fireEvent.mouseEnter(screen.getByRole("option", { name: "English" }))
    view.rerender(h(JoinLanguage, { label: "Sprache", languages: [{ id: "de", label: "Deutsch" }] }))
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "ArrowDown" })
    expect(screen.getByRole("option", { name: "Deutsch" }).className).toContain("is-active")
  })
})

describe("JoinFeedback", () => {
  it("shows every result and the pending label", async () => {
    const gate = deferred()
    actions.submitJoinFeedback.mockReturnValueOnce(gate.promise)
    render(h(JoinFeedback, { copy }, h("p", null, "Kind")))
    expect(screen.getByText("Kind")).toBeTruthy()
    fireEvent.change(screen.getByLabelText("Nachricht"), { target: { value: "Hallo" } })
    const form = document.querySelector("form")
    form.noValidate = true
    const button = () => [...form.querySelectorAll("button")].find((item) => item.type === "submit")
    await act(async () => {
      form.requestSubmit(button())
    })
    expect(screen.getByRole("button", { name: "Sendet Feedback" }).disabled).toBe(true)
    await act(async () => {
      gate.resolve({ ok: true })
      await gate.promise
    })
    expect(screen.getByText("Danke")).toBeTruthy()

    for (const error of ["leer", "lang", "rate", "mail", "recht", "sonst", undefined]) {
      actions.submitJoinFeedback.mockResolvedValueOnce(error ? { error } : undefined)
      button().disabled = false
      await act(async () => {
        form.requestSubmit(button())
      })
    }
    expect(screen.getByRole("alert")).toBeTruthy()
  })
})

describe("JoinImpressum", () => {
  it("opens both notices and returns focus", () => {
    render(h(JoinImpressum, { copy, lang: "de" }))
    const impressum = screen.getByRole("button", { name: "Impressum" })
    const privacy = screen.getByRole("button", { name: "Datenschutz" })
    fireEvent.click(impressum)
    expect(screen.getByRole("dialog").textContent).toContain("Gesetz")
    expect(screen.getByRole("link", { name: "verein@example.com" }).getAttribute("href")).toBe("mailto:verein@example.com")
    fireEvent.click(screen.getByRole("dialog"))
    fireEvent.keyDown(document, { key: "Enter" })
    fireEvent.keyDown(document, { key: "Escape" })
    expect(screen.queryByRole("dialog")).toBeNull()
    fireEvent.click(privacy)
    expect(screen.getByText("P1")).toBeTruthy()
    fireEvent.click(document.querySelector(".join-impressum-backdrop"))
    expect(screen.queryByRole("dialog")).toBeNull()
    fireEvent.click(impressum)
    fireEvent.click(screen.getByRole("button", { name: "Hinweis schliessen" }))
    expect(document.body.classList.contains("modal-open")).toBe(false)
    fireEvent.click(privacy)
    fireEvent.click(document.querySelector(".join-impressum-modal"))
    expect(screen.queryByRole("dialog")).toBeNull()
    const withDispute = render(h(JoinImpressum, { copy: { ...copy, impressumDispute: "Keine Schlichtung" }, lang: "de" }))
    fireEvent.click(screen.getAllByRole("button", { name: "Impressum" }).at(-1))
    expect(screen.getByText("Keine Schlichtung")).toBeTruthy()
    withDispute.unmount()
  })
})

describe("TurnstileCheck", () => {
  function api() {
    const turnstile = {
      opts: null,
      render: vi.fn((node, opts) => {
        turnstile.opts = opts
        return 4
      }),
      remove: vi.fn(),
    }
    window.turnstile = turnstile
    return turnstile
  }

  it("renders nothing without a site key", () => {
    const view = render(h(TurnstileCheck, { siteKey: "", resetKey: 0, onToken: vi.fn() }))
    expect(view.container.textContent).toBe("")
  })

  it("reports tokens, expiry, errors, and removal", () => {
    const onToken = vi.fn()
    const turnstile = api()
    const view = render(h(TurnstileCheck, { siteKey: "site", resetKey: 0, onToken }))
    expect(turnstile.render).toHaveBeenCalled()
    const opts = turnstile.opts
    act(() => opts.callback(""))
    act(() => opts.callback("tok"))
    expect(onToken).toHaveBeenCalledWith("tok")
    act(() => opts["error-callback"]())
    expect(screen.queryByRole("alert")).toBeNull()
    act(() => opts["expired-callback"]())
    expect(onToken).toHaveBeenCalledWith("")
    act(() => opts["error-callback"]())
    expect(screen.getByRole("alert").textContent).toContain("neu")
    const next = vi.fn()
    view.rerender(h(TurnstileCheck, { siteKey: "site", resetKey: 0, onToken: next }))
    act(() => opts.callback("neu"))
    expect(next).toHaveBeenCalledWith("neu")
    view.rerender(h(TurnstileCheck, { siteKey: "site", resetKey: 1, onToken: next }))
    expect(turnstile.remove).toHaveBeenCalled()
    delete window.turnstile
    view.unmount()
  })

  it("loads the script, ignores a cancelled widget, and skips a disconnected node", () => {
    delete window.turnstile
    const view = render(h(TurnstileCheck, { siteKey: "site", resetKey: 0, onToken: vi.fn() }))
    const script = document.querySelector("script[data-turnstile]")
    expect(script).toBeTruthy()
    script.dispatchEvent(new Event("load"))
    const turnstile = api()
    script.dispatchEvent(new Event("load"))
    script.dispatchEvent(new Event("load"))
    const opts = turnstile.opts
    view.unmount()
    act(() => opts.callback("x"))
    act(() => opts.callback(""))
    act(() => opts["expired-callback"]())
    act(() => opts["error-callback"]())

    document.querySelectorAll("script[data-turnstile]").forEach((node) => node.remove())
    const existing = document.createElement("script")
    existing.dataset.turnstile = "1"
    document.head.appendChild(existing)
    delete window.turnstile
    const again = render(h(TurnstileCheck, { siteKey: "site", resetKey: 2, onToken: vi.fn() }))
    expect(document.querySelectorAll("script[data-turnstile]").length).toBe(1)
    again.unmount()

    const connected = Object.getOwnPropertyDescriptor(Node.prototype, "isConnected")
    Object.defineProperty(Node.prototype, "isConnected", { configurable: true, get: () => false })
    api()
    const hidden = render(h(TurnstileCheck, { siteKey: "site", resetKey: 3, onToken: vi.fn() }))
    hidden.unmount()
    if (connected) Object.defineProperty(Node.prototype, "isConnected", connected)
  })

  it("renders when turnstile appears between the checks", () => {
    let reads = 0
    const turnstile = {
      render: vi.fn(() => 9),
      remove: vi.fn(),
    }
    Object.defineProperty(window, "turnstile", {
      configurable: true,
      get() {
        reads += 1
        return reads === 1 ? undefined : turnstile
      },
    })
    const view = render(h(TurnstileCheck, { siteKey: "site", resetKey: 4, onToken: vi.fn() }))
    expect(turnstile.render).toHaveBeenCalled()
    view.unmount()
    delete window.turnstile
  })

  it("returns before rendering when the holder is missing", async () => {
    const release = await freezeNullRefs(1)
    api()
    const view = render(h(TurnstileCheck, { siteKey: "site", resetKey: 5, onToken: vi.fn() }))
    expect(screen.queryByRole("alert")).toBeNull()
    view.unmount()
    release()
  })
})

describe("JoinForm", () => {
  it("sends a valid German contribution and updates the seal", async () => {
    const view = renderForm()
    expect(document.querySelector("input[name=client]")).toBeTruthy()
    expect(document.querySelector("noscript")).toBeTruthy()
    await fillBase()
    expect(screen.getByText("VR Bank")).toBeTruthy()
    view.rerender(h(JoinForm, { ticket: { issued: "2", nonce: "m", seal: "t" }, copy, lang: "de", siteKey: "" }))
    expect(document.querySelector("input[name=issued]").value).toBe("2")
    await submitJoinForm()
    expect(actions.submitJoin).toHaveBeenCalled()
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith("/beitritt?hinweis=gesendet")
    expect(screen.getByRole("status").textContent).toBe("sent-ok")
  })

  it("keeps another language in the address", async () => {
    actions.submitJoin.mockResolvedValueOnce({ ok: true })
    renderForm({ lang: "en" })
    await fillBase({ iban: AT_IBAN })
    await submitJoinForm()
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith("/beitritt?hinweis=gesendet&sprache=en")
  })

  it("shows the bank lookup, a missing bank, and a stale response", async () => {
    const first = deferred()
    const second = deferred()
    actions.lookupBank.mockImplementationOnce(() => first.promise)
    renderForm()
    setField("IBAN", DE_IBAN)
    expect(screen.getByText("bank-looking")).toBeTruthy()
    actions.lookupBank.mockImplementationOnce(() => second.promise)
    setField("IBAN", `${DE_IBAN} `)
    await act(async () => {
      second.resolve(null)
      await second.promise
    })
    expect(screen.getByText("bank-missing")).toBeTruthy()
    await act(async () => {
      first.resolve({ name: "Alt" })
      await first.promise
    })
    expect(screen.queryByText("Alt")).toBeNull()

    const failed = deferred()
    const later = deferred()
    actions.lookupBank.mockImplementationOnce(() => failed.promise)
    setField("IBAN", DE_IBAN)
    actions.lookupBank.mockImplementationOnce(() => later.promise)
    setField("IBAN", "DE89370400440532013000")
    await act(async () => {
      later.resolve({ name: "Neu" })
      await later.promise
    })
    await act(async () => {
      failed.reject(new Error("alt"))
      await failed.promise.catch(() => {})
    })
    expect(screen.getByText("Neu")).toBeTruthy()

    actions.lookupBank.mockRejectedValueOnce(new Error("weg"))
    setField("IBAN", DE_IBAN)
    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.getByText("bank-missing")).toBeTruthy()
  })

  it("checks the amount, the name, the mail, and the IBAN field", async () => {
    renderForm()
    fireEvent.click(screen.getByLabelText(copy.otherAmount))
    setField(copy.amountLabel, "")
    setField(copy.amountLabel, "10")
    expect(screen.getByRole("alert").textContent).toContain("minimum")
    setField(copy.amountLabel, "abc")
    setField(copy.amountLabel, "1000,01")
    setField(copy.amountLabel, "30")
    expect(screen.queryByText("minimum")).toBeNull()
    fireEvent.click(screen.getByLabelText("25 €"))
    expect(screen.queryByLabelText(copy.amountLabel)).toBeNull()

    const name = screen.getByLabelText(copy.accountHolder)
    name.removeAttribute("maxLength")
    fireEvent.change(name, { target: { value: "A".repeat(171) } })
    expect(screen.getByText("nameform")).toBeTruthy()
    fireEvent.change(name, { target: { value: "Ada Lovelace" } })

    const email = screen.getByLabelText(copy.email)
    fireEvent.change(email, { target: { value: "ada@mailinator.com" } })
    expect(screen.getByText("disposable")).toBeTruthy()
    fireEvent.change(email, { target: { value: "ada@example.com" } })
    fireEvent.blur(email, { target: { value: "" } })
    fireEvent.blur(email, { target: { value: "ungueltig" } })
    expect(screen.getByText("email-invalid")).toBeTruthy()
    fireEvent.change(email, { target: { value: "ada@example.com" } })
    fireEvent.blur(email)

    setField("IBAN", "D")
    expect(screen.queryByText("iban-invalid")).toBeNull()
    fireEvent.blur(screen.getByLabelText("IBAN"))
    expect(screen.getByText("iban-invalid")).toBeTruthy()
    setField("IBAN", "12")
    expect(screen.getByText("iban-invalid")).toBeTruthy()
    setField("IBAN", DE_IBAN)
    await act(async () => {
      await Promise.resolve()
    })

    setField("IBAN", CH_IBAN)
    const bic = screen.getByLabelText(copy.bicLabel)
    fireEvent.change(bic, { target: { value: "NOPE" } })
    fireEvent.blur(bic)
    expect(screen.getAllByText("bic-invalid").length).toBeGreaterThan(0)
    fireEvent.change(bic, { target: { value: "DEUTDEFF" } })
    fireEvent.blur(bic, { target: { value: "" } })
    fireEvent.blur(bic)
  })

  it("blocks the submit for each guard and for a second click", async () => {
    const gate = deferred()
    actions.submitJoin.mockReturnValueOnce(gate.promise)
    renderForm()
    await fillBase()
    const form = document.querySelector("form")
    form.noValidate = true
    const button = form.querySelector('button[type="submit"]')
    await act(async () => {
      form.requestSubmit(button)
    })
    await act(async () => {
      form.requestSubmit(button)
    })
    expect(actions.submitJoin).toHaveBeenCalledTimes(1)
    await act(async () => {
      gate.resolve({ ok: false, error: "rate", reload: true })
      await gate.promise
    })
    expect(screen.getByText("rate")).toBeTruthy()
    expect(globalThis.__next.router.refresh).toHaveBeenCalled()
  })

  it("maps server errors and a thrown action", async () => {
    let deliverToken = null
    window.turnstile = {
      render: vi.fn((node, options) => {
        deliverToken = options.callback
        return 1
      }),
      remove: vi.fn(),
    }
    renderForm({ siteKey: "site" })
    await fillBase({ iban: GB_IBAN })
    setField(copy.bicLabel, "DEUTDEFF")
    await act(async () => {
      deliverToken("human")
    })

    for (const error of ["email", "iban", "bic", "bank", "mensch", "unbekannt"]) {
      actions.submitJoin.mockResolvedValueOnce(error === "unbekannt" ? {} : { error, reload: false })
      await submitJoinForm()
      if (error === "mensch") {
        await act(async () => {
          deliverToken("human")
        })
      }
    }
    expect(screen.getByRole("alert")).toBeTruthy()
    actions.submitJoin.mockRejectedValueOnce(new Error("kaputt"))
    await submitJoinForm()
    expect(screen.getByText("angaben")).toBeTruthy()
    actions.submitJoin.mockResolvedValueOnce(undefined)
    await submitJoinForm()
    expect(screen.getByText("angaben")).toBeTruthy()
  })

  it("reaches the action checks when the form data differs", async () => {
    let phase = "holder"
    let emailReads = 0
    FormData.prototype.get = function patched(key) {
      const value = formGet.call(this, key)
      if (phase === "holder" && key === "accountHolder") return ""
      if (phase === "disposable" && key === "email") {
        emailReads += 1
        if (emailReads > 1) return "ada@mailinator.com"
      }
      if (phase === "invalid" && key === "email") {
        emailReads += 1
        if (emailReads > 1) return "not-an-email"
      }
      if (phase === "token" && key === "turnstileToken") return "   "
      return value
    }
    let deliverToken = null
    window.turnstile = {
      render: vi.fn((node, options) => {
        deliverToken = options.callback
        return 2
      }),
      remove: vi.fn(),
    }
    renderForm({ siteKey: "site" })
    await fillBase()
    await act(async () => {
      deliverToken("human")
    })
    await submitJoinForm()
    expect(screen.getByText("nameform")).toBeTruthy()
    phase = "disposable"
    emailReads = 0
    await submitJoinForm()
    expect(screen.getAllByText("disposable").length).toBeGreaterThan(0)
    phase = "invalid"
    emailReads = 0
    await submitJoinForm()
    expect(screen.getAllByText("email-invalid").length).toBeGreaterThan(0)
    phase = "token"
    await submitJoinForm()
    expect(screen.getByText("human")).toBeTruthy()
  })

  it("shows the human check and an empty failure text", async () => {
    let deliverToken = null
    window.turnstile = {
      render: vi.fn((node, options) => {
        deliverToken = options.callback
        return 3
      }),
      remove: vi.fn(),
    }
    renderForm({ siteKey: "site", copy: { ...copy, nameform: "" } })
    await fillBase()
    await submitJoinForm()
    expect(screen.getByText("human")).toBeTruthy()
    await act(async () => {
      deliverToken("human")
    })
    FormData.prototype.get = function patched(key) {
      if (key === "accountHolder") return ""
      return formGet.call(this, key)
    }
    await submitJoinForm()
    expect(screen.queryByRole("alert")).toBeNull()
    FormData.prototype.get = formGet
    const name = screen.getByLabelText(copy.accountHolder)
    name.removeAttribute("maxLength")
    fireEvent.change(name, { target: { value: "A".repeat(171) } })
    await submitJoinForm()
    expect(screen.getByRole("alert").textContent).toBe("")
    fireEvent.change(screen.getByLabelText(copy.email), { target: { value: "ada@mailinator.com" } })
    fireEvent.change(name, { target: { value: "Ada Lovelace" } })
    await submitJoinForm()
    expect(screen.getAllByText("disposable").length).toBeGreaterThan(0)
    fireEvent.change(screen.getByLabelText(copy.email), { target: { value: "ada@example.com" } })
    setField("IBAN", AT_IBAN)
    actions.lookupBank.mockImplementationOnce(() => new Promise(() => {}))
    setField("IBAN", DE_IBAN)
    await submitJoinForm()
    expect(screen.getAllByText("checking").length).toBeGreaterThan(0)
  })

  it("reports a missing BIC and a missing German bank from the form", async () => {
    renderForm()
    await fillBase({ iban: CH_IBAN })
    await submitJoinForm()
    expect(screen.getAllByText("bic-invalid").length).toBeGreaterThan(0)
    actions.lookupBank.mockResolvedValueOnce(null)
    await fillBase({ iban: DE_IBAN })
    await submitJoinForm()
    expect(screen.getAllByText("bank-missing").length).toBeGreaterThan(0)
    setField(copy.email, "nein")
    await submitJoinForm()
    expect(screen.getAllByText("email-invalid").length).toBeGreaterThan(0)
    setField(copy.email, "ada@example.com")
    setField("IBAN", "keine-iban")
    await submitJoinForm()
    expect(screen.getAllByText("iban-invalid").length).toBeGreaterThan(0)
  })

  it("reads missing form values as empty text", async () => {
    let emailReads = 0
    FormData.prototype.get = function patched(key) {
      const value = formGet.call(this, key)
      if (key === "accountHolder") return undefined
      if (key === "email") {
        emailReads += 1
        if (emailReads > 1) return null
      }
      if (key === "turnstileToken") return undefined
      return value
    }
    let deliverToken = null
    window.turnstile = {
      render: vi.fn((node, options) => {
        deliverToken = options.callback
        return 4
      }),
      remove: vi.fn(),
    }
    renderForm({ siteKey: "site" })
    await fillBase()
    await act(async () => {
      deliverToken("human")
    })
    await submitJoinForm()
    expect(screen.getByText("nameform")).toBeTruthy()
    let laterEmailReads = 0
    FormData.prototype.get = function patched(key) {
      const value = formGet.call(this, key)
      if (key === "email") {
        laterEmailReads += 1
        if (laterEmailReads > 1) return null
      }
      if (key === "turnstileToken") return undefined
      return value
    }
    await submitJoinForm()
    expect(screen.getByText("human")).toBeTruthy()
  })
})
