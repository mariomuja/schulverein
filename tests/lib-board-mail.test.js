import { beforeEach, describe, expect, it } from "vitest"
import {
  applicationVoterRoleKeys,
  boardNotifyRoleKeys,
  boardRoleMatchers,
  emailsForBoardRoles,
  roleLabelMatchesKeys,
} from "../lib/board-mail.mjs"
import { resetEmailColumnCache } from "../lib/user-columns.mjs"
import { resetAppState } from "./helpers.js"

beforeEach(() => {
  resetAppState()
  resetEmailColumnCache()
})

describe("board-mail roles", () => {
  it("matches named role keys against role_label", () => {
    expect(Object.keys(boardRoleMatchers)).toEqual(boardNotifyRoleKeys)
    expect(applicationVoterRoleKeys).toEqual(["vorsitz", "stellvertretung", "beisitz"])
    expect(roleLabelMatchesKeys("Vorsitzender", applicationVoterRoleKeys)).toBe(true)
    expect(roleLabelMatchesKeys("Kassenprüfung", applicationVoterRoleKeys)).toBe(false)
    expect(roleLabelMatchesKeys("Kassenprüfung", boardNotifyRoleKeys)).toBe(true)
    expect(roleLabelMatchesKeys("", applicationVoterRoleKeys)).toBe(false)
    expect(roleLabelMatchesKeys(null, applicationVoterRoleKeys)).toBe(false)
    expect(roleLabelMatchesKeys("Vorsitz", ["fehlt"])).toBe(false)
    expect(roleLabelMatchesKeys("Vorsitz", null)).toBe(false)
  })

  it("resolves emails for role keys without hard-coded addresses", async () => {
    expect(await emailsForBoardRoles([])).toEqual([])
    expect(await emailsForBoardRoles(null)).toEqual([])

    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("column_name = 'email'")) return { rows: [], rowCount: 0 }
      return { rows: [], rowCount: 0 }
    })
    expect(await emailsForBoardRoles(boardNotifyRoleKeys)).toEqual([])

    resetEmailColumnCache()
    globalThis.__pg.query.mockImplementation(async (text) => {
      if (String(text).includes("column_name = 'email'")) return { rows: [{ "?column?": 1 }], rowCount: 1 }
      if (String(text).includes("FROM users")) {
        return {
          rows: [
            { email: " vorsitz@example.de ", role_label: "Vorsitz" },
            { email: "kasse@example.de", role_label: "Kassenprüfung" },
            { email: "vorsitz@example.de", role_label: "Stellvertretung" },
            { email: "bad", role_label: "Beisitz" },
            { email: null, role_label: "Beisitz" },
            { email: "mitglieder@example.de", role_label: "Mitgliederverwaltung" },
          ],
        }
      }
      return { rows: [], rowCount: 0 }
    })
    expect(await emailsForBoardRoles(applicationVoterRoleKeys)).toEqual(["vorsitz@example.de"])
    expect(await emailsForBoardRoles(boardNotifyRoleKeys)).toEqual([
      "vorsitz@example.de",
      "kasse@example.de",
      "mitglieder@example.de",
    ])
  })
})
