// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { cloneElement, createElement, isValidElement, useContext } from "react"
import { redirected, useTestState } from "./helpers.js"
import { encryptMember, encryptSecretBytes } from "../lib/member-secret.js"
import { canEditMembers, canReadMembers } from "../lib/access.js"
import { listMembers } from "../lib/members.js"
import { issueJoinForm } from "../lib/join.js"
import { listMailTemplates } from "../lib/outgoing-mail.js"
import { redirect } from "next/navigation"
import { currentYear } from "../lib/membership-stats.js"
import RootLayout from "../app/layout.js"
import Page, { HomeScreen } from "../app/(board)/page.js"
import JoinPage, { JoinScreen } from "../app/beitritt/page.js"
import TokenPage, { generateMetadata } from "../app/(board)/[token]/page.js"
import ConfirmJoinPage from "../app/beitritt/bestaetigen/[token]/page.js"
import JoinDonePage from "../app/beitritt/bestaetigt/page.js"
import MembersPage from "../app/(board)/mitglieder/page.js"
import StatisticsPage from "../app/(board)/statistik/page.js"
import ChangesPage from "../app/(board)/aenderungen/page.js"
import MailTemplatesPage from "../app/(board)/vorlagen/page.js"
import SentMailsPage from "../app/(board)/emails/page.js"
import { deleteMailboxMail, loadMailbox } from "../app/(board)/emails/load.js"
import MailboxLists from "../components/MailboxLists.js"
import MailboxProvider, { MailboxContext } from "../components/MailboxProvider.js"
import { clearStoredMailbox } from "../lib/mailbox-store.js"
import { resetMailboxTask } from "../lib/mailbox-task.js"
import { inboxLimit, readInbox } from "../lib/inbox.mjs"
import { deleteImapMessage, listSentMails, readSentMailbox, sentMailLimit, syncSentMailbox } from "../lib/sent-mail.mjs"
import { GET as posterGet } from "../app/beitritt/plakat/route.js"
import { GET as flyerGet } from "../app/beitritt/flyer/route.js"
import { GET as loginGet } from "../app/anmelden/[token]/route.js"
import { GET as receiptGet } from "../app/beleg/[id]/route.js"
import { GET as protocolGet } from "../app/protokoll/[id]/route.js"
import { GET as statementGet } from "../app/kontoauszug/[id]/route.js"
import { serveStoredFile } from "../lib/stored-file.js"
import { GET as sepaGet } from "../app/(board)/mitglieder/sepa/route.js"
import { GET as mandateGet } from "../app/(board)/mitglieder/mandat/[id]/route.js"
import { GET as mandatePhotoGet } from "../app/(board)/mitglieder/mandat/[id]/foto/route.js"
import { GET as applicationsGet } from "../app/api/antraege/route.js"
vi.mock("../components/SiteHeader.js", () => ({
  default: function SiteHeader() {
    return null
  },
}))

vi.mock("../components/SectionTabs.js", () => ({
  default: function SectionTabs() {
    return null
  },
}))

vi.mock("../lib/mail.mjs", () => ({
  sendPlainMail: vi.fn(async () => true),
  sendPlainMails: vi.fn(async (messages) => messages.map(() => true)),
}))

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url) => {
    const error = new Error("redirect")
    error.url = url
    error.digest = "NEXT_REDIRECT"
    throw error
  }),
  notFound: vi.fn(() => {
    const error = new Error("not found")
    error.digest = "NEXT_NOT_FOUND"
    throw error
  }),
  useRouter: () => globalThis.__next.router,
  usePathname: () => globalThis.__next.pathname,
  useSearchParams: () => globalThis.__next.searchParams,
}))

vi.mock("../lib/members.js", async (importOriginal) => {
  const actual = await importOriginal()
  globalThis.__membersActual = actual
  return {
    ...actual,
    listMembers: vi.fn((...args) => actual.listMembers(...args)),
  }
})

vi.mock("../lib/access.js", async (importOriginal) => {
  const actual = await importOriginal()
  globalThis.__accessActual = actual
  return {
    ...actual,
    canEditMembers: vi.fn((user) => actual.canEditMembers(user)),
    canReadMembers: vi.fn((user) => actual.canReadMembers(user)),
  }
})

vi.mock("../lib/join.js", async (importOriginal) => {
  const actual = await importOriginal()
  globalThis.__joinActual = actual
  return {
    ...actual,
    issueJoinForm: vi.fn((...args) => actual.issueJoinForm(...args)),
  }
})

vi.mock("../lib/sent-mail.mjs", async (importOriginal) => {
  const actual = await importOriginal()
  globalThis.__sentActual = actual
  return {
    ...actual,
    syncSentMailbox: vi.fn((...args) => actual.syncSentMailbox(...args)),
    listSentMails: vi.fn((...args) => actual.listSentMails(...args)),
    readSentMailbox: vi.fn((...args) => actual.readSentMailbox(...args)),
    deleteImapMessage: vi.fn((...args) => actual.deleteImapMessage(...args)),
  }
})

vi.mock("../lib/inbox.mjs", async (importOriginal) => {
  const actual = await importOriginal()
  globalThis.__inboxActual = actual
  return {
    ...actual,
    readInbox: vi.fn((...args) => actual.readInbox(...args)),
  }
})

vi.mock("../lib/outgoing-mail.js", async (importOriginal) => {
  const actual = await importOriginal()
  globalThis.__mailActual = actual
  return {
    ...actual,
    listMailTemplates: vi.fn((...args) => actual.listMailTemplates(...args)),
  }
})

useTestState()

const writer = {
  id: 7,
  name: "Ada Vorsitz",
  role_label: "Vorsitz",
  can_write: true,
  is_treasurer: true,
  members_access: "write",
  join_link: false,
}
const state = {}
const token = "d".repeat(24)

function ok(rows = [], rowCount = rows.length) {
  return { rows, rowCount }
}

function route(sql) {
  if (sql.includes("from sessions s")) return ok(state.user ? [state.user] : [])
  if (sql.includes("aenderungen_bestand")) return ok([{ ready: 1 }])
  if (sql.includes("aenderungsliste")) return ok(state.changes ?? [])
  if (sql.includes("select join_link from users where login_token")) return ok(state.loginLookup ? [state.loginLookup] : [])
  if (sql.includes("and login_token")) return ok(state.tokenMatch ? [{ id: state.user?.id ?? 1 }] : [])
  if (sql.includes("btrim(coalesce(purpose")) return ok(state.recent ?? [])
  if (sql.includes("rate-limit") && sql.includes("count")) return ok([{ cnt: 0 }])
  if (sql.includes("rate-limit")) return ok()
  if (sql.includes("join_nonces where ip_hash")) return ok([{ count: state.ownLoads ?? 0 }])
  if (sql.includes("from join_nonces")) return ok([{ count: state.allLoads ?? 0 }])
  if (sql.includes("insert into join_nonces") || sql.includes("delete from join_")) return ok()
  if (sql.includes("where id = $1") && sql.includes("from members")) return ok(state.member ? [state.member] : [])
  if (sql.includes("deleted_at is not null")) return ok(state.deleted ?? [])
  if (sql.includes("confirmed_at is not null") && sql.includes("deleted_at is null")) return ok(state.records ?? [])
  if (sql.includes("confirmed_at is not null")) return ok(state.events ?? [])
  if (sql.includes("deleted_at is null") && sql.includes("from members")) return ok(state.members ?? [])
  if (sql.includes("select id, payload from members")) return ok(state.numberRows ?? [])
  if (sql.includes("from member_mandate_files") && sql.includes("content")) {
    return ok(state.mandatePhoto ? [state.mandatePhoto] : [])
  }
  if (sql.includes("from member_mandate_files")) {
    if (!state.mandatePhoto) return ok()
    return ok([{ member_id: state.mandatePhoto.member_id ?? 4, file_name: state.mandatePhoto.file_name }])
  }
  if (sql.includes("file_name, content_type, content")) return ok(state.file ? [state.file] : [])
  if (sql.includes("select id from applications")) return ok(state.ids ?? [])
  if (sql.includes("from mail_templates")) return ok([])
  if (sql.includes("from sent_mails")) return ok(state.sentMails ?? [])
  if (sql.includes("join_duplicate_check")) {
    return ok(state.duplicateCheck === false ? [{ join_duplicate_check: false }] : [])
  }
  if (sql.includes("confirm_hash") && sql.includes("from members")) return ok(state.draft ? [state.draft] : [])
  if (sql.includes("from join_requests")) return ok(state.joinRequest ? [state.joinRequest] : [])
  if (sql.includes("from join_usage")) return ok(state.joinUsage ?? [])
  if (sql.includes("vorankuendigung")) return ok(state.debitNotice ? [{ id: 1 }] : [])
  if (sql.includes("count(*)")) return ok([{ count: 0 }])
  return null
}

beforeEach(() => {
  for (const key of Object.keys(state)) delete state[key]
  globalThis.__pg.query.mockImplementation(async (text) => {
    const sql = String(text).replace(/\s+/g, " ").toLowerCase()
    return route(sql) ?? ok()
  })
  listMembers.mockImplementation((...args) => globalThis.__membersActual.listMembers(...args))
  canEditMembers.mockImplementation((user) => globalThis.__accessActual.canEditMembers(user))
  canReadMembers.mockImplementation((user) => globalThis.__accessActual.canReadMembers(user))
  issueJoinForm.mockImplementation((...args) => globalThis.__joinActual.issueJoinForm(...args))
  listMailTemplates.mockImplementation((...args) => globalThis.__mailActual.listMailTemplates(...args))
  syncSentMailbox.mockReset()
  syncSentMailbox.mockImplementation((...args) => globalThis.__sentActual.syncSentMailbox(...args))
  listSentMails.mockReset()
  listSentMails.mockImplementation((...args) => globalThis.__sentActual.listSentMails(...args))
  readSentMailbox.mockReset()
  readSentMailbox.mockImplementation(async (limit) => {
    if (state.imapMails) {
      const size = sentMailLimit(limit)
      return { mails: state.imapMails.slice(0, size), more: state.imapMails.length > size, error: "" }
    }
    return globalThis.__sentActual.readSentMailbox(limit)
  })
  deleteImapMessage.mockReset()
  deleteImapMessage.mockImplementation((...args) => globalThis.__sentActual.deleteImapMessage(...args))
  readInbox.mockReset()
  readInbox.mockImplementation(async (limit) => {
    if (state.inboxMails) {
      const size = inboxLimit(limit)
      return { mails: state.inboxMails.slice(0, size), more: state.inboxMails.length > size, error: "" }
    }
    return globalThis.__inboxActual.readInbox(limit)
  })
  resetMailboxTask()
  clearStoredMailbox()
  redirect.mockImplementation((url) => {
    const error = new Error("redirect")
    error.url = url
    error.digest = "NEXT_REDIRECT"
    throw error
  })
  globalThis.__next.headers.set("host", "example.test")
  globalThis.__next.headers.set("x-forwarded-proto", "https")
  globalThis.__next.headers.set("x-vercel-ip-country", "DE")
})

