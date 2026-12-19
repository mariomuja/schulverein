import { NextResponse } from 'next/server';
import { joinAccessAllowed } from './lib/join-sepa-access.mjs';
import {
  joinUsagePageKey,
  joinUsagePrefetch,
  joinUsageViewCookie,
  joinUsageViewCookieOptions,
} from './lib/join-usage-view.mjs';

// Keep in sync with lib/board-flash.ts (do not import that module here — Edge must stay free of next/headers).
const BOARD_FLASH_COOKIE = 'sv_flash';
const BOARD_FLASH_HEADER = 'x-board-flash';

const reserved = new Set([
  'mitglieder',
  'vorlagen',
  'emails',
  'statistik',
  'aenderungen',
  'api',
  'beleg',
  'protokoll',
  'protokolle',
  'dokumente',
  'einnahmen',
  'kontoauszug',
  'anmelden',
  'beitritt',
]);

function flyerLanguage(pathname) {
  if (pathname === '/Flyer_2026.pdf') return 'de';
  const match = /^\/join\/flyer-([a-z]{2})\.pdf$/.exec(pathname);
  return match ? match[1] : '';
}

function loginTokenFromPath(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length !== 1 || reserved.has(parts[0])) return '';
  return /^[A-Za-z0-9_-]{20,128}$/.test(parts[0]) ? parts[0] : '';
}

function joinPathAllowed(pathname) {
  if (pathname === '/beitritt' || pathname.startsWith('/beitritt/')) return true;
  return Boolean(loginTokenFromPath(pathname));
}

function clearBoardFlashCookie(response) {
  response.cookies.set(BOARD_FLASH_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export function proxy(request) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete('x-join-page');
  requestHeaders.delete('x-join-form');
  requestHeaders.delete('x-join-lang');
  requestHeaders.delete('x-login-token');
  if (!request.nextUrl.pathname.startsWith('/beitritt/flyer')) {
    requestHeaders.delete('x-join-flyer-lang');
  }
  // Never trust a client-supplied flash header.
  requestHeaders.delete(BOARD_FLASH_HEADER);

  const flashRaw = request.cookies.get(BOARD_FLASH_COOKIE)?.value;
  const flash = flashRaw ? String(flashRaw).slice(0, 80) : '';
  if (flash) requestHeaders.set(BOARD_FLASH_HEADER, flash);

  const { pathname } = request.nextUrl;
  if (pathname === '/beitritt' || pathname.startsWith('/beitritt/')) {
    requestHeaders.set('x-join-page', '1');
    const lang = request.nextUrl.searchParams?.get('sprache');
    if (lang) requestHeaders.set('x-join-lang', lang);
  }
  if (pathname === '/beitritt') {
    requestHeaders.set('x-join-form', '1');
  }
  const loginToken = loginTokenFromPath(pathname);
  if (loginToken) requestHeaders.set('x-login-token', loginToken);

  const rememberJoinView =
    pathname === '/beitritt' &&
    (request.method === 'GET' || request.method === 'HEAD') &&
    joinAccessAllowed(request.headers) &&
    !joinUsagePrefetch(request.headers);
  const finish = (response) => {
    if (flash) clearBoardFlashCookie(response);
    if (rememberJoinView) {
      response.cookies.set(
        joinUsageViewCookie,
        joinUsagePageKey(request.nextUrl.search),
        joinUsageViewCookieOptions()
      );
    }
    return response;
  };

  const flyer = flyerLanguage(pathname);
  const joinArea = pathname === '/beitritt' || pathname.startsWith('/beitritt/') || Boolean(flyer);
  if (joinArea && !joinAccessAllowed(request.headers)) {
    if (pathname !== '/beitritt') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return finish(new NextResponse(null, { status: 403 }));
      }
      const target = new URL('/beitritt', request.url);
      const lang = request.nextUrl.searchParams?.get('sprache');
      if (lang) target.searchParams.set('sprache', lang);
      return finish(NextResponse.redirect(target));
    }
  }

  if (flyer) {
    const target = new URL(request.nextUrl);
    target.pathname = '/beitritt/flyer';
    target.search = '';
    requestHeaders.set('x-join-flyer-lang', flyer);
    return finish(NextResponse.rewrite(target, { request: { headers: requestHeaders } }));
  }

  const forward = () => finish(NextResponse.next({ request: { headers: requestHeaders } }));
  if (pathname === '/api/version') return forward();
  const joinSession = request.cookies.get('sv_join')?.value;
  if (!joinSession) return forward();
  if (joinPathAllowed(pathname)) return forward();
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return finish(new NextResponse(null, { status: 403 }));
  }
  return finish(NextResponse.redirect(new URL('/beitritt', request.url)));
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|pdf|css|js|map|txt|woff2?)$).*)',
    '/Flyer_2026.pdf',
    '/join/flyer-en.pdf',
    '/join/flyer-hi.pdf',
    '/join/flyer-es.pdf',
    '/join/flyer-fr.pdf',
    '/join/flyer-bn.pdf',
    '/join/flyer-ar.pdf',
    '/join/flyer-tr.pdf',
    '/join/flyer-zh.pdf',
    '/join/flyer-vi.pdf',
    '/join/flyer-th.pdf',
  ],
};
