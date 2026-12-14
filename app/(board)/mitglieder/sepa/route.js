import { canExportSepa } from '../../../../lib/access';
import { boardUser } from '../../../../lib/auth';
import { findBicsByIbans } from '../../../../lib/banks.mjs';
import { encodeWindows1252, membersToSepaCsv } from '../../../../lib/csv';
import { debitNoticeSent } from '../../../../lib/debit-notice';
import { listMemberRecords } from '../../../../lib/members';
import { currentYear } from '../../../../lib/membership-stats';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await boardUser();
  if (!canExportSepa(user)) return Response.redirect(new URL('/statistik', request.url));
  if (!(await debitNoticeSent())) {
    return Response.redirect(new URL('/mitglieder?hinweis=vorankuendigung', request.url));
  }
  const year = currentYear();
  const members = await listMemberRecords();
  const bicByIban = await findBicsByIbans(members.map((member) => member.iban));
  const csv = encodeWindows1252(membersToSepaCsv(members, year, bicByIban));
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=windows-1252',
      'Content-Disposition': `attachment; filename="SEPA-Einzug-${year}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
