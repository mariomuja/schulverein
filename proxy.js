import { NextResponse } from 'next/server';

const reserved = new Set([
  'mitglieder',
  'vorlagen',
  'emails',
  'statistik',
  'aenderungen',
  'export',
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

function joinPathAllowed(pathname) {
  if (pathname === '/beitritt' || pathname.startsWith('/beitritt/')) return true;
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length !== 1 || reserved.has(parts[0])) return false;
  return /^[A-Za-z0-9_-]{20,128}$/.test(parts[0]);
}

export function proxy(request) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete('x-join-page');
  requestHeaders.delete('x-join-form');
  requestHeaders.delete('x-join-lang');
  const { pathname } = request.nextUrl;
  if (pathname === '/beitritt' || pathname.startsWith('/beitritt/')) {
    requestHeaders.set('x-join-page', '1');
    const lang = request.nextUrl.searchParams?.get('sprache');
    if (lang) requestHeaders.set('x-join-lang', lang);
  }
  if (pathname === '/beitritt') {
    requestHeaders.set('x-join-form', '1');
  }
  const forward = () => NextResponse.next({ request: { headers: requestHeaders } });
  if (pathname === '/api/version') return forward();
  const joinSession = request.cookies.get('sv_join')?.value;
  if (!joinSession) return forward();
  if (joinPathAllowed(pathname)) return forward();
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new NextResponse(null, { status: 403 });
  }
  return NextResponse.redirect(new URL('/beitritt', request.url));
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|pdf|css|js|map|txt|woff2?)$).*)',
  ],
};
