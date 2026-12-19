import { describe, expect, it } from 'vitest';
import {
  joinAccessAllowed,
  joinAccessCountry,
  joinAccessPreview,
  sepaAccessCountries,
  sepaCountryNames,
  sepaOnlyMessage,
} from '../lib/join-sepa-access.mjs';

function headers(values = {}) {
  return {
    get(name) {
      return values[name] ?? null;
    },
  };
}

describe('join sepa access', () => {
  it('kennt die SEPA-Länder und sperrt unbekannte Aufrufe', () => {
    expect(sepaAccessCountries.has('DE')).toBe(true);
    expect(sepaAccessCountries.has('GB')).toBe(true);
    expect(sepaAccessCountries.has('YT')).toBe(true);
    expect(sepaAccessCountries.has('US')).toBe(false);
    expect(sepaAccessCountries.has('TR')).toBe(false);
    expect(joinAccessCountry(' de ')).toBe('DE');
    expect(joinAccessCountry()).toBe('');
    expect(joinAccessCountry(null)).toBe('');
    expect(joinAccessCountry('USA')).toBe('');
    expect(joinAccessPreview('facebookexternalhit/1.1')).toBe(true);
    expect(joinAccessPreview()).toBe(false);
    expect(joinAccessPreview(null)).toBe(false);
    expect(joinAccessAllowed()).toBe(false);
    expect(joinAccessAllowed(null)).toBe(false);
    expect(joinAccessAllowed({})).toBe(false);
    expect(joinAccessAllowed(headers())).toBe(false);
    expect(joinAccessAllowed(headers({ 'x-vercel-ip-country': 'de' }))).toBe(true);
    expect(joinAccessAllowed(headers({ 'x-vercel-ip-country': 'US' }))).toBe(false);
    expect(
      joinAccessAllowed(
        headers({ 'x-vercel-ip-country': 'US', 'user-agent': 'facebookexternalhit/1.1' })
      )
    ).toBe(true);
    expect(joinAccessAllowed(headers({ 'user-agent': 'facebookexternalhit/1.1' }))).toBe(true);
    expect(sepaCountryNames()).toContain('Deutschland');
    expect(sepaCountryNames('')).toContain('Deutschland');
    expect(sepaCountryNames('en')).toContain('Germany');
    expect(sepaCountryNames('de')).toEqual([...sepaCountryNames('de')].sort((a, b) => a.localeCompare(b, 'de')));
    expect(sepaOnlyMessage('Satz.', 'de')).toMatch(/^Satz\. \(.*Deutschland.*\)$/);
    expect(sepaOnlyMessage('Satz.')).toContain('Deutschland');
  });
});
