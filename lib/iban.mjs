// SEPA-Länder, die die VR Bank in Holstein eG (Filiale Norderstedt) per Lastschrift verarbeitet.
// Im EWR reicht die IBAN. Außerhalb des EWR braucht die Bank zusätzlich den BIC.
const sepaBodies = {
  AD: { body: /^\d{8}[A-Z0-9]{12}$/, eea: false },
  AL: { body: /^\d{8}[A-Z0-9]{16}$/, eea: false },
  AT: { body: /^\d{16}$/, eea: true },
  AX: { body: /^\d{14}$/, eea: true },
  BE: { body: /^\d{12}$/, eea: true },
  BG: { body: /^[A-Z]{4}\d{6}[A-Z0-9]{8}$/, eea: true },
  BL: { body: /^\d{10}[A-Z0-9]{11}\d{2}$/, eea: true },
  CH: { body: /^\d{5}[A-Z0-9]{12}$/, eea: false },
  CY: { body: /^\d{8}[A-Z0-9]{16}$/, eea: true },
  CZ: { body: /^\d{20}$/, eea: true },
  DE: { body: /^\d{18}$/, eea: true },
  DK: { body: /^\d{14}$/, eea: true },
  EE: { body: /^\d{16}$/, eea: true },
  ES: { body: /^\d{20}$/, eea: true },
  FI: { body: /^\d{14}$/, eea: true },
  FR: { body: /^\d{10}[A-Z0-9]{11}\d{2}$/, eea: true },
  GB: { body: /^[A-Z]{4}\d{14}$/, eea: false },
  GF: { body: /^\d{10}[A-Z0-9]{11}\d{2}$/, eea: true },
  GI: { body: /^[A-Z]{4}[A-Z0-9]{15}$/, eea: false },
  GP: { body: /^\d{10}[A-Z0-9]{11}\d{2}$/, eea: true },
  GR: { body: /^\d{7}[A-Z0-9]{16}$/, eea: true },
  HR: { body: /^\d{17}$/, eea: true },
  HU: { body: /^\d{24}$/, eea: true },
  IE: { body: /^[A-Z]{4}\d{14}$/, eea: true },
  IS: { body: /^\d{22}$/, eea: true },
  IT: { body: /^[A-Z]\d{10}[A-Z0-9]{12}$/, eea: true },
  LI: { body: /^\d{5}[A-Z0-9]{12}$/, eea: true },
  LT: { body: /^\d{16}$/, eea: true },
  LU: { body: /^\d{3}[A-Z0-9]{13}$/, eea: true },
  LV: { body: /^[A-Z]{4}[A-Z0-9]{13}$/, eea: true },
  MC: { body: /^\d{10}[A-Z0-9]{11}\d{2}$/, eea: false },
  MD: { body: /^[A-Z0-9]{20}$/, eea: false },
  ME: { body: /^\d{18}$/, eea: false },
  MF: { body: /^\d{10}[A-Z0-9]{11}\d{2}$/, eea: true },
  MK: { body: /^\d{3}[A-Z0-9]{10}\d{2}$/, eea: false },
  MQ: { body: /^\d{10}[A-Z0-9]{11}\d{2}$/, eea: true },
  MT: { body: /^[A-Z]{4}\d{5}[A-Z0-9]{18}$/, eea: true },
  NL: { body: /^[A-Z]{4}\d{10}$/, eea: true },
  NO: { body: /^\d{11}$/, eea: true },
  PL: { body: /^\d{24}$/, eea: true },
  PM: { body: /^\d{10}[A-Z0-9]{11}\d{2}$/, eea: true },
  PT: { body: /^\d{21}$/, eea: true },
  RE: { body: /^\d{10}[A-Z0-9]{11}\d{2}$/, eea: true },
  RO: { body: /^[A-Z]{4}[A-Z0-9]{16}$/, eea: true },
  RS: { body: /^\d{18}$/, eea: false },
  SE: { body: /^\d{20}$/, eea: true },
  SI: { body: /^\d{15}$/, eea: true },
  SK: { body: /^\d{20}$/, eea: true },
  SM: { body: /^[A-Z]\d{10}[A-Z0-9]{12}$/, eea: false },
  VA: { body: /^\d{18}$/, eea: false },
  YT: { body: /^\d{10}[A-Z0-9]{11}\d{2}$/, eea: true },
}

function checksumOk(iban) {
  const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`
  let remainder = 0
  for (const char of rearranged) {
    const digits = char >= "A" && char <= "Z" ? String(char.charCodeAt(0) - 55) : char
    for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97
  }
  return remainder === 1
}

export function cleanIban(value) {
  return String(value ?? "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
}

export function sepaIbanParts(value) {
  const iban = cleanIban(value)
  const country = iban.slice(0, 2)
  const spec = sepaBodies[country]
  if (!spec || !spec.body.test(iban.slice(4))) return null
  if (!checksumOk(iban)) return null
  return { iban, country, eea: spec.eea }
}

export function validSepaIban(value) {
  return Boolean(sepaIbanParts(value))
}

export function validGermanIban(value) {
  const parts = sepaIbanParts(value)
  return Boolean(parts && parts.country === "DE")
}

export function germanIbanParts(value) {
  const parts = sepaIbanParts(value)
  if (!parts || parts.country !== "DE") return null
  return {
    country: parts.country,
    bankCode: parts.iban.slice(4, 12),
  }
}

export function maskIban(value) {
  const iban = cleanIban(value)
  if (iban.length < 8) return ""
  return `${iban.slice(0, 4)} •••• ${iban.slice(-4)}`
}
