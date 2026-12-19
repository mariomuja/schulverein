export const joinUsageViewCookie = 'sv_join_view';
export const joinUsageViewSeconds = 30;

function headerValue(headerList, name) {
  if (!headerList || typeof headerList.get !== 'function') return '';
  return String(headerList.get(name) ?? '');
}

/** Stabiler Schlüssel für Pfad und Abfrage der Beitrittsseite. */
export function joinUsagePageKey(search = '') {
  const raw = String(search ?? '');
  const query = raw.startsWith('?') ? raw.slice(1) : raw;
  const params = new URLSearchParams(query);
  params.delete('_rsc');
  const entries = [...params.entries()].sort((left, right) => {
    const byName = left[0].localeCompare(right[0]);
    return byName !== 0 ? byName : left[1].localeCompare(right[1]);
  });
  if (entries.length === 0) return '/beitritt';
  return `/beitritt?${new URLSearchParams(entries).toString()}`;
}

export function joinUsagePrefetch(headerList) {
  return (
    headerValue(headerList, 'next-router-prefetch') === '1' ||
    Boolean(headerValue(headerList, 'next-router-segment-prefetch'))
  );
}

/**
 * Ein Seitenaufruf zählt einmal. Der nachgelagerte RSC-Abruf derselben Adresse zählt nicht.
 * Ein Prefetch zählt nicht. Ein RSC-Wechsel auf eine andere Abfrage zählt.
 */
export function joinUsageShouldCountPage(headerList, seenKey, pageKey) {
  if (joinUsagePrefetch(headerList)) return false;
  if (headerValue(headerList, 'rsc') !== '1') return true;
  return String(seenKey ?? '') !== String(pageKey ?? '');
}

export function joinUsageSeenKey(value) {
  const raw = String(value ?? '');
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function joinUsageViewCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/beitritt',
    maxAge: joinUsageViewSeconds,
  };
}
