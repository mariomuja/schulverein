import { parseEuroToCents } from './money.js';

const ones = [
  '',
  'ein',
  'zwei',
  'drei',
  'vier',
  'fünf',
  'sechs',
  'sieben',
  'acht',
  'neun',
  'zehn',
  'elf',
  'zwölf',
  'dreizehn',
  'vierzehn',
  'fünfzehn',
  'sechzehn',
  'siebzehn',
  'achtzehn',
  'neunzehn',
];
const tens = [
  '',
  '',
  'zwanzig',
  'dreißig',
  'vierzig',
  'fünfzig',
  'sechzig',
  'siebzig',
  'achtzig',
  'neunzig',
];

function belowHundred(value) {
  if (value < 20) return ones[value];
  const ten = Math.floor(value / 10);
  const one = value % 10;
  if (one === 0) return tens[ten];
  return `${ones[one]}und${tens[ten]}`;
}

function belowThousand(value) {
  if (value < 100) return belowHundred(value);
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  const head = `${hundreds === 1 ? 'ein' : ones[hundreds]}hundert`;
  return rest === 0 ? head : `${head}${belowHundred(rest)}`;
}

function belowMillion(value) {
  if (value < 1000) return belowThousand(value);
  const thousands = Math.floor(value / 1000);
  const rest = value % 1000;
  const head = `${thousands === 1 ? 'ein' : belowThousand(thousands)}tausend`;
  return rest === 0 ? head : `${head}${belowThousand(rest)}`;
}

/** Betrag in Buchstaben, wie das amtliche Muster ihn verlangt. */
export function euroInWords(cents) {
  if (!Number.isInteger(cents) || cents <= 0 || cents >= 100_000_000) return '';
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  const euroPart = euros === 0 ? '' : euros === 1 ? 'ein Euro' : `${belowMillion(euros)} Euro`;
  const centPart = rest === 0 ? '' : rest === 1 ? 'ein Cent' : `${belowHundred(rest)} Cent`;
  if (euroPart && centPart) return `${euroPart} und ${centPart}`;
  return euroPart || centPart;
}

function germanDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1990 || year > 2100) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return '';
  }
  return `${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`;
}

function linesOf(value, limit) {
  return String(value ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, limit + 1);
}

/**
 * Angaben für die Zuwendungsbestätigung nach dem Muster 034122
 * (Geldzuwendung an eine steuerbegünstigte Einrichtung, § 50 Abs. 1 EStDV).
 */
export function donationReceipt(input) {
  const donor = linesOf(input?.donor, 4);
  if (donor.length === 0) return { error: 'Name und Anschrift des Spenders fehlen.' };
  if (donor.length > 4 || donor.some((line) => line.length > 80)) {
    return { error: 'Die Anschrift des Spenders ist zu lang.' };
  }
  const donatedOn = germanDate(input?.donatedOn);
  if (!donatedOn) return { error: 'Das Datum der Zuwendung fehlt oder ist ungültig.' };
  const purpose = String(input?.purpose ?? '').trim();
  if (!purpose) return { error: 'Der Verwendungszweck fehlt.' };
  if (purpose.length > 140) return { error: 'Der Verwendungszweck ist zu lang.' };
  const cents = parseEuroToCents(input?.amount);
  const words = euroInWords(cents ?? 0);
  if (!words) return { error: 'Der Betrag fehlt oder ist ungültig.' };
  const exemptOn = germanDate(input?.exemptOn);
  if (!exemptOn) return { error: 'Das Datum des Freistellungsbescheids fehlt oder ist ungültig.' };
  const period = String(input?.period ?? '').trim();
  if (!period || period.length > 20) {
    return { error: 'Der letzte Veranlagungszeitraum fehlt oder ist zu lang.' };
  }
  return {
    receipt: {
      donor,
      donatedOn,
      purpose,
      cents,
      words,
      exemptOn,
      period,
    },
  };
}
