import { canReadLedger } from '../../../../lib/access';
import { boardUser } from '../../../../lib/auth';
import {
  listApprovedApplicationYears,
  listApprovedApplicationsInYears,
  offeredLedgerYears,
  parseBerichtYears,
  resolveBerichtYears,
  unionBerichtYears,
  yearsWithLedgerBookings,
} from '../../../../lib/finanzamt-bericht.mjs';
import { buildFinanzamtBerichtPdf } from '../../../../lib/finanzamt-bericht-pdf.js';
import {
  listLedgerEntries,
  listStatementClosings,
  readLedgerAccountBalances,
} from '../../../../lib/ledger.mjs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request) {
  const user = await boardUser();
  if (!user || !canReadLedger(user)) return Response.redirect(new URL('/', request.url));

  const [entries, applicationYears] = await Promise.all([
    listLedgerEntries(),
    listApprovedApplicationYears(),
  ]);
  const available = offeredLedgerYears(
    unionBerichtYears(yearsWithLedgerBookings(entries), applicationYears)
  );
  const url = new URL(request.url);
  const requested = parseBerichtYears(url.searchParams);
  const years = resolveBerichtYears(requested, available);

  if (years.length === 0) {
    return Response.redirect(new URL('/einnahmen?hinweis=bericht-jahre', request.url));
  }

  const [applications, balances, statements] = await Promise.all([
    listApprovedApplicationsInYears(years),
    readLedgerAccountBalances(),
    listStatementClosings(),
  ]);
  const pdf = await buildFinanzamtBerichtPdf({
    years,
    entries,
    applications,
    balances,
    statements,
  });
  const stamp = years.join('-');
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="Freistellung-Bericht-${stamp}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
