import { joinShareOrigin } from '../lib/join-share.mjs';

const privatePaths = [
  '/beitritt/bestaetigen',
  '/beitritt/bestaetigt',
  '/mitglieder',
  '/einnahmen',
  '/dokumente',
  '/emails',
  '/statistik',
  '/vorlagen',
  '/aenderungen',
  '/backup',
  '/beleg',
  '/protokoll',
  '/protokolle',
  '/kontoauszug',
  '/anmelden',
  '/api/',
];

export default function robots() {
  return {
    rules: {
      userAgent: '*',
      allow: ['/beitritt', '/join/og-beitritt.jpg'],
      disallow: privatePaths,
    },
    sitemap: `${joinShareOrigin}/sitemap.xml`,
  };
}
