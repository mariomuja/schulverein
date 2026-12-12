import { query } from "./db.js"
import { ledgerPurposeLabel, openingLedgerBalanceCents } from "./ledger-view.mjs"

export async function listStatementFiles() {
  const { rows } = await query(
    `SELECT id, file_name AS name
     FROM statement_files
     ORDER BY uploaded_at, id`,
  )
  return rows
}

export async function readLedgerBalanceCents() {
  const { rows } = await query(`SELECT ledger_balance_cents FROM settings WHERE id = 1`)
  const cents = Number(rows[0]?.ledger_balance_cents)
  return Number.isFinite(cents) ? cents : openingLedgerBalanceCents
}

export async function readLedgerAccountBalances() {
  const { rows } = await query(
    `SELECT account_number, balance_cents
     FROM ledger_account_balances`,
  )
  const byAccount = new Map(rows.map((row) => [String(row.account_number), Number(row.balance_cents)]))
  return {
    currentCents: byAccount.get("31838740"),
    termingeld6Cents: byAccount.get("3031838740"),
    termingeld3Cents: byAccount.get("3031838741"),
  }
}

export async function listLedgerEntries() {
  const { rows } = await query(
    `SELECT id, kind, booked_on::text AS booked_on, purpose, amount_cents, account_number
     FROM ledger_entries
     ORDER BY booked_on DESC, id DESC`,
  )
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind === "income" ? "income" : "expense",
    bookedOn: String(row.booked_on).slice(0, 10),
    purpose: ledgerPurposeLabel(row.purpose),
    amountCents: Number(row.amount_cents),
    accountNumber: String(row.account_number ?? ""),
  }))
}
