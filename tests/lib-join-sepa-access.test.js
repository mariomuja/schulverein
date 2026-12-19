import { describe, expect, it } from 'vitest';
import {
  joinAccessAllowed,
  joinAccessCountry,
  joinAccessPreview,
  sepaAccessCountries,
} from '../lib/join-sepa-access.mjs';

function headers(values = {}) {
  return {
    get(name) {
      return values[name] ?? null;
    },
  };
}

describe('join sepa access', () => {
  it('kennt die SEPA-Länder und lässt unbekannte oder erlaubte Aufrufe zu', () => {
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
    expect(joinAccessAllowed()).toBe(true);
    expect(joinAccessAllowed(null)).toBe(true);
    expect(joinAccessAllowed({})).toBe(true);
    expect(joinAccessAllowed(headers())).toBe(true);
    expect(joinAccessAllowed(headers({ 'x-vercel-ip-country': 'de' }))).toBe(true);
    expect(joinAccessAllowed(headers({ 'x-vercel-ip-country': 'US' }))).toBe(false);
    expect(
      joinAccessAllowed(
        headers({ 'x-vercel-ip-country': 'US', 'user-agent': 'facebookexternalhit/1.1' })
      )
    ).toBe(true);
  });
});
