export const joinLocationNoticeDe =
  'Diese Seite ist für deinen Aufenthaltsort leider nicht verfügbar.';
export const joinLocationNoticeEn =
  'This page is unfortunately not available for your location.';

function headerValue(headerList, name) {
  if (!headerList || typeof headerList.get !== 'function') return '';
  return String(headerList.get(name) ?? '');
}

export function joinAccessCountry(value) {
  const code = String(value ?? '')
    .trim()
    .toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : '';
}

export function joinAccessPreview(userAgent) {
  return /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|preview/i.test(
    String(userAgent ?? '')
  );
}

export function joinLocationNoticeText() {
  return `${joinLocationNoticeDe}\n${joinLocationNoticeEn}`;
}

/** Nur Deutschland. Vorschau- und Metadatenabrufe bleiben aus allen Ländern erlaubt. */
export function joinAccessAllowed(headerList) {
  if (joinAccessPreview(headerValue(headerList, 'user-agent'))) return true;
  return joinAccessCountry(headerValue(headerList, 'x-vercel-ip-country')) === 'DE';
}
