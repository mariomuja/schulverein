import Link from "next/link"
import { documentsHref } from "../lib/list-query"

export default function DocumentSort({ sort }) {
  const descending = sort === "desc"
  const label = descending
    ? "Name absteigend, Z zuerst. Auf aufsteigend umschalten."
    : "Name aufsteigend, A zuerst. Auf absteigend umschalten."

  return (
    <Link href={documentsHref({ sort: descending ? "asc" : "desc" })} className="date-sort" aria-label={label}>
      Name <span aria-hidden="true">{descending ? "↓" : "↑"}</span>
    </Link>
  )
}
