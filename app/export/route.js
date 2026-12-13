import { canReadApplications } from '../../lib/access';
import { boardUser } from '../../lib/auth';
import { loadBoard } from '../../lib/board';
import { applicationsToCsv } from '../../lib/csv';
import { applicationsSince } from '../../lib/treasurer-pdf';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await boardUser();
  if (!user || !canReadApplications(user)) {
    return Response.redirect(new URL('/', request.url));
  }

  const url = new URL(request.url);
  const sort = url.searchParams.get('sort') === 'asc' ? 'asc' : 'desc';
  const data = await loadBoard(sort);
  const csv = applicationsToCsv({
    writers: data.writers,
    applications: applicationsSince(data.applications, url.searchParams.get('ab')),
  });
  const filename = 'Foerderantraege.csv';

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
