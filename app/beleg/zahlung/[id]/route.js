import { boardUser } from '../../../../lib/auth';
import { query } from '../../../../lib/db';
import { receiptDisposition } from '../../../../lib/receipts';
import { mayReadStoredFile } from '../../../../lib/stored-file';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const user = await boardUser();
  if (!mayReadStoredFile(user, 'payment_snippet')) {
    return Response.redirect(new URL('/', request.url));
  }

  const { id: idValue } = await context.params;
  const id = Number(idValue);
  if (!Number.isInteger(id) || id <= 0) return new Response(null, { status: 404 });

  const result = await query(`SELECT payment_snippet FROM applications WHERE id = $1`, [id]);
  const snippet = result.rows[0]?.payment_snippet;
  if (!snippet) return new Response(null, { status: 404 });

  return new Response(snippet, {
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': receiptDisposition('Bankverbindung.png'),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
