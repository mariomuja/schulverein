import { canReadLedger } from '../../../../lib/access';
import { boardUser } from '../../../../lib/auth';
import { listLedgerEntries, readLedgerAccountBalances } from '../../../../lib/ledger.mjs';
import { buildLedgerPdf } from '../../../../lib/ledger-pdf.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await boardUser();
  if (!user || !canReadLedger(user)) return Response.redirect(new URL('/', request.url));
  const pdf = await buildLedgerPdf(await listLedgerEntries(), await readLedgerAccountBalances());
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="Einnahmen-und-Ausgaben.pdf"',
      'Cache-Control': 'no-store',
    },
  });
}
