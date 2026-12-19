import { describe, expect, it } from 'vitest';
import { BOARD_FLASH_COOKIE, BOARD_FLASH_HEADER } from '../lib/board-flash.ts';
import { proxy, config } from '../proxy.js';

function call({ pathname = '/', method = 'GET', cookie, flash, headers = {}, query = '' } = {}) {
  const jar = {
    sv_join: cookie,
    [BOARD_FLASH_COOKIE]: flash,
  };
  const request = {
    headers: new Headers(headers),
    nextUrl: new URL(`https://example.test${pathname}${query ? `?${query}` : ''}`),
    method,
    url: `https://example.test${pathname}`,
    cookies: {
      get(name) {
        const value = jar[name];
        if (value === undefined) return undefined;
        return { name, value };
      },
    },
  };
  return proxy(request);
}

function joinHeader(response) {
  return response.headers.get('x-middleware-request-x-join-page');
}

function flashHeader(response) {
  return response.headers.get(`x-middleware-request-${BOARD_FLASH_HEADER}`);
}

function flashCleared(response) {
  const setCookie = response.headers.getSetCookie?.() || [];
  const fallback = response.headers.get('set-cookie');
  const all = setCookie.length ? setCookie : fallback ? [fallback] : [];
  return all.some(
    (value) =>
      value.startsWith(`${BOARD_FLASH_COOKIE}=`) &&
      (value.includes('Max-Age=0') || value.includes('max-age=0'))
  );
}

