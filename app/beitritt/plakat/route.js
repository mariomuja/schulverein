import { readFile } from 'fs/promises';
import path from 'path';
import { joinCopy, joinLanguage } from '../../../lib/join-i18n.mjs';
import { joinAccessAllowed, sepaOnlyMessage } from '../../../lib/join-sepa-access.mjs';
import { recordJoinUsage } from '../../../lib/join-usage.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const lang = joinLanguage(new URL(request.url).searchParams.get('sprache'));
  if (!joinAccessAllowed(request.headers)) {
    return new Response(sepaOnlyMessage(joinCopy(lang).sepaOnly, lang), {
      status: 403,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'private, no-store',
      },
    });
  }
  const filename = lang === 'de' ? 'werde-mitglied.pdf' : `werde-mitglied-${lang}.pdf`;
  // Serve committed static posters. Dynamic canvas rendering needs vendored fonts that
  // are easy to drop from the Vercel serverless trace (blank text, QR+URL only).
  const pdf = await readFile(path.join(process.cwd(), 'public', 'join', `poster-${lang}.pdf`));
  await recordJoinUsage({ kind: 'plakat', language: lang, headerList: request.headers });
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
