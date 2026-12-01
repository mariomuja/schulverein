export function splitListedName(value) {
  const text = String(value ?? "").trim().replace(/\s+/g, " ")
  const comma = text.indexOf(",")
  if (comma < 0) return null
  const familyName = text.slice(0, comma).trim().replace(/\s+/g, " ")
  const givenName = text.slice(comma + 1).trim().replace(/\s+/g, " ")
  if (!familyName || !givenName || familyName.length > 80 || givenName.length > 80) return null
  return { familyName, givenName }
}

export function splitAccountHolder(value) {
  const accountHolder = String(value ?? "").trim().replace(/\s+/g, " ")
  if (!accountHolder || accountHolder.length > 170) return null
  const comma = accountHolder.indexOf(",")
  if (comma >= 0) {
    const listed = splitListedName(accountHolder)
    if (!listed) return null
    return { ...listed, accountHolder }
  }
  const parts = accountHolder.split(" ").filter(Boolean)
  if (parts.length < 2) return null
  const familyName = parts[parts.length - 1]
  const givenName = parts.slice(0, -1).join(" ")
  if (familyName.length > 80 || givenName.length > 80) return null
  return { familyName, givenName, accountHolder }
}

export function listedName(familyName, givenName) {
  const family = String(familyName ?? "").trim()
  const given = String(givenName ?? "").trim()
  if (family && given) return `${family}, ${given}`
  return family || given
}

export function givenName(name) {
  const parts = String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length < 2) return parts.join(" ")
  return parts.slice(0, -1).join(" ")
}

export function hasGivenAndFamilyName(name) {
  const parts = String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  return parts.length >= 2
}
