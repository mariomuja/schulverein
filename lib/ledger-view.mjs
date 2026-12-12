import { formatEuro } from "./money.js"
import { cleanPurpose } from "./purpose.mjs"

export const ledgerSummaries = [
  "Aktueller Kontostand: 25.704,55 EUR",
  "Termingeld 6 Monate: 15.000 EUR",
  "Termingeld 3 Monate: 25.000 EUR",
]

export function ledgerDateLabel(isoDate) {
  const [year, month, day] = String(isoDate ?? "").split("T")[0].split("-")
  if (!year || !month || !day) return ""
  const shownYear = year === "2026" ? "26" : year
  return `${day}.${month}.${shownYear}`
}

function ledgerFullDateLabel(isoDate) {
  const [year, month, day] = String(isoDate ?? "").split("T")[0].split("-")
  if (!year || !month || !day) return ""
  return `${day}.${month}.${year}`
}

export function ledgerAmountLabel(cents) {
  const amount = Number(cents)
  if (!Number.isFinite(amount)) return ""
  return `${formatEuro(amount)} EUR`
}

export function ledgerPurposeLabel(purpose) {
  return cleanPurpose(purpose) || "Buchung"
}

export function ledgerMatches(entry, query) {
  const needle = String(query ?? "").trim().toLocaleLowerCase("de")
  if (!needle) return true
  const purpose = ledgerPurposeLabel(entry.purpose)
  const haystack = [
    ledgerDateLabel(entry.bookedOn),
    ledgerFullDateLabel(entry.bookedOn),
    purpose,
    ledgerAmountLabel(entry.amountCents),
  ].join(" ").toLocaleLowerCase("de")
  return haystack.includes(needle)
}

export function sortLedgerEntries(entries, key, direction) {
  const factor = direction === "asc" ? 1 : -1
  return [...entries].sort((left, right) => {
    if (key === "purpose") {
      const compared = ledgerPurposeLabel(left.purpose).localeCompare(ledgerPurposeLabel(right.purpose), "de", { sensitivity: "base" })
      if (compared !== 0) return compared * factor
    }
    if (key === "amount") {
      const compared = Number(left.amountCents) - Number(right.amountCents)
      if (Number.isFinite(compared) && compared !== 0) return compared * factor
    }
    if (left.bookedOn !== right.bookedOn) return left.bookedOn < right.bookedOn ? -factor : factor
    return (Number(left.id) - Number(right.id)) * factor
  })
}
