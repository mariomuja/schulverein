"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { importStatement } from "../app/(board)/einnahmen/actions"
import { alreadyImportedMessage } from "../lib/ledger-import.mjs"
import {
  ledgerAccountLabel,
  ledgerAmountLabel,
  ledgerDateLabel,
  ledgerMatches,
  ledgerPurposeLabel,
  ledgerSummaries,
  sortLedgerEntries,
} from "../lib/ledger-view.mjs"

const minDate = 80
const minAmount = 104
const minPurpose = 48

function toggleSort(sort, key) {
  if (sort.key === key) return { key, dir: sort.dir === "asc" ? "desc" : "asc" }
  return { key, dir: "asc" }
}

function SortHeading({ label, column, sort, onSort, edge = "", width }) {
  const active = sort.key === column
  const mark = active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"
  const direction = !active ? "nicht sortiert" : sort.dir === "asc" ? "aufsteigend" : "absteigend"
  const pad = edge === "date" ? "ps-1 pe-0" : edge === "amount" ? "ps-1 pe-1" : "ps-1 pe-1"
  const align = edge === "amount" ? "text-end" : "text-start"
  return (
    <th
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
      scope="col"
      className="p-0"
      style={width ? { width } : undefined}
    >
      <button
        type="button"
        className={`btn btn-link text-body text-decoration-none fw-semibold w-100 ${align} ${pad}`}
        style={{ minHeight: "44px", fontSize: "0.8125rem" }}
        onClick={() => onSort(column)}
      >
        {label} <span aria-hidden="true">{mark}</span>
        <span className="visually-hidden">{direction}. Zum Sortieren tippen.</span>
      </button>
    </th>
  )
}

