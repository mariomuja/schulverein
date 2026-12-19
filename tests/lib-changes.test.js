import { beforeEach, describe, expect, it } from "vitest"
import { encryptMember } from "../lib/member-secret.js"
import {
  applicationCreatedText,
  applicationFieldChanges,
  changeLimit,
  changeText,
  presentChange,
  fullGermanDate,
  hideEmails,
  hideIbans,
  legacyMailConfirmation,
  listChanges,
  listTokenChanges,
  tokenChangeForName,
  mailConfirmationText,
  memberAtConfirmation,
  memberFieldChanges,
  membershipConfirmedText,
  visibleDetail,
} from "../lib/changes.js"
import { resetAppState } from "./helpers.js"

const iban = "DE89370400440532013000"
const spaced = "DE89 3704 0044 0532 0130 00"

beforeEach(() => {
  resetAppState()
})

describe("change text", () => {
  it("entfernt iban aus text und laesst andere angaben stehen", () => {
    expect(hideIbans(null)).toBe("")
    expect(hideIbans(`Zweck ${iban} Werkstatt`)).toBe("Zweck Werkstatt")
    expect(hideIbans(`Konto ${spaced}.`)).toBe("Konto.")
    expect(hideIbans("Gläubiger DE64ZZZ00000104062")).toContain("DE64ZZZ00000104062")
    expect(visibleDetail(`«m:4»Ada: IBAN geändert. ${spaced}`)).toBe("Ada: IBAN geändert.")
  })

  it("nennt eine geaenderte iban ohne den wert", () => {
    const before = {
      givenName: "Ada",
      familyName: "Ahl",
      contributionCents: 2500,
      iban,
      accountHolder: spaced,
    }
    const after = {
      givenName: "Ada",
      familyName: "Ahl",
      contributionCents: 3000,
      iban: "DE02120300000000202051",
      accountHolder: "Ada Ahl",
    }
    const lines = memberFieldChanges(before, after)
    const text = lines.join(" ")
    expect(text).toContain("Beitrag von „25,00 €“ auf „30,00 €“ geändert.")
    expect(text).toContain("IBAN geändert.")
    expect(text).not.toContain("DE89")
    expect(text).not.toContain("3704")
    expect(text).not.toContain("DE02")
    expect(text).toContain("Kontoinhaber")
  })

  it("nennt eine geaenderte e-mail ohne die adresse", () => {
    expect(hideEmails("Hinweis ada@example.de Werkstatt")).toBe("Hinweis Werkstatt")
    expect(visibleDetail("«m:4»Ada Zed: E-Mail von „ada@example.de“ auf „neu@example.de“ geändert."))
      .toBe("Ada Zed: E-Mail geändert.")
    expect(visibleDetail("Ada Zed: E-Mail auf „ada@example.de“ gesetzt."))
      .toBe("Ada Zed: E-Mail geändert.")
    expect(mailConfirmationText("Ada Zed")).toBe(
      "Ada Zed hat die Mitgliedschaft und das Lastschriftmandat per E-Mail bestätigt.",
    )
    const lines = memberFieldChanges(
      { givenName: "Ada", familyName: "Zed", email: "alt@example.de", accountHolder: "Ada Zed" },
      { givenName: "Ada", familyName: "Zed", email: "neu@example.de", accountHolder: "Ada Zed" },
    )
    expect(lines).toEqual(["Ada Zed: E-Mail geändert."])
    expect(lines.join(" ")).not.toContain("@")
    expect(changeText({
      action: "mitglied_geaendert",
      detail: "«m:4»Ada Zed: E-Mail von „alt@example.de“ auf „neu@example.de“ geändert.",
    })).toBe("Ada Zed: E-Mail geändert.")
  })

  it("beschreibt foerderantraege feldweise und ohne iban", () => {
    expect(applicationCreatedText({
      applicationDate: "2024-01-02",
      applicant: "Ada Ahl",
      purpose: `${iban} Werkstatt`,
      amountCents: 1050,
    })).toBe("Neuer Förderantrag von Ada Ahl vom 02.01.24 über 10,50 € für Werkstatt.")

    const lines = applicationFieldChanges(
      { applicationDate: "2024-01-02", applicant: "Ada Ahl", purpose: "Werkstatt", amountCents: 1000 },
      { applicationDate: "2024-02-03", applicant: "Ada Ahl", purpose: "Buecher", amountCents: 1000 },
    )
    expect(lines).toEqual([
      "Datum in Förderantrag geändert.",
      "Zweck in Förderantrag geändert.",
    ])
    expect(lines.join(" ")).not.toContain("Ada")
    expect(lines.join(" ")).not.toContain("Werkstatt")
    const replacedIban = applicationFieldChanges(
      { applicationDate: "2024-01-02", applicant: "Ada Ahl", purpose: `Hinweis ${iban}`, amountCents: 1000 },
      { applicationDate: "2024-01-02", applicant: "Ada Ahl", purpose: "Hinweis DE02120300000000202051", amountCents: 1000 },
    )
    expect(replacedIban).toEqual(["Zweck in Förderantrag geändert."])
    expect(replacedIban.join(" ")).not.toMatch(/DE89|DE02|3704/)
    expect(changeText({
      action: "antrag_geaendert",
      detail: "Förderantrag von unbekannt geändert: Antragsteller von „Ada Ahl“ auf „leer“ geändert.",
    })).toBe("Antragsteller in Förderantrag geändert.")
    expect(presentChange({
      id: 4,
      occurred_at: "2026-12-09T20:00:00.000Z",
      actor_name: "Mario",
      action: "antrag_geaendert",
      detail: "Förderantrag von unbekannt geändert: Antragsteller von „Ada Ahl“ auf „leer“ geändert.",
    }).text).toBe("Mario: Antragsteller in Förderantrag geändert.")
    expect(changeText({
      action: "antrag_geaendert",
      detail: "2024-01-02, Ada Ahl, 1050 Cent.",
    })).toContain("10,50 €")
    expect(fullGermanDate("2020-05-06")).toBe("06.05.2020")
    expect(fullGermanDate("gestern")).toBe("")
    expect(changeText({ action: "beleg_hinzugefuegt", detail: "beleg.pdf" })).toBe("Beleg „beleg.pdf“ hinzugefügt.")
    expect(changeText({ action: "protokoll_hinzugefuegt", detail: "Satzung.pdf" })).toBe("Satzung.pdf bei Dokumente hinzugefügt.")
    expect(changeText({ action: "protokoll_entfernt", detail: "Satzung.pdf" })).toBe("Satzung.pdf bei Dokumente entfernt.")
    expect(changeText({
      action: "protokoll_hinzugefuegt",
      detail: "Satzung.pdf bei Dokumente hinzugefügt.",
    })).toBe("Satzung.pdf bei Dokumente hinzugefügt.")
    expect(changeText({
      action: "antrag_angelegt",
      detail: `2024-01-02, Ada Ahl, 1050 Cent.`,
    })).toContain("10,50 €")
  })
})

