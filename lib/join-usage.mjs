import { query } from './db.js';
import { joinLanguage, joinLanguages } from './join-i18n.mjs';

export const joinUsageRetentionDays = 365;

const kinds = new Set(['seite', 'plakat', 'flyer']);
const regionNames = new Intl.DisplayNames(['de'], { type: 'region' });

/** Kalendertag in Europe/Berlin, als JJJJ-MM-TT. */
export function joinUsageDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function joinUsageShift(day, delta) {
  const [year, month, date] = String(day).split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, date + delta));
  return shifted.toISOString().slice(0, 10);
}

export function joinUsageCountry(value) {
  const code = String(value ?? '')
    .trim()
    .toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : 'unbekannt';
}

export function joinUsageCountryLabel(code) {
  if (code === 'unbekannt') return 'Unbekannt';
  try {
    return regionNames.of(code) || code;
  } catch {
    return code;
  }
}

export function joinUsageLanguageLabel(id) {
  return joinLanguages.find((language) => language.id === id)?.label ?? id;
}

export function joinUsageIgnored(userAgent) {
  return /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|preview/i.test(
    String(userAgent ?? '')
  );
}

function headerValue(headerList, name) {
  if (!headerList || typeof headerList.get !== 'function') return '';
  return headerList.get(name) ?? '';
}

/**
 * Zählt einen Aufruf oder Download. Speichert weder IP-Adresse noch Prüfwert.
 * Ein Fehler darf die Beitrittsseite nicht blockieren.
 */
export async function recordJoinUsage({ kind, language, headerList } = {}) {
  try {
    if (!kinds.has(kind)) return false;
    if (joinUsageIgnored(headerValue(headerList, 'user-agent'))) return false;
    const lang = joinLanguage(language);
    const country = joinUsageCountry(headerValue(headerList, 'x-vercel-ip-country'));
    await query(
      `INSERT INTO join_usage (day, kind, language, country, hits)
       VALUES ($1, $2, $3, $4, 1)
       ON CONFLICT (day, kind, language, country)
       DO UPDATE SET hits = join_usage.hits + 1`,
      [joinUsageDay(), kind, lang, country]
    );
    return true;
  } catch {
    return false;
  }
}

export async function listJoinUsage(today = joinUsageDay()) {
  const from = joinUsageShift(today, -(joinUsageRetentionDays - 1));
  const { rows } = await query(
    `SELECT day::text AS day, kind, language, country, hits
     FROM join_usage
     WHERE day >= $1
     ORDER BY day, kind, language, country`,
    [from]
  );
  return rows;
}

export async function purgeOldJoinUsage(today = joinUsageDay()) {
  const from = joinUsageShift(today, -(joinUsageRetentionDays - 1));
  const result = await query(`DELETE FROM join_usage WHERE day < $1`, [from]);
  return Number(result.rowCount ?? 0);
}

function emptyCounts() {
  return { seite: 0, plakat: 0, flyer: 0 };
}

function addHit(bucket, kind, hits) {
  if (kind === 'seite' || kind === 'plakat' || kind === 'flyer') bucket[kind] += hits;
}

function sortedRows(map, labelOf) {
  return [...map.entries()]
    .map(([id, count]) => ({ id, label: labelOf(id), count }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, 'de'));
}

/** Summen für den Tab Statistik. days sind Kalendertage einschließlich heute. */
export function summarizeJoinUsage(rows, today = joinUsageDay()) {
  const periods = [
    { label: 'Letzte 7 Tage', from: joinUsageShift(today, -6) },
    { label: 'Letzte 30 Tage', from: joinUsageShift(today, -29) },
    { label: 'Letzte 12 Monate', from: joinUsageShift(today, -(joinUsageRetentionDays - 1)) },
  ].map((period) => ({ ...period, ...emptyCounts() }));
  const languages = new Map();
  const countries = new Map();
  const downloads = new Map();

  for (const row of rows ?? []) {
    if (!row) continue;
    const day = String(row.day ?? '').slice(0, 10);
    const hits = Number(row.hits);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(hits) || hits <= 0) continue;
    const kind = String(row.kind ?? '');
    for (const period of periods) {
      if (day >= period.from && day <= today) addHit(period, kind, hits);
    }
    if (day < periods[2].from || day > today) continue;
    const language = joinLanguage(row.language);
    if (kind === 'seite') {
      languages.set(language, (languages.get(language) ?? 0) + hits);
      const country = joinUsageCountry(row.country);
      countries.set(country, (countries.get(country) ?? 0) + hits);
    }
    if (kind === 'plakat' || kind === 'flyer') {
      const current = downloads.get(language) ?? { plakat: 0, flyer: 0 };
      current[kind] += hits;
      downloads.set(language, current);
    }
  }

  return {
    periods,
    languages: sortedRows(languages, joinUsageLanguageLabel),
    countries: sortedRows(countries, joinUsageCountryLabel),
    downloads: [...downloads.entries()]
      .map(([id, count]) => ({
        id,
        label: joinUsageLanguageLabel(id),
        plakat: count.plakat,
        flyer: count.flyer,
      }))
      .sort(
        (left, right) =>
          right.plakat + right.flyer - (left.plakat + left.flyer) ||
          left.label.localeCompare(right.label, 'de')
      ),
    empty: periods[2].seite + periods[2].plakat + periods[2].flyer === 0,
  };
}
