import { describe, expect, it } from "vitest"
import { applicationsChoice, formPositiveInt, limitArea, postedAreas } from "../lib/action-input.js"

function form(values, missing = []) {
  return {
    has(name) {
      return !missing.includes(name) && Object.prototype.hasOwnProperty.call(values, name)
    },
    get(name) {
      return values[name]
    },
  }
}

describe("action input", () => {
  it("limits area values and reads positive ids", () => {
    expect(limitArea("emailsAccess", "none")).toBe("none")
    expect(limitArea("emailsAccess", "write")).toBe("read")
    expect(limitArea("documentsAccess", "none")).toBe("none")
    expect(limitArea("documentsAccess", "write")).toBe("write")
    expect(limitArea("documentsAccess", "open")).toBe("read")
    expect(formPositiveInt("4")).toBe(4)
    expect(formPositiveInt(0)).toBeNull()
    expect(formPositiveInt(-2)).toBeNull()
    expect(formPositiveInt(1.5)).toBeNull()
    expect(formPositiveInt("x")).toBeNull()
    expect(formPositiveInt(null)).toBeNull()
  })

  it("reads posted areas and the applications choice", () => {
    const posted = postedAreas(
      form({
        documentsAccess: "write",
        changesAccess: "none",
        mailsAccess: "read",
        emailsAccess: "write",
        statsAccess: "read",
        ledgerAccess: "none",
      }),
    )
    expect(posted).toMatchObject({
      documentsAccess: "write",
      changesAccess: "none",
      emailsAccess: "read",
      ledgerAccess: "none",
    })
    expect(
      postedAreas(form({}, [
        "documentsAccess",
        "changesAccess",
        "mailsAccess",
        "emailsAccess",
        "statsAccess",
        "ledgerAccess",
      ]), { documentsAccess: "write", emailsAccess: "none" }),
    ).toMatchObject({ documentsAccess: "write", emailsAccess: "none", mailsAccess: "read" })
    expect(postedAreas(form({ documentsAccess: "open" }))).toBeNull()
    expect(applicationsChoice(form({ applicationsAccess: "none" }))).toBe("none")
    expect(applicationsChoice(form({ applicationsAccess: "read" }))).toBe("read")
    expect(applicationsChoice(form({ applicationsAccess: "write" }))).toBe("write")
    expect(applicationsChoice(form({ canWrite: "on" }))).toBe("write")
    expect(applicationsChoice(form({}))).toBe("read")
  })
})
