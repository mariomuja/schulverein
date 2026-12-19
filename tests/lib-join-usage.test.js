import { beforeEach, describe, expect, it } from 'vitest';
import { resetAppState } from './helpers.js';
import {
  joinUsageCountry,
  joinUsageCountryLabel,
  joinUsageDay,
  joinUsageIgnored,
  joinUsageLanguageLabel,
  joinUsageShift,
  listJoinUsage,
  purgeOldJoinUsage,
  recordJoinUsage,
  summarizeJoinUsage,
} from '../lib/join-usage.mjs';
import {
  joinUsagePageKey,
  joinUsagePrefetch,
  joinUsageSeenKey,
  joinUsageShouldCountPage,
  joinUsageViewCookieOptions,
} from '../lib/join-usage-view.mjs';

beforeEach(() => {
  resetAppState();
});

function headers(values) {
  return {
    get(name) {
      return values[name] ?? null;
    },
  };
}

describe('join usage', () => {
  it('zählt ohne IP und fasst die Tage zusammen', async () => {
    expect(joinUsageDay(new Date('2026-12-19T23:30:00Z'))).toBe('2026-12-20');
    expect(joinUsageShift('2026-03-01', -1)).toBe('2026-02-28');
    expect(joinUsageCountry(' de ')).toBe('DE');
    expect(joinUsageCountry()).toBe('unbekannt');
    expect(joinUsageCountry(null)).toBe('unbekannt');
    expect(joinUsageCountry('')).toBe('unbekannt');
    expect(joinUsageCountryLabel('DE')).toBe('Deutschland');
    expect(joinUsageCountryLabel('unbekannt')).toBe('Unbekannt');
    expect(joinUsageCountryLabel('1')).toBe('1');
    expect(joinUsageLanguageLabel('de')).toBe('Deutsch');
    expect(joinUsageLanguageLabel('xx')).toBe('xx');
    expect(joinUsageIgnored('facebookexternalhit/1.1')).toBe(true);
    expect(joinUsageIgnored()).toBe(false);
    expect(joinUsageIgnored(null)).toBe(false);
    expect(joinUsageIgnored('Mozilla/5.0')).toBe(false);

    expect(
      await recordJoinUsage({
        kind: 'seite',
        language: 'en',
        headerList: headers({ 'user-agent': 'Mozilla/5.0', 'x-vercel-ip-country': 'de' }),
      })
    ).toBe(true);
    const insert = globalThis.__pg.query.mock.calls.find((call) =>
      String(call[0]).includes('INSERT INTO join_usage')
    );
    expect(insert[1].slice(1)).toEqual(['seite', 'en', 'DE']);

    expect(await recordJoinUsage({ kind: 'seite', language: 'de' })).toBe(true);
    expect(
      await recordJoinUsage({
        kind: 'mail',
        language: 'de',
        headerList: headers({ 'user-agent': 'Mozilla/5.0' }),
      })
    ).toBe(false);
    expect(
      await recordJoinUsage({
        kind: 'flyer',
        language: 'de',
        headerList: headers({ 'user-agent': 'Googlebot' }),
      })
    ).toBe(false);

    globalThis.__pg.query.mockRejectedValueOnce(new Error('db'));
    expect(
      await recordJoinUsage({
        kind: 'plakat',
        language: 'de',
        headerList: headers({ 'user-agent': 'Mozilla/5.0' }),
      })
    ).toBe(false);

    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [{ day: '2026-12-19', kind: 'seite', language: 'de', country: 'DE', hits: 2 }],
    });
    expect(await listJoinUsage('2026-12-19')).toHaveLength(1);

    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 3 });
    expect(await purgeOldJoinUsage('2026-12-19')).toBe(3);
    globalThis.__pg.query.mockResolvedValueOnce({});
    expect(await purgeOldJoinUsage('2026-12-19')).toBe(0);

    const summary = summarizeJoinUsage(
      [
        { day: '2026-12-19', kind: 'seite', language: 'de', country: 'DE', hits: 4 },
        { day: '2026-12-19', kind: 'seite', language: 'en', country: 'AT', hits: 1 },
        { day: '2026-12-10', kind: 'seite', language: 'de', country: 'DE', hits: 2 },
        { day: '2026-11-01', kind: 'plakat', language: 'de', country: 'DE', hits: 3 },
        { day: '2026-12-19', kind: 'flyer', language: 'en', country: 'unbekannt', hits: 5 },
        { day: '2026-12-18', kind: 'flyer', language: 'de', country: 'DE', hits: 1 },
        { day: '2025-01-01', kind: 'seite', language: 'de', country: 'DE', hits: 9 },
        { day: '2026-12-21', kind: 'seite', language: 'de', country: 'DE', hits: 9 },
        { day: 'kaputt', kind: 'seite', language: 'de', country: 'DE', hits: 1 },
        { day: '2026-12-19', kind: 'seite', language: 'de', country: 'DE', hits: 0 },
        { day: '2026-12-19', kind: 'sonst', language: 'fr', country: 'FR', hits: 2 },
        { kind: 'seite', language: 'tr', country: 'TR', hits: 1 },
        { day: '2026-12-19', language: 'tr', country: 'TR', hits: 1 },
        { day: '2026-12-19', kind: 'seite', language: 'es', country: 'ES', hits: 1 },
        { day: '2026-12-19', kind: 'seite', language: 'fr', country: 'FR', hits: 1 },
        { day: '2026-12-19', kind: 'plakat', language: 'es', country: 'ES', hits: 2 },
        { day: '2026-12-19', kind: 'flyer', language: 'fr', country: 'FR', hits: 2 },
        null,
      ],
      '2026-12-19'
    );
    expect(summary.periods[0]).toMatchObject({ label: 'Letzte 7 Tage', seite: 7, flyer: 8 });
    expect(summary.periods[1].seite).toBe(9);
    expect(summary.periods[2]).toMatchObject({ seite: 9, plakat: 5, flyer: 8 });
    expect(summary.languages.map((row) => row.id)).toEqual(['de', 'en', 'es', 'fr']);
    expect(summary.countries.map((row) => row.label)).toEqual([
      'Deutschland',
      'Frankreich',
      'Österreich',
      'Spanien',
    ]);
    expect(summary.downloads[0]).toMatchObject({ id: 'en', flyer: 5 });
    expect(summary.empty).toBe(false);
    expect(summarizeJoinUsage([], '2026-12-19').empty).toBe(true);
    expect(summarizeJoinUsage(null, '2026-12-19').empty).toBe(true);

    expect(joinUsagePageKey()).toBe('/beitritt');
    expect(joinUsagePageKey(null)).toBe('/beitritt');
    expect(joinUsagePageKey('?')).toBe('/beitritt');
    expect(joinUsagePageKey('?_rsc=abc')).toBe('/beitritt');
    expect(joinUsagePageKey('?sprache=en&_rsc=abc')).toBe('/beitritt?sprache=en');
    expect(joinUsagePageKey('sprache=de')).toBe('/beitritt?sprache=de');
    expect(joinUsagePageKey('?sprache=en&hinweis=gesendet')).toBe(
      '/beitritt?hinweis=gesendet&sprache=en'
    );
    expect(joinUsagePageKey('?a=z&a=a')).toBe('/beitritt?a=a&a=z');
    expect(joinUsagePrefetch(headers({ 'next-router-prefetch': '1' }))).toBe(true);
    expect(joinUsagePrefetch(headers({ 'next-router-segment-prefetch': '1' }))).toBe(true);
    expect(joinUsagePrefetch(headers({}))).toBe(false);
    expect(joinUsagePrefetch()).toBe(false);
    expect(joinUsagePrefetch({})).toBe(false);
    expect(joinUsagePrefetch({ get() {} })).toBe(false);
    expect(joinUsageShouldCountPage(headers({}), '', '/beitritt')).toBe(true);
    expect(joinUsageShouldCountPage()).toBe(true);
    expect(joinUsageShouldCountPage(headers({ rsc: '1' }))).toBe(false);
    expect(joinUsageShouldCountPage(headers({ rsc: '1' }), '/beitritt', '/beitritt')).toBe(false);
    expect(joinUsageShouldCountPage(headers({ rsc: '1' }), '/beitritt', '/beitritt?sprache=en')).toBe(
      true
    );
    expect(
      joinUsageShouldCountPage(headers({ rsc: '1', 'next-router-prefetch': '1' }), '', '/beitritt')
    ).toBe(false);
    expect(joinUsageSeenKey('%2Fbeitritt')).toBe('/beitritt');
    expect(joinUsageSeenKey('/beitritt')).toBe('/beitritt');
    expect(joinUsageSeenKey('%')).toBe('%');
    expect(joinUsageSeenKey()).toBe('');
    expect(joinUsageViewCookieOptions().path).toBe('/beitritt');
    expect(joinUsageViewCookieOptions().maxAge).toBe(30);
    expect(joinUsageViewCookieOptions().secure).toBe(false);
    const previousEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    expect(joinUsageViewCookieOptions().secure).toBe(true);
    process.env.NODE_ENV = previousEnv;
  });
});