describe("changeLimit", () => {
  it("starts at ten and stops at one thousand", () => {
    expect(changeLimit(undefined)).toBe(10)
    expect(changeLimit("nein")).toBe(10)
    expect(changeLimit(3)).toBe(10)
    expect(changeLimit(10.5)).toBe(10)
    expect(changeLimit(25)).toBe(25)
    expect(changeLimit(1000)).toBe(1000)
    expect(changeLimit(1001)).toBe(1000)
  })
})

describe("listTokenChanges", () => {
  it("zeigt tokenaenderungen und filtert auf einen namen", async () => {
    expect(tokenChangeForName("Neues Anmeldetoken für Mario erstellt.", "Mario")).toBe(true)
    expect(tokenChangeForName("Anmeldetoken für Ida deaktiviert.", "Mario")).toBe(false)
    expect(tokenChangeForName("Anmeldetoken für Mario erstellt.", "")).toBe(true)
    expect(tokenChangeForName(null, "Mario")).toBe(false)
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("tokenaenderungen")) {
        return {
          rows: [
            {
              id: 2,
              occurred_at: "2026-11-20T09:32:23.889Z",
              actor_name: "Mario",
              action: "token_erneuert",
              detail: "Neues Anmeldetoken für Mario erstellt.",
            },
            {
              id: 1,
              occurred_at: "2026-11-17T09:48:07.941Z",
              actor_name: "Mario",
              action: "token_deaktiviert",
              detail: "Anmeldetoken für Tokentest deaktiviert.",
            },
            {
              id: 3,
              occurred_at: "2026-11-16T09:00:00.000Z",
              actor_name: "Mario",
              action: "token_angelegt",
              detail: "",
            },
          ],
          rowCount: 3,
        }
      }
      return { rows: [], rowCount: 0 }
    })
    const all = await listTokenChanges()
    expect(all.map((row) => row.text)).toEqual([
      "Mario: Neues Anmeldetoken für Mario erstellt.",
      "Mario: Anmeldetoken für Tokentest deaktiviert.",
    ])
    const own = await listTokenChanges({ name: "Mario" })
    expect(own).toHaveLength(1)
    expect(own[0].text).toContain("für Mario")
  })
})

