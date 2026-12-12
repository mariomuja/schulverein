import { canReadLedger } from "../../../../lib/access"
import { boardUser } from "../../../../lib/auth"
import { listLedgerEntries, readLedgerBalanceCents } from "../../../../lib/ledger.mjs"
import { buildLedgerPdf } from "../../../../lib/ledger-pdf.js"

export const dynamic = "force-dynamic"

export async function GET(request) {
  const user = await boardUser()
  if (!user || !canReadLedger(user)) return Response.redirect(new URL("/", request.url))
  const account = new URL(request.url).searchParams.get("konto") ?? ""
  const entries = (await listLedgerEntries()).filter((entry) => !/^\d{6,12}$/.test(account) || entry.accountNumber === account)
  const pdf = await buildLedgerPdf(entries, await readLedgerBalanceCents())
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="Einnahmen-und-Ausgaben.pdf"',
      "Cache-Control": "no-store",
    },
  })
}
