"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { importStatement } from "../app/(board)/einnahmen/actions"
import { ledgerDateLabel, ledgerMatches, sortLedgerEntries } from "../lib/ledger-view.mjs"

function toggleSort(sort, key) {
  if (sort.key === key) return { key, dir: sort.dir === "asc" ? "desc" : "asc" }
  return { key, dir: "asc" }
}

function SortHeading({ label, column, sort, onSort }) {
  const active = sort.key === column
  const mark = active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"
  const direction = !active ? "nicht sortiert" : sort.dir === "asc" ? "aufsteigend" : "absteigend"
  return (
    <th aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} scope="col" className="p-0">
      <button
        type="button"
        className="btn btn-link text-body text-decoration-none fw-semibold w-100 text-start px-2"
        style={{ minHeight: "44px" }}
        onClick={() => onSort(column)}
      >
        {label} <span aria-hidden="true">{mark}</span>
        <span className="visually-hidden">{direction}. Zum Sortieren tippen.</span>
      </button>
    </th>
  )
}

function LedgerTable({ title, rows, sort, onSort }) {
  const sorted = sortLedgerEntries(rows, sort.key, sort.dir)
  return (
    <section className="mb-4">
      <h2 className="h5 mt-3">{title}</h2>
      <table className="table table-sm table-striped bg-white mb-0 w-100">
        <colgroup>
          <col style={{ width: "8.5rem" }} />
          <col />
        </colgroup>
        <thead>
          <tr>
            <SortHeading label="Datum" column="date" sort={sort} onSort={onSort} />
            <SortHeading label="Verwendungszweck" column="purpose" sort={sort} onSort={onSort} />
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={2} className="text-secondary">Keine passenden Buchungen.</td>
            </tr>
          ) : (
            sorted.map((entry) => (
              <tr key={entry.id}>
                <td className="text-nowrap">{ledgerDateLabel(entry.bookedOn)}</td>
                <td className="text-break">{entry.purpose}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </section>
  )
}

export default function LedgerPanel({ entries }) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [incomeSort, setIncomeSort] = useState({ key: "date", dir: "desc" })
  const [expenseSort, setExpenseSort] = useState({ key: "date", dir: "desc" })
  const [message, setMessage] = useState("")
  const [pending, setPending] = useState(false)
  const visible = entries.filter((entry) => ledgerMatches(entry, query))
  const income = visible.filter((entry) => entry.kind === "income")
  const expenses = visible.filter((entry) => entry.kind === "expense")

  async function onFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    setPending(true)
    setMessage("Der Kontoauszug wird gelesen.")
    const data = new FormData()
    data.set("statement", file)
    try {
      const result = await importStatement(data)
      if (result?.error) setMessage(result.error)
      else if (result?.added === 1) setMessage("1 Buchung ergänzt.")
      else if (result?.added) setMessage(`${result.added} Buchungen ergänzt.`)
      else setMessage("Keine neuen Buchungen.")
      router.refresh()
    } catch {
      setMessage("Der Kontoauszug konnte nicht gespeichert werden.")
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <label className="form-label" htmlFor="ledger-search">Suche</label>
      <input
        id="ledger-search"
        className="form-control mb-3"
        style={{ minHeight: "44px" }}
        type="search"
        value={query}
        autoComplete="off"
        placeholder="Datum oder Verwendungszweck"
        onChange={(event) => setQuery(event.target.value)}
      />
      <p className="mb-1">Aktueller Kontostand: 25.704,55 EUR</p>
      <p className="mb-1">Termingeld 6 Monate: 15.000 EUR</p>
      <p className="mb-3">Termingeld 3 Monate: 25.000 EUR</p>
      <label
        className="btn btn-outline-primary d-inline-flex align-items-center justify-content-center px-3 mb-3"
        style={{ fontSize: "0.875rem", minHeight: "44px" }}
      >
        Kontoauszug importieren
        <input
          className="visually-hidden"
          type="file"
          accept="application/pdf,.pdf"
          disabled={pending}
          onChange={onFile}
        />
      </label>
      {message ? <p className="small text-secondary" role="status">{message}</p> : null}
      <LedgerTable
        title="Einnahmen"
        rows={income}
        sort={incomeSort}
        onSort={(column) => setIncomeSort((current) => toggleSort(current, column))}
      />
      <LedgerTable
        title="Ausgaben"
        rows={expenses}
        sort={expenseSort}
        onSort={(column) => setExpenseSort((current) => toggleSort(current, column))}
      />
    </>
  )
}
