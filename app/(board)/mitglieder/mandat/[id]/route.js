import { canExportSepa } from '../../../../../lib/access';
import { boardUser } from '../../../../../lib/auth';
import { buildMandatNachweisPdf } from '../../../../../lib/mandat-nachweis-pdf.js';
import { mandateProofDocument } from '../../../../../lib/mandat-nachweis.mjs';
import { getMember } from '../../../../../lib/members';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const user = await boardUser();
  if (!canExportSepa(user)) return Response.redirect(new URL('/mitglieder', request.url));
  const { id } = await context.params;
  const memberId = Number(id);
  const member = Number.isInteger(memberId) && memberId > 0 ? await getMember(memberId) : null;
  const proof = mandateProofDocument(member);
  if (!proof) return new Response(null, { status: 404 });
  const bytes = await buildMandatNachweisPdf(proof);
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="mandat.pdf"',
      'Cache-Control': 'no-store',
    },
  });
}
