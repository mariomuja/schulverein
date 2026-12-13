import { canReadApplications } from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import { loadBoard } from '../../../lib/board';
import { buildTreasurerPdf } from '../../../lib/treasurer-pdf';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await boardUser();
  if (!user || !canReadApplications(user)) {
    return Response.redirect(new URL('/', request.url));
  }

  const data = await loadBoard('asc');
  const pdf = await buildTreasurerPdf(data, new URL(request.url).searchParams.get('ab'));

  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="Foerderantraege.pdf"',
      'Cache-Control': 'no-store',
    },
  });
}