function LedgerTable({ title, rows, sort, onSort }) {
  const [dateWidth, setDateWidth] = useState(90)
  const [amountWidth, setAmountWidth] = useState(112)

  function startResize(event, boundary) {
    if (event.button != null && event.button !== 0) return
    const wrap = event.currentTarget.closest(".table-resize-wrap")
    const table = wrap?.querySelector("table")
    const line = event.currentTarget
    if (!table) return
    event.preventDefault()
    event.stopPropagation()
    try {
      line.setPointerCapture(event.pointerId)
    } catch {
      // Manche Browser verweigern die Pointer-Capture für dieses Ereignis.
    }
    line.classList.add("is-active")
    document.body.classList.add("is-resizing-columns")
    const startX = event.clientX
    const startDate = dateWidth
    const startAmount = amountWidth
    const tableWidth = table.getBoundingClientRect().width || wrap.getBoundingClientRect().width || 358
    const pointerId = event.pointerId

    function clamp(nextDate, nextAmount) {
      let date = nextDate
      let amount = nextAmount
      if (date < minDate) date = minDate
      if (amount < minAmount) amount = minAmount
      const room = tableWidth - minPurpose
      if (date + amount > room) {
        if (boundary === 0) date = Math.max(minDate, room - amount)
        else amount = Math.max(minAmount, room - date)
      }
      setDateWidth(date)
      setAmountWidth(amount)
    }

    function onMove(moveEvent) {
      if (moveEvent.pointerId !== pointerId) return
      if (moveEvent.cancelable) moveEvent.preventDefault()
      const dx = moveEvent.clientX - startX
      if (boundary === 0) clamp(startDate + dx, startAmount)
      else clamp(startDate, startAmount - dx)
    }

    function onUp(upEvent) {
      if (upEvent.pointerId !== pointerId) return
      line.classList.remove("is-active")
      document.body.classList.remove("is-resizing-columns")
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
    }

    window.addEventListener("pointermove", onMove, { passive: false })
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
  }

  const sorted = sortLedgerEntries(rows, sort.key, sort.dir)
  return (
    <section className="mb-4">
      <h2 className="h5 mt-3">{title}</h2>
      <div className="table-resize-wrap">
        <table className="table table-sm table-striped bg-white mb-0 ledger-table" style={{ fontSize: "0.8125rem" }}>
          <colgroup>
            <col style={{ width: dateWidth }} />
            <col />
            <col style={{ width: amountWidth }} />
          </colgroup>
          <thead>
            <tr>
              <SortHeading label="Datum" column="date" sort={sort} onSort={onSort} edge="date" width={dateWidth} />
              <SortHeading label="Verwendungszweck" column="purpose" sort={sort} onSort={onSort} edge="purpose" />
              <SortHeading label="Betrag" column="amount" sort={sort} onSort={onSort} edge="amount" width={amountWidth} />
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={3} className="text-secondary">Keine passenden Buchungen.</td>
              </tr>
            ) : (
              sorted.map((entry) => (
                <tr key={entry.id}>
                  <td className="text-nowrap ledger-date">{ledgerDateLabel(entry.bookedOn)}</td>
                  <td className="text-break ledger-purpose">{ledgerPurposeLabel(entry.purpose)}</td>
                  <td className="text-nowrap text-end ledger-amount">{ledgerAmountLabel(entry.amountCents)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <span
          className="ledger-col-line"
          style={{ left: dateWidth - 22 }}
          role="separator"
          aria-orientation="vertical"
          aria-label="Spaltenbreite ändern"
          onPointerDown={(event) => startResize(event, 0)}
        />
        <span
          className="ledger-col-line"
          style={{ right: amountWidth - 22 }}
          role="separator"
          aria-orientation="vertical"
          aria-label="Spaltenbreite ändern"
          onPointerDown={(event) => startResize(event, 1)}
        />
      </div>
    </section>
  )
}

export default function LedgerPanel({ entries, summaries = ledgerSummaries, initialNotice = "" }) {
  const router = useRouter()
  const accounts = [...new Set(entries.map((entry) => entry.accountNumber).filter(Boolean))].sort((left, right) => left.localeCompare(right, "de", { numeric: true }))
  const accountKey = accounts.join("\n")
  const [account, setAccount] = useState(accounts[0] ?? "")
  const [query, setQuery] = useState("")
  const [incomeSort, setIncomeSort] = useState({ key: "date", dir: "desc" })
  const [expenseSort, setExpenseSort] = useState({ key: "date", dir: "desc" })
  const [message, setMessage] = useState("")
  const [notice, setNotice] = useState(initialNotice)
  const [pending, setPending] = useState(false)
  useEffect(() => {
    const list = accountKey ? accountKey.split("\n") : []
    if (account && list.includes(account)) return
    setAccount(list[0] ?? "")
  }, [account, accountKey])
  const visible = entries.filter((entry) => entry.accountNumber === account && ledgerMatches(entry, query))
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
      if (result?.duplicate) {
        setMessage(alreadyImportedMessage)
        setNotice("")
      } else if (result?.error) {
        setMessage(result.error)
        setNotice("")
      } else if (result?.added === 1) setMessage("1 Buchung ergänzt.")
      else if (result?.added) setMessage(`${result.added} Buchungen ergänzt.`)
      else setMessage("Keine neuen Buchungen.")
      if (!result?.duplicate && !result?.error) setNotice(result?.notice || "")
      if (result?.accountNumber) setAccount(result.accountNumber)
      router.refresh()
    } catch {
      setMessage("Der Kontoauszug konnte nicht gespeichert werden.")
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <label className="form-label" htmlFor="ledger-account">Kontonummer:</label>
      <select
        id="ledger-account"
        className="form-select mb-3"
        style={{ minHeight: "44px" }}
        value={account}
        onChange={(event) => setAccount(event.target.value)}
      >
        {accounts.map((number) => (
          <option key={number} value={number}>{ledgerAccountLabel(number)}</option>
        ))}
      </select>
      <label className="form-label" htmlFor="ledger-search">Suche</label>
      <input
        id="ledger-search"
        className="form-control mb-3"
        style={{ minHeight: "44px" }}
        type="search"
        value={query}
        autoComplete="off"
        placeholder="Datum, Verwendungszweck oder Betrag"
        onChange={(event) => setQuery(event.target.value)}
      />
      {summaries.map((line) => (
        <p className={line.startsWith("Termingeld 3") ? "mb-3" : "mb-1"} key={line}>{line}</p>
      ))}
      <div className="d-flex flex-column align-items-start gap-2 mb-3">
        <label
          className="btn btn-outline-primary d-inline-flex align-items-center justify-content-center px-3 mb-0"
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
        <a
          className="btn btn-outline-primary d-inline-flex align-items-center justify-content-center gap-2 px-3"
          style={{ fontSize: "0.875rem", minHeight: "44px" }}
          href={account ? `/einnahmen/bericht?konto=${encodeURIComponent(account)}` : "/einnahmen/bericht"}
        >
          <i className="bi bi-download" aria-hidden="true" />
          Bericht herunterladen
        </a>
      </div>
      {message ? <p className="small text-secondary" role="status">{message}</p> : null}
      {notice ? <div className="alert alert-warning" role="status">{notice}</div> : null}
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
