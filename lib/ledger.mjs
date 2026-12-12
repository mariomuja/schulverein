import { query } from "./db.js"

export async function listStatementFiles() {
  const { rows } = await query(
    `SELECT id, file_name AS name
     FROM statement_files
     ORDER BY uploaded_at, id`,
  )
  return rows
}

export async function listLedgerEntries() {
  const { rows } = await query(
    `SELECT id, kind, booked_on::text AS booked_on, purpose
     FROM ledger_entries
     ORDER BY booked_on DESC, id DESC`,
  )
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind === "income" ? "income" : "expense",
    bookedOn: String(row.booked_on).slice(0, 10),
    purpose: row.purpose,
  }))
}
