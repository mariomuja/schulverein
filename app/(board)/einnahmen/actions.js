"use server"

import { revalidatePath } from "next/cache"
import { canReadLedger } from "../../../lib/access"
import { boardUser } from "../../../lib/auth"
import { withTransaction } from "../../../lib/db"
import { isNavigationError } from "../../../lib/failure"
import { readStatementPdf } from "../../../lib/statement.mjs"

const maxBytes = 8 * 1024 * 1024

export async function importStatement(formData) {
  const user = await boardUser()
  if (!user || !canReadLedger(user)) return { error: "Dafür fehlt die Berechtigung." }
  const file = formData?.get?.("statement")
  if (!file || typeof file.arrayBuffer !== "function" || !file.size) {
    return { error: "Bitte eine PDF-Datei wählen." }
  }
  const name = String(file.name ?? "")
  const pdfName = name.toLowerCase().endsWith(".pdf")
  if (file.type && file.type !== "application/pdf" && !pdfName) {
    return { error: "Bitte eine PDF-Datei wählen." }
  }
  if (file.size > maxBytes) return { error: "Die Datei ist zu groß." }
  const parsed = await readStatementPdf(Buffer.from(await file.arrayBuffer()))
  if (!parsed.ok) return { error: "Die Datei entspricht nicht dem Format der bisherigen Kontoauszüge." }
  try {
    const added = await withTransaction(async (run) => {
      let count = 0
      for (const entry of parsed.entries) {
        const result = await run(
          `INSERT INTO ledger_entries (kind, booked_on, purpose, amount_cents, entry_key)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (entry_key) DO NOTHING`,
          [entry.kind, entry.bookedOn, entry.purpose, entry.amountCents, entry.entryKey],
        )
        count += result.rowCount ?? 0
      }
      return count
    })
    revalidatePath("/einnahmen")
    return { added }
  } catch (error) {
    if (isNavigationError(error)) throw error
    return { error: "Der Kontoauszug konnte nicht gespeichert werden." }
  }
}
