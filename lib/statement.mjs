import { createHash } from 'crypto';
import { cleanPurpose } from './purpose.mjs';
import { accountNumberFromName } from './statement-account.mjs';

export { cleanPurpose };
export {
  accountNumberFromName,
  statementYearFromName,
  statementsForAccount,
} from './statement-account.mjs';

const bookingDate = /^(\d{2})\.(\d{2})\.$/;
const amountText = /^\d{1,3}(?:\.\d{3})*,\d{2}$/;
const sideText = /^[SH]$/;
const accountDigits = /^\d{6,12}$/;

export function resolveAccountNumber(_parsedNumber, fileName) {
  return accountNumberFromName(fileName);
}

export function assignStatementAccount(parsed, fileName) {
  const accountNumber = accountNumberFromName(fileName);
  if (!parsed?.ok) return { ...parsed, accountNumber };
  const statementKey = accountNumber
    ? [accountNumber, parsed.statementKey].filter(Boolean).join('|')
    : parsed.statementKey;
  const entries = (parsed.entries ?? []).map((entry) => ({
    ...entry,
    accountNumber,
    entryKey: accountNumber
      ? createHash('sha256').update(`${accountNumber}|${entry.entryKey}`).digest('hex')
      : entry.entryKey,
  }));
  return { ...parsed, accountNumber, statementKey, entries };
}

function textOf(tokens) {
  return tokens
    .map((token) => token.str)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isoDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  return date.toISOString().slice(0, 10);
}

function centsOf(value) {
  const amount = Number(String(value).replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * 100);
}

function linesFrom(items) {
  const pages = new Map();
  for (const item of items) {
    const str = String(item?.str ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!str) continue;
    const page = Number(item.page) || 1;
    if (!pages.has(page)) pages.set(page, new Map());
    const y = Math.round(Number(item.y) || 0);
    const bucket = pages.get(page);
    if (!bucket.has(y)) bucket.set(y, []);
    bucket.get(y).push({ x: Number(item.x) || 0, str });
  }
  const lines = [];
  for (const page of [...pages.keys()].sort((left, right) => left - right)) {
    const ys = [...pages.get(page).keys()].sort((left, right) => right - left);
    for (const y of ys) {
      const tokens = pages
        .get(page)
        .get(y)
        .sort((left, right) => left.x - right.x);
      lines.push({ page, y, tokens });
    }
  }
  return lines;
}

function fullDate(text) {
  const match = String(text).match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (!match) return null;
  return isoDate(Number(match[3]), Number(match[2]), Number(match[1]));
}

function balanceLine(line, label) {
  const text = textOf(line.tokens);
  if (!text.includes(label) || !text.includes('Kontostand')) return null;
  return text;
}

function balanceDate(lines, label) {
  for (const line of lines) {
    const text = balanceLine(line, label);
    if (!text) continue;
    const date = fullDate(text);
    if (date) return date;
  }
  return null;
}

function closingBalance(lines) {
  let best = null;
  for (const line of lines) {
    const text = balanceLine(line, 'neuer');
    if (!text) continue;
    const on = fullDate(text);
    if (!on) continue;
    const side = [...line.tokens]
      .reverse()
      .find((token) => token.x > 540 && sideText.test(token.str));
    const amount = [...line.tokens]
      .reverse()
      .find((token) => token.x > 450 && amountText.test(token.str) && (!side || token.x < side.x));
    if (!amount) continue;
    const cents = centsOf(amount.str);
    if (cents == null) continue;
    const signed = side?.str === 'S' ? -cents : cents;
    if (!best || on > best.on) best = { on, cents: signed };
  }
  return best;
}

function accountNumberFrom(lines) {
  for (const line of lines) {
    const label = line.tokens.find((token) => token.str === 'Kontonummer');
    if (!label) continue;
    const number = line.tokens.find((token) => token.x > label.x && accountDigits.test(token.str));
    if (number) return number.str;
  }
  return '';
}

function statementIdentity(lines) {
  const bookingHeader = lines.find((line) => line.tokens.some((token) => token.str === 'Bu-Tag'));
  const page = bookingHeader?.page ?? 1;
  const blob = lines
    .filter((line) => line.page === page && line.y > 650)
    .map((line) => textOf(line.tokens))
    .join(' ');
  const number = blob.match(/(\d+\/\d{4})/);
  const term = blob.match(/Termingeld\s+(\d+)\s+Monate/);
  const product = term ? `termingeld-${term[1]}` : blob.includes('Vereine') ? 'giro' : 'konto';
  const year = blob.match(/Nr\.\s*\d+\/(\d{4})/);
  const numberText = number ? number[1] : 'ohne';
  const statementDate = balanceDate(lines, 'neuer');
  return {
    key: `${product}|${numberText}`,
    year: year ? Number(year[1]) : null,
    statementKey: [product, numberText, year ? year[1] : '', statementDate ?? ''].join('|'),
  };
}

function bookingKind(side) {
  return side === 'H' ? 'income' : 'expense';
}

