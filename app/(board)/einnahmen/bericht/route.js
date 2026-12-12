import { canReadLedger } from "../../../../lib/access"
import { boardUser } from "../../../../lib/auth"
import { listLedgerEntries, readLedgerBalanceCents } from "../../../../lib/ledger.mjs"
import { buildLedgerPdf } from "../../../../lib/ledger-pdf.js"

export const dynamic = "force-dynamic"

export async function GET(request) {
  const user = await boardUser()
  if (!user || !canReadLedger(user)) return Response.redirect(new URL("/", request.url))
  const entries = await listLedgerEntries()
  const pdf = await buildLedgerPdf(entries, await readLedgerBalanceCents())
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="Einnahmen-und-Ausgaben.pdf"',
      "Cache-Control": "no-store",
    },
  })
}
