import { serveStoredFile } from '../../../lib/stored-file';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const { id } = await context.params;
  return serveStoredFile(request, id, 'meeting_protocols');
}
