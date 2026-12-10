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

export function boardHref({ sort = "desc", filter = "", hinweis = "", edit = "", anzahl = 0 } = {}) {
  const params = new URLSearchParams()
  if (sort === "asc") params.set("sort", "asc")
  if (cleanFilter(filter)) params.set("filter", cleanFilter(filter))
  if (hinweis) params.set("hinweis", hinweis)
  if (edit) params.set("edit", String(edit))
  const count = Number(anzahl)
  if (Number.isInteger(count) && count > 10) params.set("anzahl", String(count))
  const query = params.toString()
  return query ? `/?${query}` : "/"
}

export function closedLimit(value) {
  const count = Number(value)
  if (!Number.isInteger(count) || count < 10) return 10
  return Math.min(count, 1000)
}

export function limitClosed(applications, limit, { sort = "desc", filter = "" } = {}) {
  const visible = closedLimit(limit)
  const closed = applications.filter((application) => application.voting_closed)
  const keep = new Set(
    closed
      .slice()
      .sort((left, right) => {
        if (left.application_date !== right.application_date) {
          return left.application_date < right.application_date ? 1 : -1
        }
        return right.id - left.id
      })
      .slice(0, visible)
      .map((application) => application.id),
  )
  const next = closedLimit(visible + 10)
  return {
    applications: applications.filter((application) => !application.voting_closed || keep.has(application.id)),
    moreHref: closed.length > visible && next > visible ? boardHref({ sort, filter, anzahl: next }) : "",
  }
}
