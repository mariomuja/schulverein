import { joinLanguages } from '../lib/join-i18n.mjs';
import { joinShareUrl } from '../lib/join-share.mjs';

export default function sitemap() {
  const languages = Object.fromEntries([
    ['x-default', joinShareUrl('de')],
    ...joinLanguages.map((language) => [language.id, joinShareUrl(language.id)]),
  ]);
  return joinLanguages.map((language) => ({
    url: joinShareUrl(language.id),
    changeFrequency: 'yearly',
    priority: language.id === 'de' ? 1 : 0.8,
    alternates: { languages },
  }));
}