describe('middleware', () => {
  it('publishes a matcher', () => {
    expect(Array.isArray(config.matcher)).toBe(true);
    expect(typeof config.matcher[0]).toBe('string');
    expect(config.matcher[0].length).toBeGreaterThan(0);
  });

  it('continues without a join cookie and strips a client join header', () => {
    const response = call({
      pathname: '/mitglieder',
      headers: {
        'x-join-page': '1',
        'x-join-form': '1',
        'x-join-lang': 'en',
        'x-vercel-ip-country': 'DE',
      },
    });
    expect(response.status).toBe(200);
    expect(joinHeader(response)).toBeNull();
    expect(response.headers.get('x-middleware-request-x-join-form')).toBeNull();
    expect(response.headers.get('x-middleware-request-x-join-lang')).toBeNull();
    expect(response.headers.get('location')).toBeNull();
  });

  it('treats an empty join cookie as no session', () => {
    const response = call({
      pathname: '/einnahmen',
      cookie: '',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
  });

  it('marks the join page and replaces a client join header', () => {
    const exact = call({
      pathname: '/beitritt',
      query: 'sprache=en',
      headers: { 'x-join-page': '0', 'x-join-form': '0' },
    });
    expect(exact.status).toBe(200);
    expect(joinHeader(exact)).toBe('1');
    expect(exact.headers.get('x-middleware-request-x-join-form')).toBe('1');
    expect(exact.headers.get('x-middleware-request-x-join-lang')).toBe('en');

    const nested = call({
      pathname: '/beitritt/bestaetigt',
      cookie: 'join-session',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(nested.status).toBe(200);
    expect(joinHeader(nested)).toBe('1');
    expect(nested.headers.get('x-middleware-request-x-join-form')).toBeNull();
  });

  it('allows a token-shaped path for a join session', () => {
    const response = call({
      pathname: `/${'a'.repeat(20)}`,
      cookie: 'join-session',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
    expect(joinHeader(response)).toBeNull();
  });

  it('redirects a join session away from reserved and other blocked paths', () => {
    const reserved = call({
      pathname: '/mitglieder',
      cookie: 'join-session',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(reserved.status).toBe(307);
    expect(reserved.headers.get('location')).toBe('https://example.test/beitritt');

    const head = call({
      pathname: '/api',
      method: 'HEAD',
      cookie: 'join-session',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(head.status).toBe(307);
    expect(head.headers.get('location')).toBe('https://example.test/beitritt');

    const root = call({
      pathname: '/',
      cookie: 'join-session',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(root.status).toBe(307);

    const nested = call({
      pathname: '/einnahmen/bericht',
      cookie: 'join-session',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(nested.status).toBe(307);

    const short = call({
      pathname: '/beitrittX',
      cookie: 'join-session',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(short.status).toBe(307);

    for (const pathname of [
      '/vorlagen',
      '/emails',
      '/statistik',
      '/einnahmen',
      '/kontoauszug',
      '/aenderungen',
      '/beleg',
      '/protokoll',
      '/protokolle',
      '/dokumente',
      '/anmelden',
    ]) {
      expect(
        call({ pathname, cookie: 'join-session', headers: { 'x-vercel-ip-country': 'DE' } }).status
      ).toBe(307);
    }
  });

  it('rewrites flyer downloads onto the counted route', () => {
    const german = call({
      pathname: '/Flyer_2026.pdf',
      query: 'v=4',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(german.status).toBe(200);
    expect(german.headers.get('x-middleware-rewrite')).toBe('https://example.test/beitritt/flyer');

    const english = call({
      pathname: '/join/flyer-en.pdf',
      cookie: 'join-session',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(english.status).toBe(200);
    expect(english.headers.get('x-middleware-rewrite')).toContain('/beitritt/flyer');
    expect(english.headers.get('x-middleware-request-x-join-flyer-lang')).toBe('en');
    expect(english.headers.get('location')).toBeNull();
    expect(config.matcher).toContain('/Flyer_2026.pdf');
    expect(config.matcher).toContain('/join/poster-de.pdf');

    const counted = call({
      pathname: '/beitritt/flyer',
      headers: { 'x-join-flyer-lang': 'en', 'x-vercel-ip-country': 'DE' },
    });
    expect(counted.status).toBe(200);
    expect(counted.headers.get('x-middleware-request-x-join-flyer-lang')).toBe('en');
  });

  it('sperrt die App ausserhalb von Deutschland und laesst die Hinweisseite zu', () => {
    const blockedFlyer = call({
      pathname: '/Flyer_2026.pdf',
      headers: { 'x-vercel-ip-country': 'US' },
    });
    expect(blockedFlyer.status).toBe(307);
    expect(blockedFlyer.headers.get('location')).toBe('https://example.test/beitritt');

    const blockedConfirm = call({
      pathname: '/beitritt/bestaetigen/abc',
      query: 'sprache=en',
      headers: { 'x-vercel-ip-country': 'TR' },
    });
    expect(blockedConfirm.status).toBe(307);
    expect(blockedConfirm.headers.get('location')).toBe('https://example.test/beitritt?sprache=en');

    const blockedPost = call({
      pathname: '/beitritt/plakat',
      method: 'POST',
      headers: { 'x-vercel-ip-country': 'US' },
    });
    expect(blockedPost.status).toBe(403);

    const page = call({
      pathname: '/beitritt',
      headers: { 'x-vercel-ip-country': 'US' },
    });
    expect(page.status).toBe(200);
    expect(page.headers.get('location')).toBeNull();

    const allowed = call({
      pathname: '/beitritt/plakat',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(allowed.status).toBe(200);

    const austria = call({
      pathname: '/beitritt/plakat',
      headers: { 'x-vercel-ip-country': 'AT' },
    });
    expect(austria.status).toBe(307);
    expect(austria.headers.get('location')).toBe('https://example.test/beitritt');

    const preview = call({
      pathname: '/beitritt/flyer',
      headers: { 'x-vercel-ip-country': 'US', 'user-agent': 'facebookexternalhit/1.1' },
    });
    expect(preview.status).toBe(200);

    const unknownFlyer = call({ pathname: '/Flyer_2026.pdf' });
    expect(unknownFlyer.status).toBe(307);
    expect(unknownFlyer.headers.get('location')).toBe('https://example.test/beitritt');

    const unknownPreview = call({
      pathname: '/beitritt/flyer',
      headers: { 'user-agent': 'facebookexternalhit/1.1' },
    });
    expect(unknownPreview.status).toBe(200);

    const board = call({ pathname: '/', headers: { 'x-vercel-ip-country': 'US' } });
    expect(board.status).toBe(307);
    expect(board.headers.get('location')).toBe('https://example.test/beitritt');

    const homePreview = call({
      pathname: '/',
      headers: { 'x-vercel-ip-country': 'US', 'user-agent': 'facebookexternalhit/1.1' },
    });
    expect(homePreview.status).toBe(200);

    const version = call({ pathname: '/api/version', headers: { 'x-vercel-ip-country': 'US' } });
    expect(version.status).toBe(200);
    const maintenance = call({
      pathname: '/api/cron/maintenance',
      headers: { 'x-vercel-ip-country': 'US' },
    });
    expect(maintenance.status).toBe(200);
    const mail = call({ pathname: '/api/mail', headers: { 'x-vercel-ip-country': 'US' } });
    expect(mail.status).toBe(200);
    const inbox = call({ pathname: '/api/posteingang', headers: { 'x-vercel-ip-country': 'US' } });
    expect(inbox.status).toBe(200);
    const health = call({ pathname: '/api/health', headers: { 'x-vercel-ip-country': 'US' } });
    expect(health.status).toBe(307);
  });

  it('lets a join session read the app version', () => {
    const response = call({ pathname: '/api/version', cookie: 'join-session' });
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
  });

  it('rejects blocked non-GET requests from a join session', () => {
    const post = call({
      pathname: '/mitglieder',
      method: 'POST',
      cookie: 'join-session',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(post.status).toBe(403);
    expect(post.headers.get('location')).toBeNull();

    const put = call({
      pathname: '/',
      method: 'PUT',
      cookie: 'join-session',
      headers: { 'x-vercel-ip-country': 'DE' },
    });
    expect(put.status).toBe(403);
  });

  it('promotes the board flash cookie to a request header and clears it', () => {
    const response = call({
      pathname: '/vorlagen',
      flash: 'gespeichert',
      headers: { [BOARD_FLASH_HEADER]: 'spoofed', 'x-vercel-ip-country': 'DE' },
    });
    expect(response.status).toBe(200);
    expect(flashHeader(response)).toBe('gespeichert');
    expect(flashCleared(response)).toBe(true);
  });

  it('ignores a client flash header when no flash cookie is present', () => {
    const response = call({
      pathname: '/vorlagen',
      headers: { [BOARD_FLASH_HEADER]: 'spoofed', 'x-vercel-ip-country': 'DE' },
    });
    expect(response.status).toBe(200);
    expect(flashHeader(response)).toBeNull();
    expect(flashCleared(response)).toBe(false);
  });
});