function bookingFrom(line) {
  if (line.y < 40) return null;
  const text = textOf(line.tokens);
  if (text.includes('Kontostand')) return null;
  const date = line.tokens.find((token) => token.x < 75 && bookingDate.test(token.str));
  const side = [...line.tokens]
    .reverse()
    .find((token) => token.x > 540 && sideText.test(token.str));
  if (!date || !side) return null;
  const amount = [...line.tokens]
    .reverse()
    .find((token) => token.x > 450 && token.x < side.x && amountText.test(token.str));
  if (!amount) return null;
  const matched = bookingDate.exec(date.str);
  const purposeTokens = line.tokens.filter((token) => token.x >= 110 && token.x < amount.x - 4);
  const purpose = purposeTokens.map((token) => token.str).join(' ');
  return {
    month: Number(matched[2]),
    day: Number(matched[1]),
    kind: bookingKind(side.str),
    amountCents: centsOf(amount.str),
    purposeTokens,
    lastX: purposeTokens.length ? purposeTokens[purposeTokens.length - 1].x : 0,
    purpose,
  };
}

function appendPurpose(booking, tokens) {
  const useful = tokens.filter(
    (token) => token.x >= 110 && token.x < 520 && !/^\d{1,3}(?:\.\d{3})*,\d{2}[SH]$/.test(token.str)
  );
  if (useful.length === 0) return;
  const first = useful[0].str;
  if (booking.purpose && booking.lastX > 380) booking.purpose += first;
  else booking.purpose = booking.purpose ? `${booking.purpose} ${first}` : first;
  const rest = useful
    .slice(1)
    .map((token) => token.str)
    .join(' ');
  if (rest) booking.purpose += ` ${rest}`;
  booking.lastX = useful[useful.length - 1].x;
}

function assignDates(bookings, oldDate, statementYear) {
  let year = oldDate ? Number(oldDate.slice(0, 4)) : statementYear;
  let previous = oldDate;
  if (!year) return false;
  for (const booking of bookings) {
    let nextYear = year;
    let iso = isoDate(nextYear, booking.month, booking.day);
    while (iso && previous && iso < previous && nextYear < year + 3) {
      nextYear += 1;
      iso = isoDate(nextYear, booking.month, booking.day);
    }
    if (!iso) return false;
    booking.bookedOn = iso;
    previous = iso;
    year = nextYear;
  }
  return true;
}

function entryKey(identity, index, booking) {
  return createHash('sha256')
    .update(`${identity}|${index}|${booking.bookedOn}|${booking.kind}|${booking.amountCents}`)
    .digest('hex');
}

export function parseStatementItems(items) {
  const lines = linesFrom(items);
  if (!lines.some((line) => line.tokens.some((token) => token.str === 'Bu-Tag'))) {
    return { ok: false, entries: [] };
  }
  const identity = statementIdentity(lines);
  const oldDate = balanceDate(lines, 'alter');
  const bookings = [];
  let current = null;
  for (const line of lines) {
    const text = textOf(line.tokens);
    if (text.includes('Kontostand') || line.tokens.some((token) => token.str === 'Bu-Tag')) {
      if (current) bookings.push(current);
      current = null;
      continue;
    }
    if (/^[─\-–—\s]+$/.test(text)) continue;
    const booking = bookingFrom(line);
    if (booking) {
      if (booking.amountCents == null) return { ok: false, entries: [] };
      if (current) bookings.push(current);
      current = booking;
      continue;
    }
    if (!current || line.y < 40) continue;
    if (!line.tokens.some((token) => token.x >= 110 && token.x < 520)) continue;
    appendPurpose(current, line.tokens);
  }
  if (current) bookings.push(current);
  if (bookings.length === 0) return { ok: false, entries: [] };
  if (!assignDates(bookings, oldDate, identity.year)) return { ok: false, entries: [] };
  const balance = closingBalance(lines);
  const entries = bookings.map((booking, index) => {
    const purpose = cleanPurpose(booking.purpose).slice(0, 2000) || 'Buchung';
    return {
      kind: booking.kind,
      bookedOn: booking.bookedOn,
      purpose,
      amountCents: booking.amountCents,
      entryKey: entryKey(identity.key, index, booking),
    };
  });
  return {
    ok: true,
    entries,
    statementKey: identity.statementKey,
    closingBalanceCents: balance?.cents ?? null,
    closingBalanceOn: balance?.on ?? null,
    accountNumber: accountNumberFrom(lines),
  };
}

export async function readStatementPdf(bytes) {
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const data = Uint8Array.from(bytes ?? []);
    const task = pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: true });
    const doc = await task.promise;
    try {
      const items = [];
      for (let number = 1; number <= doc.numPages; number += 1) {
        const page = await doc.getPage(number);
        const content = await page.getTextContent();
        for (const item of content.items) {
          items.push({
            page: number,
            x: item.transform?.[4] ?? 0,
            y: item.transform?.[5] ?? 0,
            str: item.str ?? '',
          });
        }
      }
      return parseStatementItems(items);
    } finally {
      if (typeof doc.destroy === 'function') await doc.destroy();
    }
  } catch {
    return { ok: false, entries: [] };
  }
}
