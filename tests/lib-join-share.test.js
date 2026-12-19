import { describe, expect, it } from 'vitest';
import robots from '../app/robots.js';
import sitemap from '../app/sitemap.js';
import { joinLanguages } from '../lib/join-i18n.mjs';
import {
  joinOrganizationLd,
  joinShareImageAlt,
  joinShareMetadata,
  joinShareUrl,
} from '../lib/join-share.mjs';

describe('beitritt share', () => {
  it('liefert fuer jede Sprache Titel, Beschreibung und die kanonische Adresse', () => {
    expect(joinShareUrl(null)).toBe('https://schulverein.vercel.app/beitritt');
    expect(joinShareUrl(['en'])).toBe('https://schulverein.vercel.app/beitritt?sprache=en');
    for (const language of joinLanguages) {
      const metadata = joinShareMetadata(language.id);
      expect(metadata.title.length).toBeGreaterThan(0);
      expect(metadata.description.length).toBeGreaterThan(0);
      expect(metadata.robots).toEqual({ index: true, follow: true });
      expect(metadata.alternates.canonical).toBe(joinShareUrl(language.id));
      expect(metadata.alternates.languages['x-default']).toBe(
        'https://schulverein.vercel.app/beitritt'
      );
      expect(metadata.alternates.languages[language.id]).toBe(joinShareUrl(language.id));
      expect(metadata.openGraph.locale).toMatch(/_/);
      expect(metadata.openGraph.images[0]).toMatchObject({
        url: 'https://schulverein.vercel.app/join/og-beitritt.jpg',
        width: 1200,
        height: 630,
        alt: joinShareImageAlt,
        type: 'image/jpeg',
      });
      expect(metadata.twitter.card).toBe('summary_large_image');
      expect(metadata.twitter.images).toEqual([
        'https://schulverein.vercel.app/join/og-beitritt.jpg',
      ]);
      expect(metadata.other.google).toBe('notranslate');
    }
    expect(joinShareMetadata('xx').title).toBe('Werde Mitglied im Schulverein');
  });

  it('nennt den Verein und nur die oeffentlichen Beitrittsadressen', () => {
    const organization = joinOrganizationLd();
    expect(organization.name).toBe('Schulverein des Gymnasiums Heidberg e.V.');
    expect(organization.email).toBe('schulverein@gymnasium-heidberg.de');
    expect(organization.address.postalCode).toBe('22417');
    expect(organization.url).toBe('https://schulverein.vercel.app/beitritt');

    const rules = robots();
    expect(rules.rules.allow).toContain('/beitritt');
    expect(rules.rules.allow).toContain('/join/og-beitritt.jpg');
    expect(rules.rules.disallow).toContain('/beitritt/bestaetigen');
    expect(rules.rules.disallow).toContain('/mitglieder');
    expect(rules.sitemap).toBe('https://schulverein.vercel.app/sitemap.xml');

    const entries = sitemap();
    expect(entries).toHaveLength(joinLanguages.length);
    expect(entries[0].url).toBe('https://schulverein.vercel.app/beitritt');
    expect(entries[0].priority).toBe(1);
    expect(entries.find((entry) => entry.url.endsWith('sprache=en')).priority).toBe(0.8);
    expect(entries[0].alternates.languages.en).toBe(
      'https://schulverein.vercel.app/beitritt?sprache=en'
    );
  });
});