afterEach(() => {
  cleanup()
})

function ForgetProbe() {
  const mailbox = useContext(MailboxContext)
  return createElement("button", { type: "button", onClick: () => mailbox.dismiss("sent", 1) }, "Vergessen")
}

function login(user = writer) {
  globalThis.__next.cookies.set("sv_session", "board-session")
  state.user = user
}

function params(value) {
  return Promise.resolve(value)
}

function isAsyncFunction(value) {
  return typeof value === "function" && value.constructor?.name === "AsyncFunction"
}

async function resolveServer(node) {
  if (!isValidElement(node)) return node
  if (isAsyncFunction(node.type)) return resolveServer(await node.type(node.props))
  const children = node.props?.children
  if (children == null) return node
  if (Array.isArray(children)) {
    const next = []
    for (const child of children) next.push(await resolveServer(child))
    return cloneElement(node, null, next)
  }
  return cloneElement(node, null, await resolveServer(children))
}

function stripLinks(node) {
  if (!isValidElement(node)) return node
  if (node.type === "link") return null
  const children = node.props?.children
  if (children == null) return node
  const next = Array.isArray(children) ? children.map(stripLinks) : stripLinks(children)
  return cloneElement(node, null, next)
}

async function draw(element) {
  cleanup()
  const resolved = stripLinks(await resolveServer(element))
  let view
  await act(async () => {
    view = render(resolved)
  })
  return view
}

async function show(element) {
  await draw(element)
}

function mailboxTableRows(index = 0) {
  const table = document.querySelectorAll("table")[index]
  return table ? [...table.querySelectorAll(".sent-mail-row")] : []
}

function storedMailbox() {
  return {
    sent: {
      mails: state.imapMails ?? [],
      more: Boolean(state.sentMore),
      error: Object.prototype.hasOwnProperty.call(state, "sentError")
        ? state.sentError
        : (state.imapMails ? "" : "konfiguration"),
    },
    inbox: {
      mails: state.inboxMails ?? [],
      more: Boolean(state.inboxMore),
      error: Object.prototype.hasOwnProperty.call(state, "inboxError")
        ? state.inboxError
        : (state.inboxMails ? "" : "konfiguration"),
    },
  }
}

async function showMails(search = {}) {
  await show(createElement(
    MailboxProvider,
    { initial: storedMailbox() },
    await SentMailsPage({ searchParams: params(search) }),
  ))
}

async function expectMissing(run) {
  try {
    await run()
    throw new Error("expected not found")
  } catch (error) {
    if (error?.digest !== "NEXT_NOT_FOUND") throw error
  }
}

function payload(overrides = {}) {
  return encryptMember({
    memberNumber: "12",
    familyName: "Adler",
    givenName: "Ada",
    email: "ada@example.com",
    contributionCents: 2500,
    joinedOn: "2020-01-02",
    bic: "COBADEFFXXX",
    bankName: "Commerzbank",
    iban: "DE89370400440532013000",
    accountHolder: "Ada Lovelace",
    ...overrides,
  })
}

function memberRow(overrides = {}, row = {}) {
  return {
    id: row.id ?? 4,
    payload: row.payload ?? payload(overrides),
    confirmed_at: Object.prototype.hasOwnProperty.call(row, "confirmed_at") ? row.confirmed_at : "2024-01-01T00:00:00.000Z",
    confirmation_note: row.confirmation_note ?? "",
  }
}

function requestFor(path, query = "") {
  return new Request(`https://example.test${path}${query}`, {
    headers: { "x-vercel-ip-country": "DE" },
  })
}

