"use client"

import { useState } from "react"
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
  const [query, setQuery] = useState("")
  const [incomeSort, setIncomeSort] = useState({ key: "date", dir: "desc" })
  const [expenseSort, setExpenseSort] = useState({ key: "date", dir: "desc" })
  const visible = entries.filter((entry) => ledgerMatches(entry, query))
  const income = visible.filter((entry) => entry.kind === "income")
  const expenses = visible.filter((entry) => entry.kind === "expense")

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
