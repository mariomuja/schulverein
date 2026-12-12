export function ledgerDateLabel(isoDate) {
  const [year, month, day] = String(isoDate ?? "").split("T")[0].split("-")
  if (!year || !month || !day) return ""
  return `${day}.${month}.${year}`
}

export function ledgerMatches(entry, query) {
  const needle = String(query ?? "").trim().toLocaleLowerCase("de")
  if (!needle) return true
  const haystack = `${ledgerDateLabel(entry.bookedOn)} ${entry.purpose ?? ""}`.toLocaleLowerCase("de")
  return haystack.includes(needle)
}

export function sortLedgerEntries(entries, key, direction) {
  const factor = direction === "asc" ? 1 : -1
  return [...entries].sort((left, right) => {
    if (key === "purpose") {
      const compared = String(left.purpose ?? "").localeCompare(String(right.purpose ?? ""), "de", { sensitivity: "base" })
      if (compared !== 0) return compared * factor
    }
    if (left.bookedOn !== right.bookedOn) return left.bookedOn < right.bookedOn ? -factor : factor
    return (Number(left.id) - Number(right.id)) * factor
  })
}