describe("layout and home", () => {
  it("renders the short footer on the join page and during a join session", async () => {
    globalThis.__next.headers.set("x-join-page", "1")
    globalThis.__next.cookies.set("sv_join", "join")
    const both = await RootLayout({ children: createElement("p", null, "Kind") })
    await show(both)
    expect(screen.getByText("Kind")).toBeTruthy()
    expect(screen.queryByText(/Fritz-Schumacher-Allee/)).toBeNull()

    globalThis.__next.headers.delete("x-join-page")
    const sessionOnly = await RootLayout({ children: createElement("p", null, "Kind") })
    await show(sessionOnly)
    expect(screen.queryByText(/Fritz-Schumacher-Allee/)).toBeNull()

    globalThis.__next.cookies.delete("sv_join")
    globalThis.__next.headers.set("x-join-page", "1")
    globalThis.__next.headers.set("x-join-form", "1")
    const pageOnly = await RootLayout({ children: createElement("span", null, "Nur Seite") })
    await show(pageOnly)
    expect(screen.getByText("Nur Seite")).toBeTruthy()
    expect(document.documentElement.getAttribute("translate")).toBe("no")
    expect(screen.queryByText(/Fritz-Schumacher-Allee/)).toBeNull()
    expect(screen.getByRole("button", { name: "Impressum" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Datenschutz" })).toBeTruthy()
    globalThis.__next.headers.set("x-join-lang", "en")
    const english = await RootLayout({ children: createElement("span", null, "Englisch") })
    await show(english)
    expect(screen.getByRole("button", { name: "Legal notice" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Privacy" })).toBeTruthy()
    globalThis.__next.headers.delete("x-join-form")
    globalThis.__next.headers.delete("x-join-lang")
  })

  it("renders the full footer for the board", async () => {
    const ui = await RootLayout({ children: createElement("p", null, "Board") })
    await show(ui)
    expect(screen.queryByText(/Fritz-Schumacher-Allee/)).toBeNull()
    expect(screen.getByText("Schulverein des Gymnasiums Heidberg e.V.")).toBeTruthy()
    expect(screen.getByText("schulverein@gymnasium-heidberg.de")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Impressum" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Datenschutz" })).toBeTruthy()
  })

  it("renders the home screen for guests and members", async () => {
    const guest = await HomeScreen({ searchParams: params({}) })
    await show(guest)
    expect(screen.getByText(/persönlichen Link/)).toBeTruthy()

    login()
    const element = Page({ searchParams: params({ hinweis: "recht", sort: "asc", filter: "offen", edit: "3" }) })
    const home = await element.type(element.props)
    await show(home)
    expect(screen.getByText("Dafür fehlt die Berechtigung.")).toBeTruthy()
    expect(screen.getByRole("link", { name: "Alle" })).toBeTruthy()

    const listed = await HomeScreen({
      searchParams: params({ hinweis: ["antrag"], sort: "desc", filter: ["genehmigt"], edit: ["8"] }),
    })
    await show(listed)
    expect(screen.getByText(/nicht gespeichert/)).toBeTruthy()

    const invalid = await HomeScreen({
      searchParams: params({ hinweis: "unbekannt", filter: "nein", edit: ["0"] }),
    })
    await show(invalid)
    expect(screen.queryByRole("alert")).toBeNull()
    await HomeScreen({ searchParams: params({ edit: "abc" }) })
    await HomeScreen({ searchParams: params({ anzahl: "15" }) })
    await HomeScreen({ searchParams: params({ anzahl: ["20"] }) })
    login({ ...writer, applications_access: "none" })
    expect((await redirected(() => HomeScreen({ searchParams: params({}) }))).url).toBe("/mitglieder")
    login({
      ...writer,
      role_label: "Beisitz",
      can_write: false,
      applications_access: "none",
      members_access: "none",
      documents_access: "none",
      changes_access: "none",
      mails_access: "none",
      emails_access: "none",
      stats_access: "none",
      ledger_access: "none",
      backup_access: "none",
    })
    await show(await HomeScreen({ searchParams: params({}) }))
    expect(screen.getByText("Für dieses Konto ist kein Bereich freigeschaltet.")).toBeTruthy()
  })
})

describe("join pages", () => {
  const approved = (id, applicationDate, purpose) => ({
    id,
    application_date: applicationDate,
    purpose,
    sealed: false,
    sealed_approved: false,
    writers: 1,
    yes_count: 1,
  })

  it("shows the form, a sent notice, a limit, and another language", async () => {
    state.recent = [
      approved(1, "2024-03-15", "Instrumente"),
      approved(2, "2024", "Werkstatt"),
      approved(3, "2024-03", "Ausflug"),
      approved(4, "", "Chor"),
      approved(5, null, "Ohne Datum"),
      approved(6, "2024-04-01", "Bewirtung MV"),
      approved(7, "2024-04-02", "präsent für thomas"),
    ]
    const element = await JoinPage({ searchParams: params({}) })
    await show(await element.type(element.props))
    expect(screen.getByText(/Ich möchte Mitglied/)).toBeTruthy()
    expect(document.querySelector(".join-purpose-list")).toBeTruthy()
    expect(screen.getByText("Instrumente")).toBeTruthy()
    expect(screen.queryByText("Bewirtung MV")).toBeNull()
    expect(screen.queryByText("präsent für thomas")).toBeNull()
    expect(screen.queryByText("15.03.2024")).toBeNull()
    expect(document.querySelector("[translate='no']")).toBeTruthy()
    expect(document.querySelector("a[href='/beitritt/plakat']").getAttribute("translate")).toBe("no")
    expect(document.querySelector("a[href='/Flyer_2026.pdf?v=4']")).toBeTruthy()
    const offline = screen.getByText(/Wenn Sie dieses online-Verfahren nicht nutzen möchten/)
    expect(offline.className).toContain("join-offline")
    const formLink = screen.getByRole("link", { name: "Beitrittsformular" })
    expect(formLink.getAttribute("href")).toBe("/join/beitrittserklaerung.pdf")
    expect(formLink.getAttribute("download")).toBe("beitrittserklaerung.pdf")
    expect(offline.contains(formLink)).toBe(true)
    const beforeOffline = screen.getByText(/Was bedeutet die Mitgliedschaft/)
    expect(
      beforeOffline.compareDocumentPosition(offline) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    await show(await JoinScreen({ searchParams: params({ hinweis: "gesendet" }) }))
    expect(screen.getByText(/die angegebene Adresse/)).toBeTruthy()
    expect(screen.getByText(/Spam-Ordner/)).toBeTruthy()
    expect(screen.queryByLabelText("E-Mail-Adresse")).toBeNull()
    expect(document.querySelector("input[type='email']")).toBeNull()
    expect(screen.getByRole("button", { name: "E-Mail erneut senden" })).toBeTruthy()
    expect(document.querySelector("a[href='/beitritt/plakat']")).toBeTruthy()
    expect(document.querySelector("a[href='/Flyer_2026.pdf?v=4']")).toBeTruthy()

    await show(await JoinScreen({ searchParams: params({ hinweis: "gesendet", email: ["ada@example.com"] }) }))
    expect(screen.queryByText(/ada@example.com/)).toBeNull()
    expect(screen.getByText(/die angegebene Adresse/)).toBeTruthy()
    expect(screen.queryByLabelText("E-Mail-Adresse")).toBeNull()
    expect(document.querySelector("input[type='email']")).toBeNull()
    expect(document.querySelector("input[name='email']")).toBeNull()
    await show(await JoinScreen({ searchParams: params({ hinweis: "gesendet", email: "kein" }) }))
    expect(screen.getByText(/die angegebene Adresse/)).toBeTruthy()
    globalThis.__next.cookies.set("sv_join_mail", "ada@example.com")
    await show(await JoinScreen({ searchParams: params({ hinweis: "gesendet" }) }))
    expect(screen.queryByText(/ada@example.com/)).toBeNull()
    globalThis.__next.cookies.delete("sv_join_mail")
    globalThis.__next.cookies.set("sv_join_handle", "h".repeat(43))
    state.joinRequest = { payload: encryptMember({ email: "ada@example.com", accountHolder: "Ada" }) }
    await show(await JoinScreen({ searchParams: params({ hinweis: "gesendet" }) }))
    expect(screen.getByText(/Wir haben eine E-Mail an a\*\*\*@example.com geschickt/)).toBeTruthy()
    expect(screen.queryByText(/ada@example.com/)).toBeNull()
    state.joinRequest = { payload: "kaputt" }
    await show(await JoinScreen({ searchParams: params({ hinweis: "gesendet" }) }))
    expect(screen.getByText(/die angegebene Adresse/)).toBeTruthy()
    delete state.joinRequest
    globalThis.__next.cookies.delete("sv_join_handle")

    globalThis.__next.cookies.set("sv_join_handle", "h".repeat(43))
    state.joinRequest = { payload: encryptMember({ email: "ada@example.com", accountHolder: "Ada" }) }
    await show(await JoinScreen({ searchParams: params({ hinweis: "gesendet", erneut: "ja" }) }))
    expect(screen.getByText(/Wir haben eine E-Mail an a\*\*\*@example.com geschickt/)).toBeTruthy()
    expect(screen.getByText(/gerade noch einmal/)).toBeTruthy()
    expect(screen.queryByLabelText("E-Mail-Adresse")).toBeNull()

    await show(await JoinScreen({ searchParams: params({ hinweis: "gesendet", erneut: ["nein"] }) }))
    expect(screen.getByText(/konnte nicht erneut/)).toBeTruthy()
    await show(await JoinScreen({ searchParams: params({ hinweis: "gesendet", erneut: "rate" }) }))
    expect(screen.getByText(/schon mehrmals/)).toBeTruthy()
    await show(await JoinScreen({ searchParams: params({ hinweis: "gesendet", erneut: "keine" }) }))
    expect(screen.getByText(/keine offene Bestätigung/)).toBeTruthy()
    await show(await JoinScreen({ searchParams: params({ hinweis: "gesendet", sprache: "en" }) }))
    expect(screen.getByRole("button", { name: "Send the email again" })).toBeTruthy()
    expect(document.querySelector("input[name='sprache']").value).toBe("en")

    state.ownLoads = 0
    await show(await JoinScreen({ searchParams: params({ hinweis: ["sonst"] }) }))
    expect(screen.getByLabelText("E-Mail-Adresse")).toBeTruthy()
    expect(document.querySelector("a[href='/beitritt/plakat']")).toBeTruthy()

    state.ownLoads = 0
    issueJoinForm.mockResolvedValueOnce(null)
    await show(await JoinScreen({ searchParams: params({ sprache: "en" }) }))
    expect(screen.getByText(/I would like/)).toBeTruthy()
    expect(document.querySelector("a[href='/beitritt/plakat?sprache=en']")).toBeTruthy()
    expect(screen.getByRole("link", { name: "membership form" }).getAttribute("href")).toBe(
      "/join/beitrittserklaerung.pdf",
    )

    state.recent = []
    await show(await JoinScreen({ searchParams: params({ sprache: ["en"] }) }))
    expect(screen.getByText("Download PDF")).toBeTruthy()
    expect(document.querySelector("a[href='/join/flyer-en.pdf']")).toBeTruthy()
    expect(screen.queryByText("What does the Schulverein pay for?")).toBeNull()

    globalThis.__next.headers.set("x-vercel-ip-country", "US")
    await show(await JoinScreen({ searchParams: params({}) }))
    expect(screen.getByText("Diese Seite ist für deinen Aufenthaltsort leider nicht verfügbar.")).toBeTruthy()
    expect(screen.getByText("This page is unfortunately not available for your location.")).toBeTruthy()
    expect(document.querySelector("a[href='/beitritt/plakat']")).toBeNull()
    expect(screen.queryByLabelText("E-Mail-Adresse")).toBeNull()
    globalThis.__next.headers.set("x-vercel-ip-country", "AT")
    await show(await JoinScreen({ searchParams: params({}) }))
    expect(screen.getByText("Diese Seite ist für deinen Aufenthaltsort leider nicht verfügbar.")).toBeTruthy()
    globalThis.__next.headers.set("x-vercel-ip-country", "DE")
    globalThis.__next.headers.delete("x-vercel-ip-country")
    await show(await JoinScreen({ searchParams: params({}) }))
    expect(screen.getByText("Diese Seite ist für deinen Aufenthaltsort leider nicht verfügbar.")).toBeTruthy()
    expect(screen.getByText("This page is unfortunately not available for your location.")).toBeTruthy()
    globalThis.__next.headers.set("x-vercel-ip-country", "DE")
  })

  it("confirms a mandate and shows an invalid link", async () => {
    await show(await ConfirmJoinPage({ params: params({ token: "short" }), searchParams: params({}) }))
    expect(screen.getByText(/nicht gültig oder abgelaufen/)).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Impressum" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Datenschutz" })).toBeNull()

    const base = {
      email: "ada@example.com",
      contributionCents: 3000,
      accountHolder: "Ada Lovelace",
      iban: "DE89370400440532013000",
    }
    async function open(overrides, query) {
      state.joinRequest = {
        payload: encryptMember({ givenName: "", familyName: "", ...base, ...overrides }),
        expires_at: new Date(Date.now() + 86400000).toISOString(),
      }
      await show(await ConfirmJoinPage({
        params: params({ token }),
        searchParams: params(query),
      }))
    }
    await open({ givenName: "Ada", familyName: "Lovelace" }, {})
    expect(screen.getAllByText("Ada Lovelace").length).toBeGreaterThan(0)
    expect(screen.queryByRole("button", { name: "Impressum" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Datenschutz" })).toBeNull()
    expect(screen.getByText("Name")).toBeTruthy()
    expect(screen.getByText(/Gläubiger-Identifikationsnummer/)).toBeTruthy()
    await open({ givenName: "Ada" }, { hinweis: "neu" })
    expect(screen.getByText(/Mandatstext wurde aktualisiert/)).toBeTruthy()
    await open({ familyName: "Lovelace" }, { hinweis: ["belegt"] })
    expect(screen.getByText(/bereits erfasst/)).toBeTruthy()
    await open({}, { hinweis: "ungueltig" })
    expect(screen.getByText(/nicht gespeichert/)).toBeTruthy()
    expect(screen.queryByText("Name")).toBeNull()
    await open({}, { hinweis: "sonst" })
    expect(screen.queryByText(/Mandatstext wurde aktualisiert/)).toBeNull()
    globalThis.__next.headers.set("x-vercel-ip-country", "US")
    await show(await ConfirmJoinPage({ params: params({ token }), searchParams: params({}) }))
    expect(screen.getByText("Diese Seite ist für deinen Aufenthaltsort leider nicht verfügbar.")).toBeTruthy()
    expect(screen.getByText("This page is unfortunately not available for your location.")).toBeTruthy()
    expect(screen.queryByText("Name")).toBeNull()
    globalThis.__next.headers.set("x-vercel-ip-country", "DE")
  })

  it("shows the confirmation result only with the done cookie", async () => {
    await show(await JoinDonePage())
    expect(screen.getByText(/keine offene Bestätigung/)).toBeTruthy()
    globalThis.__next.cookies.set("sv_join_done", "0")
    await show(await JoinDonePage())
    expect(screen.getByText(/keine offene Bestätigung/)).toBeTruthy()
    globalThis.__next.cookies.set("sv_join_done", "1")
    await show(await JoinDonePage())
    expect(screen.getByText(/Die E-Mail-Adresse ist bestätigt/)).toBeTruthy()
    globalThis.__next.cookies.set("sv_welcome_mail", "ada@example.com")
    await show(await JoinDonePage({ searchParams: params({ hinweis: "erneut" }) }))
    expect(screen.queryByText(/Begrüßungsmail ging an/)).toBeNull()
    expect(screen.getByText(/erneut an ada@example.com/)).toBeTruthy()
    await show(await JoinDonePage({ searchParams: params({ hinweis: ["mail"] }) }))
    expect(screen.getByText(/Die Begrüßungsmail an ada@example.com konnte nicht gesendet werden/)).toBeTruthy()
    expect(screen.getByRole("button", { name: "Begrüßungsmail erneut senden" })).toBeTruthy()
    await show(await JoinDonePage({ searchParams: params({ hinweis: "weg" }) }))
    expect(screen.getByText(/nicht mehr eingetragen/)).toBeTruthy()
    globalThis.__next.cookies.set("sv_welcome_mail", "")
    await show(await JoinDonePage({ searchParams: params({ hinweis: "mail" }) }))
    expect(screen.getByText("Die Begrüßungsmail konnte nicht gesendet werden.")).toBeTruthy()
    await show(await JoinDonePage({ searchParams: params({ hinweis: "erneut" }) }))
    expect(screen.queryByText(/erneut an/)).toBeNull()
    globalThis.__next.headers.set("x-vercel-ip-country", "US")
    await show(await JoinDonePage())
    expect(screen.getByText("Diese Seite ist für deinen Aufenthaltsort leider nicht verfügbar.")).toBeTruthy()
    expect(screen.getByText("This page is unfortunately not available for your location.")).toBeTruthy()
    globalThis.__next.headers.set("x-vercel-ip-country", "DE")
  })
})

describe("token page", () => {
  it("builds join metadata only for a join token", async () => {
    expect((await generateMetadata({ params: params({ token: "short" }) })).title).toBe(
      "Förderanträge · Schulverein Gymnasium Heidberg",
    )
    state.loginLookup = { join_link: false }
    expect((await generateMetadata({ params: params({ token }) })).title).toBe(
      "Förderanträge · Schulverein Gymnasium Heidberg",
    )
    state.loginLookup = { join_link: true }
    const metadata = await generateMetadata({ params: params({ token }) })
    expect(metadata.title.absolute).toBe("Werde Mitglied im Schulverein")
    expect(metadata.openGraph.description.length).toBeGreaterThan(0)
    expect(metadata.openGraph.images[0].url).toContain("/join/og-beitritt.jpg")
    expect(metadata.robots.index).toBe(false)
  })

  it("rejects a malformed token and opens the matching screen", async () => {
    await expectMissing(() => TokenPage({ params: params({ token: "short" }), searchParams: params({}) }))
    await expectMissing(() => TokenPage({ params: params({}), searchParams: params({}) }))

    state.loginLookup = { join_link: true }
    const joinLink = await redirected(() => TokenPage({ params: params({ token }), searchParams: params({}) }))
    expect(joinLink.url).toBe("/beitritt")
    state.loginLookup = { join_link: false }

    globalThis.__next.cookies.set("sv_join", "join")
    state.user = { ...writer, id: 2, join_link: true, can_write: false, members_access: "none" }
    state.tokenMatch = true
    const joinSession = await redirected(() => TokenPage({ params: params({ token }), searchParams: params({ hinweis: "gesendet" }) }))
    expect(joinSession.url).toBe("/beitritt")

    state.tokenMatch = false
    await show(await TokenPage({ params: params({ token }), searchParams: params({}) }))
    expect(screen.getByText(/Anmeldung/)).toBeTruthy()

    globalThis.__next.cookies.delete("sv_join")
    login({ ...writer, role_label: "Mitgliederverwaltung", can_write: false })
    state.tokenMatch = true
    const admin = await redirected(() => TokenPage({ params: params({ token }), searchParams: params({}) }))
    expect(admin.url).toBe("/mitglieder")

    login()
    await show(await TokenPage({ params: params({ token }), searchParams: params({ sort: "asc" }) }))
    expect(screen.getByRole("link", { name: "Alle" })).toBeTruthy()
  })
})

describe("member, statistics, and template pages", () => {
  it("guards the member page and renders every notice", async () => {
    const guest = await redirected(() => MembersPage({ searchParams: params({}) }))
    expect(guest.url).toBe("/")
    login({ ...writer, members_access: "none", role_label: "Beisitz", can_write: true })
    const denied = await redirected(() => MembersPage({ searchParams: params({}) }))
    expect(denied.url).toBe("/statistik")

    login({ ...writer, members_access: "read", role_label: "Beisitz", can_write: false })
    state.members = [memberRow()]
    await show(await MembersPage({ searchParams: params({ buchstabe: ["A"], hinweis: ["mitglied"] }) }))
    expect(screen.getByText(/nicht gespeichert/)).toBeTruthy()
    expect(screen.queryByRole("link", { name: "eMails" })).toBeNull()
    expect(screen.queryByText("Neues Mitglied")).toBeNull()
    expect(screen.queryByText(/bereits gespeicherte E-Mail/)).toBeNull()
    expect(screen.queryByText("Mail an alle")).toBeNull()
    expect(screen.getByRole("link", { name: "A" })).toBeTruthy()

    login({ ...writer, role_label: "Beisitz", members_access: "write" })
    await show(await MembersPage({ searchParams: params({}) }))
    expect(screen.getByText("Neues Mitglied")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Prüfung ausschalten" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Prüfung einschalten" })).toBeNull()
    expect(screen.queryByText(/bereits gespeicherte E-Mail/)).toBeNull()
    expect(screen.queryByText("Mail an alle")).toBeNull()

    login()
    state.members = [
      memberRow(),
      memberRow({ familyName: "Berg", givenName: "Bea", accountHolder: "Bea Berg" }, { id: 5 }),
      { id: 8, payload: "not-encrypted", confirmed_at: null, confirmation_note: "" },
    ]
    state.deleted = [{ id: 9, payload: payload({ familyName: "Berg", givenName: "Bea" }) }]
    state.member = memberRow({}, { id: 4, confirmed_at: null })
    await show(await MembersPage({
      searchParams: params({ buchstabe: "A", bearbeiten: ["4"], hinweis: "zustellung" }),
    }))
    expect(screen.getByText(/Bestätigungsmail konnte nicht zugestellt werden/)).toBeTruthy()
    expect(screen.getByRole("link", { name: "Neues Mitglied" }).getAttribute("href")).toBe("/beitritt")
    const mailAll = screen.getByRole("button", { name: "Mail an alle" })
    expect(mailAll.className).toContain("btn-primary")
    expect(screen.getByRole("link", { name: "Neues Mitglied" }).parentElement).toBe(mailAll.parentElement)
    expect(screen.getByText("Mitglied ändern")).toBeTruthy()
    expect(screen.getByRole("link", { name: "B" }).className).toContain("btn-outline-secondary")
    expect(screen.getByRole("link", { name: "A" }).getAttribute("aria-current")).toBe("page")

    state.members = [{ id: 8, payload: "not-encrypted", confirmed_at: null, confirmation_note: "" }]
    state.member = null
    const notices = [
      ["austritt-mail", /Austrittsbestätigung/],
      ["keine-mail", /keine E-Mail-Adresse/],
      ["schluessel", /nicht verschlüsselt/],
      ["link", /erneut verschickt/],
      ["bestaetigung", /nicht erneut verschickt/],
      ["rate", /schon mehrmals verschickt/],
      ["vorankuendigung", /Vorankündigung in diesem Jahr/],
      ["mandat", /Beitrittserklärung konnte nicht gespeichert/],
    ]
    for (const [hinweis, pattern] of notices) {
      await show(await MembersPage({ searchParams: params({ hinweis, bearbeiten: "0" }) }))
      expect(screen.getByText(pattern)).toBeTruthy()
      expect(screen.getAllByText("Nicht lesbar").length).toBeGreaterThan(0)
    }
    await show(await MembersPage({ searchParams: params({ hinweis: "sonst", bearbeiten: "abc" }) }))
    expect(screen.queryByText(/nicht verschlüsselt/)).toBeNull()

    state.members = [memberRow({ givenName: "Ada", familyName: "Ahl", accountHolder: "Ada Ahl" }, { id: 3 })]
    await show(await MembersPage({ searchParams: params({}) }))
    expect(screen.getAllByText(/Ahl/).length).toBeGreaterThan(0)

    state.members = [memberRow()]
    state.joinRequest = {
      id: 3,
      payload: encryptMember({
        accountHolder: "Clara Quante",
        familyName: "",
        givenName: "",
        email: "clara@example.de",
        contributionCents: 2500,
        memberNumber: "9",
      }),
    }
    await show(await MembersPage({ searchParams: params({ buchstabe: "Q" }) }))
    expect(screen.getAllByText("noch nicht bestätigt").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Quante, Clara").length).toBeGreaterThan(0)
    expect(screen.queryByRole("button", { name: "Quante, Clara ändern" })).toBeNull()

    state.members = [
      memberRow({ accountHolder: "Ada Aktiv", familyName: "Aktiv", givenName: "Ada" }),
      memberRow({ accountHolder: "Bea Offen", familyName: "Offen", givenName: "Bea", email: "bea@example.de" }, { id: 2, confirmed_at: null }),
    ]
    state.joinRequest = {
      id: 7,
      payload: encryptMember({
        accountHolder: "Clara Quante",
        familyName: "",
        givenName: "",
        email: "clara@example.de",
        contributionCents: 2500,
        memberNumber: "9",
      }),
    }
    await show(await MembersPage({ searchParams: params({ buchstabe: "Z" }) }))
    expect(screen.queryByRole("link", { name: "nicht bestätigte Mail-Adresse" })).toBeNull()
    const cards = [...document.querySelectorAll("article h2")].map((node) => node.textContent)
    expect(cards[0]).toContain("Offen, Bea")
    expect(cards[1]).toContain("Quante, Clara")
    expect(cards.some((text) => text.includes("Aktiv, Ada"))).toBe(false)
    expect(screen.getAllByText("eMail-Adresse noch nicht bestätigt").length).toBeGreaterThan(0)
    expect(screen.getAllByText("noch nicht bestätigt").length).toBeGreaterThan(0)
  })

  it("renders the unreachable member-tool branches when the guards do not stop", async () => {
    redirect.mockImplementation(() => {})
    canReadMembers.mockReturnValue(false)
    canEditMembers.mockReturnValue(false)
    await show(await MembersPage({ searchParams: params({}) }))
    expect(screen.queryByRole("link", { name: "eMails" })).toBeNull()
    expect(screen.queryByText("Neues Mitglied")).toBeNull()

    canEditMembers.mockReturnValue(true)
    await show(await MembersPage({ searchParams: params({}) }))
    expect(screen.getByRole("link", { name: "Neues Mitglied" }).getAttribute("href")).toBe("/beitritt")
    expect(screen.queryByRole("link", { name: "eMails" })).toBeNull()
  })

  it("renders membership periods and undated members", async () => {
    const guest = await redirected(() => StatisticsPage())
    expect(guest.url).toBe("/")
    login({ ...writer, stats_access: "none" })
    expect((await redirected(() => StatisticsPage())).url).toBe("/")
    login()
    state.events = [{ payload: payload({ joinedOn: "2020-01-02" }), deleted_at: null }]
    await show(await StatisticsPage())
    const intro = screen.getByText("Austritte werden erst ab Einführung der Mitgliederverwaltung in dieser App am 30.11.2026 gezählt.")
    const chart = screen.getByText("Eintritte je Jahr")
    const periods = screen.getByText("Eintritte und Austritte nach Zeitraum")
    expect(intro.compareDocumentPosition(chart) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(chart.compareDocumentPosition(periods) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText("Seit Beginn")).toBeTruthy()
    expect(screen.getByText("Neue Mitglieder").className).toContain("text-center")
    const year2020Cell = screen.getAllByText("2020").find((node) => node.tagName === "TD")
    expect(year2020Cell.closest("tr").querySelectorAll("td")[1].className).toContain("text-center")
    expect(screen.queryByText(/kein verwendbares Eintrittsdatum/)).toBeNull()

    state.events = [{ payload: payload({ joinedOn: "" }), deleted_at: null }]
    await show(await StatisticsPage())
    expect(screen.queryByText(/kein verwendbares Eintrittsdatum/)).toBeNull()
    const yearCell = screen.getAllByText(String(currentYear())).find((node) => node.tagName === "TD")
    const cells = [...yearCell.closest("tr").querySelectorAll("td")].map((cell) => cell.textContent)
    expect(cells.at(-1)).toBe("0")

    state.events = [
      { payload: payload({ joinedOn: "nope" }), deleted_at: null },
      { payload: "broken", deleted_at: "2024-02-02" },
    ]
    await show(await StatisticsPage())
    expect(screen.queryByText(/kein verwendbares Eintrittsdatum/)).toBeNull()
    expect(screen.getByText("Aufrufe der Beitrittsseite seit 19.12.2026")).toBeTruthy()
    expect(screen.getByText("Die Beitrittsseite kann nur in Deutschland verwendet werden. Nutzer aus anderen Ländern erhalten eine entsprechende Meldung.")).toBeTruthy()
    expect(screen.queryByText("Nutzung der Beitrittsseite")).toBeNull()
    expect(screen.queryByText("Noch keine Nutzung gezählt.")).toBeNull()
    expect(screen.queryByText(/Gezählt werden Aufrufe der Beitrittsseite/)).toBeNull()

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Berlin",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date())
    state.joinUsage = [
      { day: today, kind: "seite", language: "de", country: "DE", hits: 4 },
      { day: today, kind: "plakat", language: "en", country: "DE", hits: 1 },
      { day: today, kind: "flyer", language: "de", country: "unbekannt", hits: 2 },
    ]
    await show(await StatisticsPage())
    expect(screen.getByText("Aufrufe der Beitrittsseite seit 19.12.2026")).toBeTruthy()
    const usageNote = screen.getByText("Die Beitrittsseite kann nur in Deutschland verwendet werden. Nutzer aus anderen Ländern erhalten eine entsprechende Meldung.")
    expect(screen.getByText("Aufrufe der Beitrittsseite seit 19.12.2026").compareDocumentPosition(usageNote) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText("Nutzung der Beitrittsseite")).toBeNull()
    expect(screen.queryByText("Noch keine Nutzung gezählt.")).toBeNull()
    expect(screen.getByText("Aufrufe nach Sprache")).toBeTruthy()
    expect(screen.getByText("Aufrufe nach Land")).toBeTruthy()
    expect(screen.getByText("Downloads nach Sprache")).toBeTruthy()
    expect(screen.getByText("Deutschland")).toBeTruthy()
  })

  it("renders mail templates for readers and editors", async () => {
    const guest = await redirected(() => MailTemplatesPage({ searchParams: params({}) }))
    expect(guest.url).toBe("/")
    login({ ...writer, members_access: "none", role_label: "Beisitz", mails_access: "none" })
    expect((await redirected(() => MailTemplatesPage({ searchParams: params({}) }))).url).toBe("/")
    login({ ...writer, members_access: "none", role_label: "Beisitz" })
    await show(await MailTemplatesPage({ searchParams: params({}) }))
    expect(screen.queryByRole("button", { name: "Speichern" })).toBeNull()

    login({ ...writer, members_access: "read", role_label: "Beisitz", can_write: false })
    await show(await MailTemplatesPage({ searchParams: params({ hinweis: "vorlage", vorlage: "unbekannt" }) }))
    expect(screen.getByText(/werden zum Speichern benötigt/)).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Speichern" })).toBeNull()

    login()
    await show(await MailTemplatesPage({ searchParams: params({ hinweis: ["gespeichert"], vorlage: ["willkommen"] }) }))
    expect(screen.getByText("Die Vorlage ist gespeichert.")).toBeTruthy()
    expect(screen.getByLabelText("E-Mail-Vorlage").value).toBe("willkommen")

    listMailTemplates.mockResolvedValueOnce([])
    await show(await MailTemplatesPage({ searchParams: params({}) }))
    expect(screen.queryByLabelText("E-Mail-Vorlage")).toBeNull()
  })

  it("shows sent mail after the mailbox fetch", async () => {
    const guest = await redirected(() => SentMailsPage())
    expect(guest.url).toBe("/")

    login({ ...writer, emails_access: "none" })
    expect((await redirected(() => SentMailsPage())).url).toBe("/")

    login()
    await showMails()
    const refresh = screen.getByRole("button", { name: "Aktualisieren" })
    const neu = screen.getByRole("button", { name: "Neue Mail" })
    expect(refresh.className).toContain("small")
    expect(refresh.className).toContain("btn-outline-secondary")
    expect(neu.className).toContain("btn-outline-secondary")
    expect(neu.parentElement).toBe(refresh.parentElement)
    expect(refresh.parentElement.parentElement.className).toContain("justify-content-between")
    expect(screen.getByText("Gesendete Mails")).toBeTruthy()
    expect(screen.getByText("Gesendete Mails können noch nicht abgerufen werden.")).toBeTruthy()
    expect(screen.getByText("Im Ordner Gesendet liegen keine Mails.")).toBeTruthy()

    state.sentError = "abruf"
    await showMails()
    expect(screen.getByText("Die gesendeten Mails konnten gerade nicht abgerufen werden.")).toBeTruthy()
    delete state.sentError

    state.imapMails = [
      {
        id: 3,
        sentAt: "09.12.2026, 23:36",
        subject: "Bitte bestätigen",
        sender: "Verein <verein@example.test>",
        recipient: "ada@example.test",
        copyTo: "kasse@example.test",
        body: "Guten Tag",
        attachments: ["beleg.pdf"],
      },
    ]
    await showMails()
    expect(screen.queryByText("Gesendete Mails können noch nicht abgerufen werden.")).toBeNull()
    expect(screen.queryByText("Die gesendeten Mails konnten gerade nicht abgerufen werden.")).toBeNull()
    fireEvent.click(screen.getByRole("row", { name: /Bitte bestätigen/ }))
    expect(screen.getByText("Guten Tag")).toBeTruthy()
    expect(screen.getByText(/kasse@example.test/)).toBeTruthy()
    expect(screen.getByText(/beleg.pdf/)).toBeTruthy()
    expect(screen.queryByRole("link", { name: "Weitere Mails laden" })).toBeNull()

    state.imapMails = Array.from({ length: 11 }, (_, index) => ({
      id: index + 1,
      sentAt: "09.12.2026, 23:36",
      subject: `Mail ${index + 1}`,
      sender: "Verein",
      recipient: "ada@example.test",
      copyTo: "",
      body: "Text",
      attachments: [],
    }))
    await showMails()
    expect(mailboxTableRows()).toHaveLength(5)
    expect(screen.queryByText("Mail 11")).toBeNull()
    expect(screen.getByRole("link", { name: "Weitere Mails laden" }).getAttribute("href")).toBe("/emails?anzahl=10")

    await showMails({ anzahl: "20" })
    expect(mailboxTableRows()).toHaveLength(11)
    expect(screen.queryByRole("link", { name: "Weitere Mails laden" })).toBeNull()

    await showMails({ anzahl: ["20"] })
    expect(mailboxTableRows()).toHaveLength(11)

    await showMails({ anzahl: "nein" })
    expect(mailboxTableRows()).toHaveLength(5)
    expect(screen.getByRole("link", { name: "Weitere Mails laden" })).toBeTruthy()

    state.imapMails = Array.from({ length: 1001 }, (_, index) => ({
      id: index + 1,
      sentAt: "",
      subject: "Alt",
      sender: "",
      recipient: "",
      copyTo: "",
      body: "",
      attachments: [],
    }))
    await showMails({ anzahl: "1000" })
    expect(mailboxTableRows()).toHaveLength(1000)
    expect(screen.queryByRole("link", { name: "Weitere Mails laden" })).toBeNull()

    state.imapMails = [state.imapMails[0]]
    state.inboxMails = Array.from({ length: 11 }, (_, index) => ({
      id: index + 1,
      sentAt: "10.12.2026, 12:03",
      subject: `Eingang ${index + 1}`,
      sender: "Absender",
      recipient: "",
      copyTo: "",
      body: "Hinweis",
      attachments: [],
    }))
    await showMails()
    expect(screen.getByText("Posteingang")).toBeTruthy()
    expect(mailboxTableRows(1)).toHaveLength(5)
    expect(screen.getByRole("link", { name: "Weitere Mails laden" }).getAttribute("href")).toBe("/emails?eingang=10")
    fireEvent.click(screen.getByRole("row", { name: /Eingang 1/ }))
    expect(screen.getByText("Empfangen:")).toBeTruthy()

    await showMails({ eingang: "20", anzahl: "20" })
    expect(mailboxTableRows(1)).toHaveLength(11)
    expect(screen.queryByRole("link", { name: "Weitere Mails laden" })).toBeNull()

    state.imapMails = Array.from({ length: 11 }, (_, index) => ({
      id: index + 1,
      sentAt: "09.12.2026, 23:36",
      subject: `Mail ${index + 1}`,
      sender: "Verein",
      recipient: "ada@example.test",
      copyTo: "",
      body: "Text",
      attachments: [],
    }))
    await showMails({ eingang: "20" })
    expect(screen.getByRole("link", { name: "Weitere Mails laden" }).getAttribute("href")).toBe("/emails?anzahl=10&eingang=20")

    state.inboxError = "abruf"
    state.inboxMails = []
    await showMails()
    expect(screen.getByText("Der Posteingang konnte gerade nicht abgerufen werden.")).toBeTruthy()

    readSentMailbox.mockClear()
    readInbox.mockClear()
    delete state.sentError
    delete state.inboxError
    state.imapMails = [{
      id: 8,
      sentAt: "10.12.2026, 13:10",
      subject: "Frisch",
      sender: "Verein",
      recipient: "ada@example.test",
      copyTo: "",
      body: "Neu",
      attachments: [],
    }]
    state.inboxMails = []
    fireEvent.click(screen.getByRole("button", { name: "Aktualisieren" }))
    await act(async () => {})
    expect(screen.getByRole("row", { name: /Frisch/ })).toBeTruthy()
    expect(readSentMailbox).toHaveBeenCalledTimes(1)

    let releaseSent
    readSentMailbox.mockImplementationOnce(() => new Promise((resolve) => {
      releaseSent = resolve
    }))
    fireEvent.click(screen.getByRole("button", { name: "Aktualisieren" }))
    await act(async () => {})
    expect(screen.getByRole("button", { name: "Aktualisieren" }).disabled).toBe(true)
    await act(async () => {
      releaseSent({ mails: [], more: false, error: "" })
    })
    cleanup()

    render(createElement(MailboxLists, { sentCount: 5, inboxCount: 5 }))
    expect(screen.getByText("Die Mails werden abgerufen.")).toBeTruthy()
  })

  it("reads the mailbox once when the app loads", async () => {
    expect(await loadMailbox()).toEqual({
      sent: { mails: [], more: false, error: "" },
      inbox: { mails: [], more: false, error: "" },
    })

    login({ ...writer, emails_access: "none" })
    expect(await loadMailbox()).toEqual({
      sent: { mails: [], more: false, error: "" },
      inbox: { mails: [], more: false, error: "" },
    })
    expect(readSentMailbox).not.toHaveBeenCalled()

    login()
    globalThis.__next.headers.delete("x-join-page")
    globalThis.__next.cookies.delete("sv_join")
    readSentMailbox.mockClear()
    readInbox.mockClear()
    await show(await RootLayout({ children: createElement("p", null, "App") }))
    await act(async () => {})
    expect(readSentMailbox).toHaveBeenCalledTimes(1)
    expect(readSentMailbox).toHaveBeenCalledWith(5)
    expect(readInbox).toHaveBeenCalledTimes(1)
    expect(readInbox).toHaveBeenCalledWith(5)
    await show(await RootLayout({ children: createElement("p", null, "Nochmals") }))
    expect(readSentMailbox).toHaveBeenCalledTimes(1)

    resetMailboxTask()
    clearStoredMailbox()
    state.imapMails = Array.from({ length: 11 }, (_, index) => ({
      id: index + 1,
      sentAt: "10.12.2026, 13:10",
      subject: `Mail ${index + 1}`,
      sender: "Verein",
      recipient: "ada@example.test",
      copyTo: "",
      body: "Text",
      attachments: [],
    }))
    state.inboxMails = Array.from({ length: 11 }, (_, index) => ({
      id: index + 1,
      sentAt: "10.12.2026, 13:10",
      subject: `Eingang ${index + 1}`,
      sender: "Absender",
      recipient: "",
      copyTo: "",
      body: "Hinweis",
      attachments: [],
    }))
    const shown = render(createElement(
      MailboxProvider,
      { enabled: true },
      createElement(MailboxLists, { sentCount: 5, inboxCount: 5 }),
    ))
    await act(async () => {})
    expect(mailboxTableRows()).toHaveLength(5)
    expect(mailboxTableRows(1)).toHaveLength(5)
    readSentMailbox.mockClear()
    readInbox.mockClear()
    await act(async () => {
      shown.rerender(createElement(
        MailboxProvider,
        { enabled: true },
        createElement(MailboxLists, { sentCount: 10, inboxCount: 5 }),
      ))
    })
    expect(readSentMailbox).toHaveBeenCalledWith(10)
    expect(mailboxTableRows()).toHaveLength(10)
    readSentMailbox.mockClear()
    readInbox.mockClear()
    await act(async () => {
      shown.rerender(createElement(
        MailboxProvider,
        { enabled: true },
        createElement(MailboxLists, { sentCount: 10, inboxCount: 10 }),
      ))
    })
    expect(readInbox).toHaveBeenCalledWith(10)
    shown.unmount()

    resetMailboxTask()
    clearStoredMailbox()
    let release
    readSentMailbox.mockImplementationOnce(() => new Promise((resolve) => {
      release = resolve
    }))
    const view = render(createElement(MailboxProvider, { enabled: true }, createElement("span", null, "Warten")))
    await act(async () => {
      await Promise.resolve()
    })
    if (typeof release === "function") {
      await act(async () => {
        release({ mails: [], more: false, error: "" })
      })
    }
    view.unmount()

    resetMailboxTask()
    readSentMailbox.mockImplementationOnce(async () => {
      throw new Error("imap")
    })
    const failed = await loadMailbox()
    expect(failed.sent.error).toBe("abruf")
    expect(failed.inbox.error).toBe("abruf")
  })

  it("deletes a mail after confirmation and drops it from the list", async () => {
    expect(await deleteMailboxMail("sent", 5)).toEqual({ ok: false, error: "verboten" })
    login({ ...writer, emails_access: "none" })
    expect(await deleteMailboxMail("sent", 5)).toEqual({ ok: false, error: "verboten" })
    login()
    deleteImapMessage.mockResolvedValueOnce({ ok: true, error: "" })
    expect(await deleteMailboxMail("sent", 5)).toEqual({ ok: true, error: "" })
    expect(deleteImapMessage).toHaveBeenCalledWith("sent", 5)

    const untouched = render(createElement(
      MailboxProvider,
      { enabled: false },
      createElement(ForgetProbe),
    ))
    fireEvent.click(screen.getByRole("button", { name: "Vergessen" }))
    untouched.unmount()

    const kept = {
      id: 3,
      sentAt: "10.12.2026, 13:10",
      subject: "Unberuehrt",
      sender: "Absender",
      recipient: "",
      copyTo: "",
      body: "Hinweis",
      attachments: [],
    }
    const still = render(createElement(
      MailboxProvider,
      {
        enabled: true,
        initial: {
          sent: { error: "" },
          inbox: { mails: [kept], more: false, error: "" },
          sentCount: 5,
          inboxCount: 5,
        },
      },
      createElement("div", null, createElement(ForgetProbe), createElement(MailboxLists, { sentCount: 5, inboxCount: 5 })),
    ))
    fireEvent.click(screen.getByRole("button", { name: "Vergessen" }))
    expect(screen.getByText("Unberuehrt")).toBeTruthy()
    still.unmount()

    const mail = (id, subject, sender) => ({
      id,
      sentAt: "10.12.2026, 13:10",
      subject,
      sender,
      recipient: "ada@example.test",
      copyTo: "",
      body: "Text",
      attachments: [],
    })
    state.imapMails = [mail(5, "Weg", "Verein"), mail(6, "Bleibt", "Verein")]
    state.inboxMails = [mail(8, "Eingang", "Absender")]
    render(createElement(
      MailboxProvider,
      { enabled: true },
      createElement(MailboxLists, { sentCount: 5, inboxCount: 5 }),
    ))
    await act(async () => {})
    deleteImapMessage.mockResolvedValueOnce({ ok: true, error: "" })
    fireEvent.click(screen.getAllByRole("button", { name: "Mail löschen" })[0])
    fireEvent.click(screen.getByRole("button", { name: "Löschen" }))
    await act(async () => {})
    expect(screen.queryByText("Weg")).toBeNull()
    expect(screen.getByText("Bleibt")).toBeTruthy()
    expect(deleteImapMessage).toHaveBeenCalledWith("sent", 5)

    deleteImapMessage.mockResolvedValueOnce({ ok: false, error: "loeschen" })
    fireEvent.click(screen.getAllByRole("button", { name: "Mail löschen" })[1])
    fireEvent.click(screen.getByRole("button", { name: "Löschen" }))
    await act(async () => {})
    expect(screen.getByText("Die Mail konnte nicht gelöscht werden.")).toBeTruthy()
    expect(screen.getByRole("cell", { name: "Eingang" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }))

    deleteImapMessage.mockResolvedValueOnce({ ok: true, error: "" })
    fireEvent.click(screen.getAllByRole("button", { name: "Mail löschen" })[1])
    fireEvent.click(screen.getByRole("button", { name: "Löschen" }))
    await act(async () => {})
    expect(screen.queryByText("Eingang")).toBeNull()
    expect(deleteImapMessage).toHaveBeenCalledWith("inbox", 8)

    deleteImapMessage.mockResolvedValueOnce(undefined)
    fireEvent.click(screen.getByRole("button", { name: "Mail löschen" }))
    fireEvent.click(screen.getByRole("button", { name: "Löschen" }))
    await act(async () => {})
    expect(screen.getByText("Die Mail konnte nicht gelöscht werden.")).toBeTruthy()
    expect(screen.getByRole("cell", { name: "Bleibt" })).toBeTruthy()
  })
})

describe("route handlers", () => {
  it("redirects the legacy login path", async () => {
    const response = await loginGet(requestFor("/anmelden/start"), { params: params({ token: "start" }) })
    expect(response.status).toBeGreaterThanOrEqual(300)
    expect(response.headers.get("location")).toBe("https://example.test/start")
  })

  it("downloads the German poster and a translated poster", async () => {
    const german = await posterGet(requestFor("/beitritt/plakat"))
    expect(german.headers.get("Content-Type")).toBe("application/pdf")
    expect(german.headers.get("Content-Disposition")).toContain("werde-mitglied.pdf")
    expect((await german.arrayBuffer()).byteLength).toBeGreaterThan(100)

    const english = await posterGet(requestFor("/beitritt/plakat", "?sprache=en"))
    expect(english.headers.get("Content-Disposition")).toContain("werde-mitglied-en.pdf")
    expect((await english.arrayBuffer()).byteLength).toBeGreaterThan(100)

    const blocked = await posterGet(new Request("https://example.test/beitritt/plakat", { headers: { "x-vercel-ip-country": "US" } }))
    expect(blocked.status).toBe(403)
    const blockedText = await blocked.text()
    expect(blockedText).toContain("Diese Seite ist für deinen Aufenthaltsort leider nicht verfügbar.")
    expect(blockedText).toContain("This page is unfortunately not available for your location.")
  })

  it("downloads the German flyer and a translated flyer", async () => {
    const german = await flyerGet(requestFor("/beitritt/flyer"))
    expect(german.headers.get("Content-Type")).toBe("application/pdf")
    expect(german.headers.get("Content-Disposition")).toContain("flyer_2026.pdf")
    expect((await german.arrayBuffer()).byteLength).toBeGreaterThan(100)

    const english = await flyerGet(new Request("http://localhost/beitritt/flyer", { headers: { "x-join-flyer-lang": "en", "x-vercel-ip-country": "DE" } }))
    expect(english.headers.get("Content-Disposition")).toContain("flyer-en.pdf")
    expect((await english.arrayBuffer()).byteLength).toBeGreaterThan(100)

    const blocked = await flyerGet(new Request("http://localhost/beitritt/flyer", { headers: { "x-vercel-ip-country": "US" } }))
    expect(blocked.status).toBe(403)
    const blockedText = await blocked.text()
    expect(blockedText).toContain("Diese Seite ist für deinen Aufenthaltsort leider nicht verfügbar.")
    expect(blockedText).toContain("This page is unfortunately not available for your location.")
  })

  it("serves a receipt to a board user and hides it otherwise", async () => {
    const guest = await receiptGet(requestFor("/beleg/2"), { params: params({ id: "2" }) })
    expect(guest.status).toBeGreaterThanOrEqual(300)
    expect(guest.headers.get("location")).toBe("https://example.test/")

    login({ ...writer, applications_access: "none" })
    state.file = { file_name: "geheim.png", content_type: "image/png", content: Uint8Array.from([9]) }
    const hiddenReceipt = await receiptGet(requestFor("/beleg/2"), { params: params({ id: "2" }) })
    expect(hiddenReceipt.status).toBeGreaterThanOrEqual(300)
    expect(hiddenReceipt.headers.get("location")).toBe("https://example.test/")
    state.file = null

    login()
    const missingId = await receiptGet(requestFor("/beleg/0"), { params: params({ id: "0" }) })
    expect(missingId.status).toBe(404)
    const badId = await receiptGet(requestFor("/beleg/x"), { params: params({ id: "x" }) })
    expect(badId.status).toBe(404)
    const absent = await receiptGet(requestFor("/beleg/2"), { params: params({ id: "2" }) })
    expect(absent.status).toBe(404)

    state.file = { file_name: "beleg.png", content_type: "image/png", content: Uint8Array.from([1, 2, 3]) }
    const image = await receiptGet(requestFor("/beleg/2"), { params: params({ id: "2" }) })
    expect(image.headers.get("Content-Type")).toBe("image/png")
    expect(image.headers.get("Content-Disposition")).toContain("beleg.png")
    expect((await image.arrayBuffer()).byteLength).toBe(3)

    state.file = { file_name: "beleg.bin", content_type: "text/plain", content: Uint8Array.from([4]) }
    const binary = await receiptGet(requestFor("/beleg/2"), { params: params({ id: "2" }) })
    expect(binary.headers.get("Content-Type")).toBe("application/octet-stream")
  })

  it("serves a statement only to someone who may read the ledger", async () => {
    const guest = await statementGet(requestFor("/kontoauszug/4"), { params: params({ id: "4" }) })
    expect(guest.status).toBeGreaterThanOrEqual(300)
    expect(guest.headers.get("location")).toBe("https://example.test/")

    login({ ...writer, ledger_access: "none" })
    const denied = await statementGet(requestFor("/kontoauszug/4"), { params: params({ id: "4" }) })
    expect(denied.status).toBeGreaterThanOrEqual(300)
    expect(denied.headers.get("location")).toBe("https://example.test/")

    login()
    state.file = { file_name: "auszug.pdf", content_type: "application/pdf", content: Uint8Array.from([1, 2, 3]) }
    const file = await statementGet(requestFor("/kontoauszug/4"), { params: params({ id: "4" }) })
    expect(file.headers.get("Content-Type")).toBe("application/pdf")
    expect(file.headers.get("Content-Disposition")).toContain("auszug.pdf")
    expect((await file.arrayBuffer()).byteLength).toBe(3)
  })

  it("serves a protocol only to someone who may read documents", async () => {
    const guest = await protocolGet(requestFor("/protokoll/4"), { params: params({ id: "4" }) })
    expect(guest.status).toBeGreaterThanOrEqual(300)
    expect(guest.headers.get("location")).toBe("https://example.test/")

    login({ ...writer, documents_access: "none" })
    state.file = { file_name: "sitzung.pdf", content_type: "application/pdf", content: Uint8Array.from([1, 2, 3]) }
    const denied = await protocolGet(requestFor("/protokoll/4"), { params: params({ id: "4" }) })
    expect(denied.status).toBeGreaterThanOrEqual(300)
    expect(denied.headers.get("location")).toBe("https://example.test/")

    login()
    const file = await protocolGet(requestFor("/protokoll/4"), { params: params({ id: "4" }) })
    expect(file.headers.get("Content-Type")).toBe("application/pdf")
    expect(file.headers.get("Content-Disposition")).toContain("sitzung.pdf")
    expect((await file.arrayBuffer()).byteLength).toBe(3)

    const unknown = await serveStoredFile(requestFor("/datei/2"), "2", "other")
    expect(unknown.status).toBeGreaterThanOrEqual(300)
    expect(unknown.headers.get("location")).toBe("https://example.test/")
  })

  it("downloads a SEPA file", async () => {
    login({ ...writer, members_access: "none", role_label: "Beisitz" })
    const deniedSepa = await sepaGet(requestFor("/mitglieder/sepa"))
    expect(deniedSepa.status).toBeGreaterThanOrEqual(300)

    login({ ...writer, members_access: "read", role_label: "Beisitz", can_write: false, is_treasurer: false })
    const readerSepa = await sepaGet(requestFor("/mitglieder/sepa"))
    expect(readerSepa.status).toBeGreaterThanOrEqual(300)

    login({ ...writer, members_access: "read", role_label: "Beisitz", can_write: false })
    const waitingNotice = await sepaGet(requestFor("/mitglieder/sepa"))
    expect(waitingNotice.status).toBeGreaterThanOrEqual(300)
    expect(waitingNotice.headers.get("location")).toContain("hinweis=vorankuendigung")
    state.debitNotice = true
    state.records = [
      memberRow({ accountHolder: "Ada Aktiv", familyName: "Aktiv", givenName: "Ada" }),
      memberRow({ accountHolder: "Bea Offen", familyName: "Offen", givenName: "Bea", email: "bea@example.de" }, { id: 2, confirmed_at: null }),
      { ...memberRow({ accountHolder: "Cleo Weg", familyName: "Weg", givenName: "Cleo", email: "cleo@example.de" }, { id: 3 }), deleted_at: "2024-06-01" },
    ]
    state.joinRequest = {
      id: 7,
      payload: encryptMember({
        accountHolder: "Clara Quante",
        email: "clara@example.de",
        iban: "DE89370400440532013000",
        contributionCents: 2500,
        memberNumber: "9",
      }),
    }
    const sepa = await sepaGet(requestFor("/mitglieder/sepa"))
    expect(sepa.headers.get("Content-Type")).toContain("windows-1252")
    expect(sepa.headers.get("Content-Disposition")).toContain(`SEPA-Einzug-${currentYear()}.csv`)
    const sepaText = Buffer.from(await sepa.arrayBuffer()).toString("latin1")
    expect(sepaText).toContain("Ada Aktiv")
    expect(sepaText).not.toContain("Bea Offen")
    expect(sepaText).not.toContain("Cleo Weg")
    expect(sepaText).not.toContain("Clara Quante")
  })

  it("lädt den Mandatsnachweis als PDF", async () => {
    const guest = await mandateGet(requestFor("/mitglieder/mandat/4"), { params: params({ id: "4" }) })
    expect(guest.status).toBeGreaterThanOrEqual(300)
    expect(guest.headers.get("location")).toBe("https://example.test/mitglieder")

    login({ ...writer, members_access: "read", role_label: "Beisitz", can_write: false, is_treasurer: false })
    const denied = await mandateGet(requestFor("/mitglieder/mandat/4"), { params: params({ id: "4" }) })
    expect(denied.status).toBeGreaterThanOrEqual(300)

    login()
    const missingId = await mandateGet(requestFor("/mitglieder/mandat/0"), { params: params({ id: "0" }) })
    expect(missingId.status).toBe(404)
    const badId = await mandateGet(requestFor("/mitglieder/mandat/x"), { params: params({ id: "x" }) })
    expect(badId.status).toBe(404)
    const absent = await mandateGet(requestFor("/mitglieder/mandat/4"), { params: params({ id: "4" }) })
    expect(absent.status).toBe(404)

    state.member = memberRow({ accountHolder: "Ada Beispiel" })
    const withoutMandate = await mandateGet(requestFor("/mitglieder/mandat/4"), { params: params({ id: "4" }) })
    expect(withoutMandate.status).toBe(404)

    state.member = memberRow({
      accountHolder: "Ada Beispiel",
      givenName: "Ada",
      familyName: "Beispiel",
      email: "ada@example.de",
      memberNumber: "7",
      joinedOn: "2026-12-18",
      mandateAcceptedAt: "2026-12-18T15:55:00.000Z",
      mandateText: "Ich ermächtige den Schulverein, den Beitrag einzuziehen.",
    })
    const file = await mandateGet(requestFor("/mitglieder/mandat/4"), { params: params({ id: "4" }) })
    expect(file.headers.get("Content-Type")).toBe("application/pdf")
    expect(file.headers.get("Content-Disposition")).toContain('filename="mandat.pdf"')
    expect(file.headers.get("Cache-Control")).toBe("no-store")
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
    const doc = await pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      isEvalSupported: false,
      useWorkerFetch: false,
    }).promise
    const page = await doc.getPage(1)
    const content = await page.getTextContent()
    const text = content.items.map((item) => item.str).join(" ")
    expect(text).toContain("Ada Beispiel")
    expect(text).toContain("zahlungspflichtig bestellen")
    expect(text).toContain("7Schulverein")
  })

  it("zeigt das Foto der Beitrittserklärung", async () => {
    const guest = await mandatePhotoGet(requestFor("/mitglieder/mandat/4/foto"), { params: params({ id: "4" }) })
    expect(guest.status).toBeGreaterThanOrEqual(300)
    expect(guest.headers.get("location")).toBe("https://example.test/mitglieder")

    login({ ...writer, members_access: "read", role_label: "Beisitz", can_write: false, is_treasurer: false })
    const denied = await mandatePhotoGet(requestFor("/mitglieder/mandat/4/foto"), { params: params({ id: "4" }) })
    expect(denied.status).toBeGreaterThanOrEqual(300)

    login()
    expect((await mandatePhotoGet(requestFor("/mitglieder/mandat/0/foto"), { params: params({ id: "0" }) })).status).toBe(404)
    expect((await mandatePhotoGet(requestFor("/mitglieder/mandat/x/foto"), { params: params({ id: "x" }) })).status).toBe(404)
    expect((await mandatePhotoGet(requestFor("/mitglieder/mandat/4/foto"), { params: params({ id: "4" }) })).status).toBe(404)

    state.mandatePhoto = {
      file_name: "erklaerung.jpg",
      content_type: "image/jpeg",
      content: "kaputt",
    }
    expect((await mandatePhotoGet(requestFor("/mitglieder/mandat/4/foto"), { params: params({ id: "4" }) })).status).toBe(404)

    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00])
    state.mandatePhoto = {
      file_name: "erklaerung.jpg",
      content_type: "image/jpeg",
      content: encryptSecretBytes(jpeg),
    }
    const photo = await mandatePhotoGet(requestFor("/mitglieder/mandat/4/foto"), { params: params({ id: "4" }) })
    expect(photo.headers.get("Content-Type")).toBe("image/jpeg")
    expect(photo.headers.get("Content-Disposition")).toContain("inline")
    expect(Buffer.from(await photo.arrayBuffer())).toEqual(jpeg)

    state.mandatePhoto = {
      file_name: "erklaerung.jpg",
      content_type: "",
      content: encryptSecretBytes(jpeg),
    }
    const unnamed = await mandatePhotoGet(requestFor("/mitglieder/mandat/4/foto"), { params: params({ id: "4" }) })
    expect(unnamed.headers.get("Content-Type")).toBe("application/octet-stream")
  })

  it("lists changes without showing an iban", async () => {
    const guest = await redirected(() => ChangesPage())
    expect(guest.url).toBe("/")
    login({ ...writer, changes_access: "none" })
    expect((await redirected(() => ChangesPage())).url).toBe("/")
    login()
    await show(await ChangesPage())
    expect(screen.getByText("Hier werden alle Änderungen an Mitgliedern, Förderanträgen und Protokollen chronologisch aufgeführt.")).toBeTruthy()
    expect(screen.getByText("Bisher sind keine Änderungen verzeichnet.")).toBeTruthy()

    state.changes = [
      {
        id: 2,
        occurred_at: "2026-12-04T10:33:00.000Z",
        actor_name: "Ada",
        action: "mitglied_geaendert",
        detail: "«m:4»Ada Adler: IBAN geändert. DE89 3704 0044 0532 0130 00",
      },
      {
        id: 1,
        occurred_at: "2026-12-04T09:00:00.000Z",
        actor_name: "System",
        action: "antrag_angelegt",
        detail: "Neuer Förderantrag von Ada Ahl vom 04.12.26 über 25,00 € für Werkstatt.",
      },
    ]
    await show(await ChangesPage())
    expect(screen.getByText("Ada: Ada Adler: IBAN geändert.").closest(".list-group").className).toContain("small")
    expect(screen.getByText("Neuer Förderantrag von Ada Ahl vom 04.12.26 über 25,00 € für Werkstatt.")).toBeTruthy()
    expect(screen.queryByRole("link", { name: "Weitere Änderungen laden" })).toBeNull()
    expect(screen.queryByText(/Nutzer:|nicht erfasst/)).toBeNull()
    expect(screen.getByText(/11:33/)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/DE89|3704/)

    login({ ...writer, members_access: "none", role_label: "Beisitz" })
    await show(await ChangesPage())
    expect(screen.queryByText(/IBAN geändert/)).toBeNull()
    expect(screen.queryByText(/Nutzer:|nicht erfasst/)).toBeNull()
    expect(screen.getByText("Neuer Förderantrag von Ada Ahl vom 04.12.26 über 25,00 € für Werkstatt.")).toBeTruthy()

    login()
    state.changes = Array.from({ length: 11 }, (_, index) => ({
      id: index + 1,
      occurred_at: "2026-12-04T09:00:00.000Z",
      actor_name: "System",
      action: "antrag_angelegt",
      detail: `Neuer Förderantrag von Ada Ahl vom 04.12.26 über 25,00 € für Zweck ${index + 1}.`,
    }))
    await show(await ChangesPage({ searchParams: params({}) }))
    expect(document.querySelectorAll(".list-group-item")).toHaveLength(10)
    expect(screen.queryByText(/Zweck 1\./)).toBeNull()
    expect(screen.getByRole("link", { name: "Weitere Änderungen laden" }).getAttribute("href")).toBe("/aenderungen?anzahl=20")

    await show(await ChangesPage({ searchParams: params({ anzahl: "20" }) }))
    expect(document.querySelectorAll(".list-group-item")).toHaveLength(11)
    expect(screen.queryByRole("link", { name: "Weitere Änderungen laden" })).toBeNull()

    await show(await ChangesPage({ searchParams: params({ anzahl: ["20"] }) }))
    expect(document.querySelectorAll(".list-group-item")).toHaveLength(11)

    await show(await ChangesPage({ searchParams: params({ anzahl: "nein" }) }))
    expect(document.querySelectorAll(".list-group-item")).toHaveLength(10)
    expect(screen.getByRole("link", { name: "Weitere Änderungen laden" })).toBeTruthy()

    state.changes = Array.from({ length: 1001 }, (_, index) => ({
      id: index + 1,
      occurred_at: "2026-12-04T09:00:00.000Z",
      actor_name: "System",
      action: "antrag_angelegt",
      detail: `Neuer Förderantrag von Ada Ahl vom 04.12.26 über 25,00 € für Alt ${index + 1}.`,
    }))
    await show(await ChangesPage({ searchParams: params({ anzahl: "1000" }) }))
    expect(document.querySelectorAll(".list-group-item")).toHaveLength(1000)
    expect(screen.queryByRole("link", { name: "Weitere Änderungen laden" })).toBeNull()
  })

  it("lists application ids for a signed-in board user", async () => {
    const guest = await applicationsGet()
    expect(guest.status).toBe(401)
    expect(await guest.json()).toEqual({ ids: [], members: [] })
    login()
    state.ids = [{ id: 3 }, { id: 8 }]
    state.members = [{ id: 5 }]
    const response = await applicationsGet()
    expect(response.status).toBe(200)
    expect(response.headers.get("Cache-Control")).toBe("no-store")
    expect(await response.json()).toEqual({ ids: [3, 8], members: [5] })
    login({ ...writer, members_access: "none" })
    expect(await (await applicationsGet()).json()).toEqual({ ids: [3, 8], members: [] })
    login({ ...writer, applications_access: "none" })
    expect(await (await applicationsGet()).json()).toEqual({ ids: [], members: [5] })
  })
})
