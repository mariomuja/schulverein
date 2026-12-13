import { canReadLedger } from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import { serveStoredFile } from '../../../lib/stored-file';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const user = await boardUser();
  if (!canReadLedger(user)) return Response.redirect(new URL('/', request.url));
  const { id } = await context.params;
  return serveStoredFile(request, id, 'statement_files');
}