describe("listChanges", () => {
  it("blendet mitgliederzeilen ohne leserecht aus und zeigt keine iban", async () => {
    const rows = [
      {
        id: 2,
        occurred_at: "2026-12-04T10:33:00.000Z",
        actor_name: "Ada",
        action: "mitglied_geaendert",
        detail: `«m:4»Ada Ahl: IBAN geändert. ${spaced}`,
      },
      {
        id: 1,
        occurred_at: "2026-12-04T09:00:00.000Z",
        actor_name: "System",
        action: "antrag_angelegt",
        detail: "Neuer Förderantrag von Ada Ahl vom 04.12.26 über 25,00 € für Werkstatt.",
      },
      {
        id: 3,
        occurred_at: "2026-12-04T11:00:00.000Z",
        actor_name: "Ada",
        action: "stimme",
        detail: "Ja",
      },
      {
        id: 4,
        occurred_at: "2026-12-04T11:05:00.000Z",
        actor_name: "Ada",
        action: "abstimmung_abgeschlossen",
        detail: "Genehmigt.",
      },
    ]
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      const sql = String(text)
      if (sql.includes("aenderungen_bestand")) return { rows: [{ ready: 1 }], rowCount: 1 }
      if (sql.includes("aenderungsliste")) {
        const actions = params?.[0] ?? []
        const listed = rows.filter((row) => actions.includes(row.action))
        return { rows: listed, rowCount: listed.length }
      }
      return { rows: [], rowCount: 0 }
    })

    const visible = await listChanges({ includeMembers: true })
    expect(visible.map((entry) => entry.text).join(" ")).toContain("IBAN geändert")
    expect(visible.map((entry) => entry.text).join(" ")).not.toMatch(/DE89|3704/)
    expect(visible[0].when).toContain("11:33")
    expect(visible[0].when).toContain("Uhr")
    expect(visible[0].actor).toBe("Ada")
    expect(visible[0].text).toMatch(/^Ada: /)
    expect(visible[1].actor).toBe("")
    expect(visible[1].text).toContain("Förderantrag")
    expect(visible[1].text).not.toMatch(/^Ada: /)
    expect(visible.map((entry) => entry.text).join(" ")).not.toContain("nicht erfasst")
    expect(visible.map((entry) => entry.text).join(" ")).not.toMatch(/Stimme|Abstimmung|Genehmigt/)

    const applicationsOnly = await listChanges({ includeMembers: false })
    expect(applicationsOnly).toHaveLength(1)
    expect(applicationsOnly[0].action).toBeUndefined()
    expect(applicationsOnly[0].actor).toBe("")
    expect(applicationsOnly[0].text).toContain("Förderantrag")
  })

  it("setzt neue mitglieder auf das beitrittsdatum", async () => {
    const rows = [
      {
        id: 9,
        occurred_at: "2026-12-04T10:33:00.000Z",
        actor_name: "Max",
        action: "mitglied_angelegt",
        detail: "«m:8»Neues Mitglied: Ada Ahl.",
      },
      {
        id: 3,
        occurred_at: "2026-01-15T10:00:00.000Z",
        actor_name: "Max",
        action: "antrag_angelegt",
        detail: "Neuer Förderantrag von Bea Berg vom 15.01.26 über 25,00 € für Werkstatt.",
      },
    ]
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      const sql = String(text)
      if (sql.includes("aenderungen_bestand")) return { rows: [{ ready: 1 }], rowCount: 1 }
      if (sql.includes("mitglied-beitritt")) {
        return {
          rows: [{
            id: 8,
            payload: encryptMember({
              givenName: "Ada",
              familyName: "Ahl",
              joinedOn: "2020-05-06",
              iban,
            }),
          }],
          rowCount: 1,
        }
      }
      if (sql.includes("aenderungsliste")) {
        const actions = params?.[0] ?? []
        const listed = rows.filter((row) => actions.includes(row.action))
        return { rows: listed, rowCount: listed.length }
      }
      return { rows: [], rowCount: 0 }
    })

    const visible = await listChanges({ includeMembers: true })
    expect(visible.map((entry) => entry.text)).toEqual([
      "Max: Neuer Förderantrag von Bea Berg vom 15.01.26 über 25,00 € für Werkstatt.",
      "Max: Neues Mitglied: Ada Ahl.",
    ])
    expect(visible[1].when).toBe("06.05.2020")
    expect(visible[1].at).toBe("2020-05-06")
    expect(visible[1].when).not.toContain("Uhr")
    expect(JSON.stringify(visible)).not.toContain(iban)
  })

  it("zeigt importierte mitglieder ohne eintrittsdatum nicht am importdatum", async () => {
    const rows = [
      {
        id: 125,
        occurred_at: "2026-11-30T18:50:10.624Z",
        actor_name: "System",
        action: "mitglied_angelegt",
        detail: "«m:32»Neues Mitglied: Joao Ferreira.",
      },
      {
        id: 8,
        occurred_at: "2026-11-30T18:50:10.624Z",
        actor_name: "System",
        action: "mitglied_angelegt",
        detail: "«m:4»Neues Mitglied: Ada Ahl.",
      },
    ]
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      const sql = String(text)
      if (sql.includes("aenderungen_bestand")) return { rows: [{ ready: 1 }], rowCount: 1 }
      if (sql.includes("mitglied-beitritt")) {
        return {
          rows: [
            { id: 32, payload: encryptMember({ givenName: "Joao", familyName: "Ferreira" }), created_at: rows[0].occurred_at },
            { id: 4, payload: encryptMember({ givenName: "Ada", familyName: "Ahl", joinedOn: "2018-08-01" }), created_at: rows[1].occurred_at },
          ],
          rowCount: 2,
        }
      }
      if (sql.includes("aenderungsliste")) {
        const actions = params?.[0] ?? []
        const listed = rows.filter((row) => actions.includes(row.action))
        return { rows: listed, rowCount: listed.length }
      }
      return { rows: [], rowCount: 0 }
    })

    const visible = await listChanges({ includeMembers: true })
    expect(visible.map((entry) => entry.text)).toEqual(["Neues Mitglied: Ada Ahl."])
    expect(visible[0].when).toBe("01.08.2018")
    expect(visible.map((entry) => entry.text).join(" ")).not.toContain("Ferreira")
  })

  it("nennt bei der mailbestaetigung den namen des mitglieds", async () => {
    expect(membershipConfirmedText({ givenName: "Ada", familyName: "Zed" })).toBe(
      "Ada Zed hat die Mitgliedschaft und das Lastschriftmandat per E-Mail bestätigt.",
    )
    expect(mailConfirmationText("")).toBe(
      "Die Mitgliedschaft und das Lastschriftmandat wurden per E-Mail bestätigt.",
    )
    expect(memberAtConfirmation("2026-11-30T21:39:19.884Z", [
      { name: "Ada Zed", confirmedAt: "2026-11-30T21:39:19.900Z", createdAt: "2026-11-30T18:00:00.000Z" },
    ])).toBe("Ada Zed")
    expect(memberAtConfirmation("2026-11-30T21:39:19.884Z", [
      { name: "Bea Berg", confirmedAt: "2026-11-30T18:50:10.624Z" },
    ])).toBe("")

    const occurredAt = "2026-11-30T21:39:19.884Z"
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      const sql = String(text)
      if (sql.includes("aenderungen_bestand")) return { rows: [{ ready: 1 }], rowCount: 1 }
      if (sql.includes("mitglied-beitritt")) {
        return {
          rows: [{
            id: 9,
            payload: encryptMember({ givenName: "Ada", familyName: "Zed" }),
            created_at: occurredAt,
            confirmed_at: occurredAt,
          }],
          rowCount: 1,
        }
      }
      if (sql.includes("aenderungsliste")) {
        const actions = params?.[0] ?? []
        const listed = [{
          id: 74,
          occurred_at: occurredAt,
          actor_name: "Neues Mitglied",
          action: "beitritt",
          detail: legacyMailConfirmation,
        }].filter((row) => actions.includes(row.action))
        return { rows: listed, rowCount: listed.length }
      }
      return { rows: [], rowCount: 0 }
    })

    const visible = await listChanges({ includeMembers: true })
    expect(visible[0].text).toBe("Ada Zed hat die Mitgliedschaft und das Lastschriftmandat per E-Mail bestätigt.")
    expect(visible[0].text).not.toContain("Neues Mitglied")
    expect(visible[0].when).toContain("Uhr")
  })

  it("uebernimmt bestand ohne iban", async () => {
    const inserted = []
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      const sql = String(text)
      if (sql.includes("pg_advisory")) return { rows: [], rowCount: 0 }
      if (sql.includes("aenderungen_bestand") && sql.includes("SELECT")) return { rows: [], rowCount: 0 }
      if (sql.includes("FROM applications")) {
        return {
          rows: [{
            id: 3,
            created_at: "2024-01-02T10:00:00.000Z",
            application_date: "2024-01-02",
            applicant: "Ada Ahl",
            purpose: `${iban} Werkstatt`,
            amount_cents: 2500,
          }],
          rowCount: 1,
        }
      }
      if (sql.includes("FROM members")) {
        return {
          rows: [{
            id: 8,
            payload: encryptMember({
              givenName: "Ada",
              familyName: "Ahl",
              accountHolder: "Ada Ahl",
              iban,
            }),
            created_at: "2024-05-01T08:00:00.000Z",
            deleted_at: "2024-06-01T08:00:00.000Z",
            created_by: 2,
          }],
          rowCount: 1,
        }
      }
      if (sql.includes("FROM users")) return { rows: [{ id: 2, name: "Max" }], rowCount: 1 }
      if (sql.includes("action IN")) return { rows: [], rowCount: 0 }
      if (sql.includes("INSERT INTO audit_log")) {
        inserted.push(params)
        return { rows: [], rowCount: 1 }
      }
      if (sql.includes("aenderungsliste")) return { rows: [], rowCount: 0 }
      return { rows: [], rowCount: 0 }
    })

    await listChanges({ includeMembers: true })
    const stored = JSON.stringify(inserted)
    expect(stored).not.toContain(iban)
    expect(stored).not.toContain("3704")
    expect(stored).toContain("Neues Mitglied: Ada Ahl.")
    expect(stored).toContain("Mitglied Ada Ahl gelöscht.")
    expect(stored).toContain("für Werkstatt")
    expect(stored).toContain("«m:8»")
  })
})
