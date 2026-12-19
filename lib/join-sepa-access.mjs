/** ISO-Codes aus der EPC-Liste EPC409-09 v8.0 vom 24. Dezember 2025. */
export const sepaAccessCountries = new Set([
  'AD',
  'AL',
  'AT',
  'AX',
  'BE',
  'BG',
  'BL',
  'CH',
  'CY',
  'CZ',
  'DE',
  'DK',
  'EE',
  'ES',
  'FI',
  'FR',
  'GB',
  'GF',
  'GG',
  'GI',
  'GP',
  'GR',
  'HR',
  'HU',
  'IE',
  'IM',
  'IS',
  'IT',
  'JE',
  'LI',
  'LT',
  'LU',
  'LV',
  'MC',
  'MD',
  'ME',
  'MF',
  'MK',
  'MQ',
  'MT',
  'NL',
  'NO',
  'PL',
  'PM',
  'PT',
  'RE',
  'RO',
  'RS',
  'SE',
  'SI',
  'SK',
  'SM',
  'VA',
  'YT',
]);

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

export function sepaCountryNames(language = 'de') {
  const locale = String(language || 'de');
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return [...sepaAccessCountries]
    .map((code) => names.of(code))
    .sort((left, right) => left.localeCompare(right, locale));
}

export function sepaOnlyMessage(sentence, language = 'de') {
  return `${sentence} (${sepaCountryNames(language).join(', ')})`;
}

/** Nur SEPA-Länder. Vorschau- und Metadatenabrufe bleiben aus allen Ländern erlaubt. */
export function joinAccessAllowed(headerList) {
  if (joinAccessPreview(headerValue(headerList, 'user-agent'))) return true;
  const country = joinAccessCountry(headerValue(headerList, 'x-vercel-ip-country'));
  return Boolean(country) && sepaAccessCountries.has(country);
}
