/**
 * Calendar years that have at least one imported Kontoauszug booking.
 * Pure helper — safe for client components (no DB imports).
 * @param {Array<{ bookedOn?: string }>} entries
 * @returns {number[]}
 */
/** 2022 liegt zu weit zurück und wird bei Einnahmen und Ausgaben nicht mehr angeboten. */
export const retiredLedgerYear = 2022;

export function isRetiredLedgerDate(value) {
  return String(value ?? '').startsWith(`${retiredLedgerYear}-`);
}

export function offeredLedgerYears(years) {
  return (Array.isArray(years) ? years : []).filter((year) => Number(year) !== retiredLedgerYear);
}

function calendarYear(value) {
  const year = Number(String(value ?? '').slice(0, 4));
  if (!Number.isInteger(year) || year < 1990 || year > 2100) return null;
  return year;
}

export function yearsWithLedgerBookings(entries) {
  const years = new Set();
  for (const entry of Array.isArray(entries) ? entries : []) {
    const year = calendarYear(entry.bookedOn);
    if (year == null) continue;
    years.add(year);
  }
  return [...years].sort((left, right) => right - left);
}

/**
 * Calendar years of Förderanträge (application_date), including years
 * whose Kontoauszug is not imported yet.
 * @param {Array<{ application_date?: string, applicationDate?: string }>} applications
 * @returns {number[]}
 */
export function yearsWithApplications(applications) {
  const years = new Set();
  for (const application of Array.isArray(applications) ? applications : []) {
    const year = calendarYear(application?.application_date ?? application?.applicationDate);
    if (year == null) continue;
    years.add(year);
  }
  return [...years].sort((left, right) => right - left);
}

/**
 * Years the Finanzamt dialog can offer: imported bookings or Förderanträge.
 * @param {...Array<number>} groups
 * @returns {number[]}
 */
export function unionBerichtYears(...groups) {
  const years = new Set();
  for (const group of groups) {
    for (const value of Array.isArray(group) ? group : []) {
      const year = Number(value);
      if (!Number.isInteger(year) || year < 1990 || year > 2100) continue;
      years.add(year);
    }
  }
  return [...years].sort((left, right) => right - left);
}

/**
 * Parse year selection from URL/search params. Keeps only integers in range.
 * @param {URLSearchParams | FormData | Iterable<[string, string]> | string[] | string | null | undefined} source
 * @returns {number[]}
 */
export function parseBerichtYears(source) {
  const raw = [];
  if (source == null) return [];
  if (typeof source === 'string') {
    raw.push(...source.split(/[,;\s]+/));
  } else if (Array.isArray(source)) {
    raw.push(...source);
  } else if (typeof source.getAll === 'function') {
    raw.push(...source.getAll('jahre'), ...source.getAll('jahr'));
  } else if (typeof source[Symbol.iterator] === 'function') {
    for (const entry of source) {
      if (Array.isArray(entry)) {
        const [key, value] = entry;
        if (key === 'jahre' || key === 'jahr') raw.push(value);
      }
    }
  }
  const years = new Set();
  for (const part of raw) {
    for (const token of String(part).split(/[,;\s]+/)) {
      const year = Number(token.trim());
      if (!Number.isInteger(year) || year < 1990 || year > 2100) continue;
      years.add(year);
    }
  }
  return [...years].sort((left, right) => right - left);
}

/**
 * Intersect requested years with years that have bookings. Empty request → all available.
 * @param {number[]} requested
 * @param {number[]} available
 */
export function resolveBerichtYears(requested, available) {
  const have = Array.isArray(available) ? available : [];
  if (!Array.isArray(requested) || requested.length === 0) return [...have];
  const allowed = new Set(have);
  return requested.filter((year) => allowed.has(year));
}

/** Default selection for Freistellung (up to three most recent booking years). */
export function defaultBerichtYears(available) {
  return (available ?? []).slice(0, 3);
}
