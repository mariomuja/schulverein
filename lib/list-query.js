const filters = new Set(["offen", "abgeschlossen", "genehmigt"])

export function cleanFilter(value) {
  return filters.has(value) ? value : ""
}

export function documentSort(value) {
  const raw = Array.isArray(value) ? value[0] : value
  return raw === "desc" ? "desc" : "asc"
}

export function documentsHref({ sort = "asc", hinweis = "" } = {}) {
  const params = new URLSearchParams()
  if (documentSort(sort) === "desc") params.set("sort", "desc")
  if (hinweis) params.set("hinweis", hinweis)
  const query = params.toString()
  return query ? `/dokumente?${query}` : "/dokumente"
}

export function compareDocuments(left, right, sort) {
  const direction = sort === "desc" ? -1 : 1
  const byName = String(left.name ?? "").localeCompare(String(right.name ?? ""), "de", {
    sensitivity: "base",
    numeric: true,
  })
  if (byName !== 0) return byName * direction
  return (Number(left.id) - Number(right.id)) * direction
}

export function boardHref({ sort = "desc", filter = "", hinweis = "", edit = "" } = {}) {
  const params = new URLSearchParams()
  if (sort === "asc") params.set("sort", "asc")
  if (cleanFilter(filter)) params.set("filter", cleanFilter(filter))
  if (hinweis) params.set("hinweis", hinweis)
  if (edit) params.set("edit", String(edit))
  const query = params.toString()
  return query ? `/?${query}` : "/"
}
