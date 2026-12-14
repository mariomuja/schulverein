import { joinLanguage } from '../../../lib/join-i18n.mjs';
import { joinPosterPdf } from '../../../lib/join-poster';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const lang = joinLanguage(new URL(request.url).searchParams.get('sprache'));
  const filename = lang === 'de' ? 'werde-mitglied.pdf' : `werde-mitglied-${lang}.pdf`;
  const pdf = await joinPosterPdf(lang);
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
