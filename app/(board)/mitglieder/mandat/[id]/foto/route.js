import { canExportSepa } from '../../../../../../lib/access';
import { boardUser } from '../../../../../../lib/auth';
import { readMandatePhoto } from '../../../../../../lib/member-mandate.mjs';
import { receiptDisposition } from '../../../../../../lib/receipts';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const user = await boardUser();
  if (!canExportSepa(user)) return Response.redirect(new URL('/mitglieder', request.url));
  const { id } = await context.params;
  const memberId = Number(id);
  if (!Number.isInteger(memberId) || memberId <= 0) return new Response(null, { status: 404 });
  let photo = null;
  try {
    photo = await readMandatePhoto(memberId);
  } catch {
    return new Response(null, { status: 404 });
  }
  if (!photo) return new Response(null, { status: 404 });
  return new Response(photo.bytes, {
    headers: {
      'Content-Type': photo.type || 'application/octet-stream',
      'Content-Disposition': receiptDisposition(photo.name).replace('attachment;', 'inline;'),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
