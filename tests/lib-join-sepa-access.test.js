import { describe, expect, it } from 'vitest';
import {
  joinAccessAllowed,
  joinAccessCountry,
  joinAccessPreview,
  joinLocationNoticeDe,
  joinLocationNoticeEn,
  joinLocationNoticeText,
} from '../lib/join-sepa-access.mjs';

function headers(values = {}) {
  return {
    get(name) {
      return values[name] ?? null;
    },
  };
}

describe('join germany access', () => {
  it('laesst nur Deutschland zu und sperrt unbekannte Aufrufe', () => {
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
    expect(joinAccessAllowed(headers({ 'x-vercel-ip-country': 'AT' }))).toBe(false);
    expect(joinAccessAllowed(headers({ 'x-vercel-ip-country': 'US' }))).toBe(false);
    expect(
      joinAccessAllowed(
        headers({ 'x-vercel-ip-country': 'US', 'user-agent': 'facebookexternalhit/1.1' })
      )
    ).toBe(true);
    expect(joinAccessAllowed(headers({ 'user-agent': 'facebookexternalhit/1.1' }))).toBe(true);
    expect(joinLocationNoticeDe).toBe(
      'Diese Seite ist für deinen Aufenthaltsort leider nicht verfügbar.'
    );
    expect(joinLocationNoticeEn).toBe(
      'This page is unfortunately not available for your location.'
    );
    expect(joinLocationNoticeText()).toBe(`${joinLocationNoticeDe}\n${joinLocationNoticeEn}`);
  });
});
