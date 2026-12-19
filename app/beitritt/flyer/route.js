import { readFile } from 'fs/promises';
import path from 'path';
import { joinCopy, joinLanguage } from '../../../lib/join-i18n.mjs';
import { joinAccessAllowed, sepaOnlyMessage } from '../../../lib/join-sepa-access.mjs';
import { recordJoinUsage } from '../../../lib/join-usage.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const lang = joinLanguage(
    request.headers.get('x-join-flyer-lang') || new URL(request.url).searchParams.get('sprache')
  );
  if (!joinAccessAllowed(request.headers)) {
    return new Response(sepaOnlyMessage(joinCopy(lang).sepaOnly, lang), {
      status: 403,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'private, no-store',
      },
    });
  }
  const file =
    lang === 'de'
      ? path.join(process.cwd(), 'public', 'Flyer_2026.pdf')
      : path.join(process.cwd(), 'public', 'join', `flyer-${lang}.pdf`);
  const filename = lang === 'de' ? 'flyer_2026.pdf' : `flyer-${lang}.pdf`;
  const pdf = await readFile(file);
  await recordJoinUsage({ kind: 'flyer', language: lang, headerList: request.headers });
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
