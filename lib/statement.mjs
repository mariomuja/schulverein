import { createHash } from 'crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { cleanPurpose } from './purpose.mjs';
import { accountNumberFromName } from './statement-account.mjs';

export { cleanPurpose };
export {
  accountNumberFromName,
  statementCatalog,
  statementFileFor,
  statementYearFromName,
  statementsForAccount,
} from './statement-account.mjs';

const bookingDate = /^(\d{2})\.(\d{2})\.$/;
const amountText = /^\d{1,3}(?:\.\d{3})*,\d{2}$/;
const sideText = /^[SH]$/;
const accountDigits = /^\d{6,12}$/;

export function resolveAccountNumber(parsedNumber, fileName) {
  const printed = String(parsedNumber ?? '');
  if (accountDigits.test(printed)) return printed;
  return accountNumberFromName(fileName);
}

export function assignStatementAccount(parsed, fileName) {
  const accountNumber = resolveAccountNumber(parsed?.accountNumber, fileName);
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

function signedCents(value) {
  const text = String(value ?? '').trim();
  const cents = centsOf(text.replace(/^-/, ''));
  if (cents == null) return null;
  return text.startsWith('-') ? -cents : cents;
}

const umsatzDate = /^\d{2}\.\d{2}\.\d{4}$/;
const umsatzAmount = /^-?\d{1,3}(?:\.\d{3})*,\d{2}$/;

function isUmsatzliste(items) {
  const tokens = (items ?? []).map((item) => String(item?.str ?? '').trim());
  return (
    tokens.some((token) => /^umsatzliste\b/i.test(token)) &&
    tokens.includes('Budat') &&
    tokens.includes('AUZ')
  );
}

function umsatzAccount(lines) {
  for (const line of lines) {
    const label = line.tokens.find((token) => /^kontonummer:?$/i.test(token.str));
    if (!label) continue;
    const number = line.tokens.find((token) => token.x > label.x && accountDigits.test(token.str));
    if (number) return number.str;
  }
  return '';
}

function umsatzBooking(line) {
  const date = line.tokens.find((token) => token.x < 90 && umsatzDate.test(token.str));
  const amount = [...line.tokens]
    .reverse()
    .find((token) => token.x > 480 && umsatzAmount.test(token.str));
  const auz = line.tokens.find(
    (token) => token.x >= 190 && token.x < 240 && /^\d{1,3}$/.test(token.str)
  );
  if (!date || !amount || !auz) return null;
  const bookedOn = fullDate(date.str);
  const signed = signedCents(amount.str);
  if (!bookedOn || signed == null || signed === 0) return null;
  const purpose = line.tokens
    .filter((token) => token.x >= 240 && token.x < 350)
    .map((token) => token.str)
    .join(' ');
  return {
    bookedOn,
    auz: String(Number(auz.str)),
    kind: signed < 0 ? 'expense' : 'income',
    amountCents: Math.abs(signed),
    purpose,
  };
}

function umsatzNoise(text) {
  return /^(umsatzliste\b|kontonummer:?|budat\b|seite \d|stand der daten|anzahl umsätze|summe soll|summe haben|aktueller kapitalsaldo|bitte einzelbeleg)/i.test(
    text
  );
}

function umsatzFooter(text) {
  return (
    /^(anzahl umsätze|summe soll|summe haben|aktueller kapitalsaldo|®)$/i.test(text) ||
    /^-?\d{1,3}(?:\.\d{3})*,\d{2}$/.test(text)
  );
}

export function parseUmsatzlisteItems(items) {
  const lines = linesFrom(items);
  const account = umsatzAccount(lines);
  const bookings = [];
  let current = null;
  for (const line of lines) {
    const text = textOf(line.tokens);
    const booking = umsatzBooking(line);
    if (booking) {
      if (current) bookings.push(current);
      current = booking;
      continue;
    }
    if (umsatzFooter(text) || /^anzahl umsätze$/i.test(text)) {
      if (current) bookings.push(current);
      current = null;
      continue;
    }
    if (!current || umsatzNoise(text) || line.y < 45) continue;
    if (!line.tokens.some((token) => token.x >= 70 && token.x < 350)) continue;
    const extra = line.tokens
      .filter((token) => token.x >= 70 && token.x < 350)
      .map((token) => token.str)
      .join(' ');
    if (!extra || /^\d+$/.test(extra) || extra === '®') continue;
    current.purpose = current.purpose ? `${current.purpose} ${extra}` : extra;
  }
  if (current) bookings.push(current);
  if (!account || bookings.length === 0) return { statements: [], skippedPages: [] };
  const groups = new Map();
  for (const booking of bookings) {
    const year = booking.bookedOn.slice(0, 4);
    const key = `${booking.auz}/${year}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(booking);
  }
  const statements = [...groups.entries()]
    .sort((left, right) => {
      const [leftNumber, leftYear] = left[0].split('/');
      const [rightNumber, rightYear] = right[0].split('/');
      return Number(leftYear) - Number(rightYear) || Number(leftNumber) - Number(rightNumber);
    })
    .map(([statementNumber, rows]) => {
      const ordered = [...rows].sort((left, right) => left.bookedOn.localeCompare(right.bookedOn));
      const closingOn = ordered[ordered.length - 1].bookedOn;
      const entries = ordered.map((booking, index) => {
        const purpose = cleanPurpose(booking.purpose).slice(0, 2000) || 'Buchung';
        return {
          kind: booking.kind,
          bookedOn: booking.bookedOn,
          purpose,
          amountCents: booking.amountCents,
          entryKey: entryKey(`umsatz|${statementNumber}`, index, booking),
          statementNumber,
        };
      });
      return {
        ok: true,
        entries,
        statementKey: `umsatz|${statementNumber}|${closingOn}`,
        statementNumber,
        openingBalanceCents: null,
        openingBalanceOn: null,
        closingBalanceCents: null,
        closingBalanceOn: closingOn,
        accountNumber: account,
      };
    });
  return { statements, skippedPages: [] };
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

function namedBalance(lines, label) {
  let best = null;
  for (const line of lines) {
    const text = balanceLine(line, label);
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

function closingBalance(lines) {
  return namedBalance(lines, 'neuer');
}

function openingBalance(lines) {
  return namedBalance(lines, 'alter');
}

function accountNumberFrom(lines) {
  for (const line of lines) {
    const label = line.tokens.find((token) => /^kontonummer$/i.test(token.str));
    if (!label) continue;
    const number = line.tokens.find((token) => token.x > label.x && accountDigits.test(token.str));
    if (number) return number.str;
  }
  const printed = [
    ...new Set(
      lines.flatMap((line) =>
        line.tokens.filter((token) => accountDigits.test(token.str)).map((token) => token.str)
      )
    ),
  ];
  return printed.length === 1 ? printed[0] : '';
}

function statementIdentity(lines) {
  const bookingHeader = lines.find((line) => line.tokens.some((token) => token.str === 'Bu-Tag'));
  const page = bookingHeader?.page ?? 1;
  const blob = lines
    .filter((line) => line.page === page && line.y > 650)
    .map((line) => textOf(line.tokens))
    .join(' ');
  const number = blob.match(/(\d{1,3}\/\d{4})/);
  const term = blob.match(/Termingeld\s+(\d+)\s+Monate/);
  const product = term ? `termingeld-${term[1]}` : blob.includes('Vereine') ? 'giro' : 'konto';
  const yearFromNumber = number ? number[1].split('/')[1] : '';
  const yearFromLabel = blob.match(/(?:Nr\.|Auszug)\s*\d+\/(\d{4})/);
  const yearText = yearFromNumber || (yearFromLabel ? yearFromLabel[1] : '');
  const numberText = number ? number[1] : 'ohne';
  const statementDate = balanceDate(lines, 'neuer');
  const statementNumber = number && numberText !== 'ohne' ? numberText : '';
  return {
    key: `${product}|${numberText}`,
    year: yearText ? Number(yearText) : null,
    statementNumber,
    statementKey: [product, numberText, yearText, statementDate ?? ''].join('|'),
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
  const opening = openingBalance(lines);
  const entries = bookings.map((booking, index) => {
    const purpose = cleanPurpose(booking.purpose).slice(0, 2000) || 'Buchung';
    return {
      kind: booking.kind,
      bookedOn: booking.bookedOn,
      purpose,
      amountCents: booking.amountCents,
      entryKey: entryKey(identity.key, index, booking),
      statementNumber: identity.statementNumber,
    };
  });
  return {
    ok: true,
    entries,
    statementKey: identity.statementKey,
    statementNumber: identity.statementNumber,
    openingBalanceCents: opening?.cents ?? null,
    openingBalanceOn: opening?.on ?? null,
    closingBalanceCents: balance?.cents ?? null,
    closingBalanceOn: balance?.on ?? null,
    accountNumber: accountNumberFrom(lines),
  };
}

function statementNumberFromTokens(tokens) {
  const list = Array.isArray(tokens) ? tokens : [];
  const label = list.find((token) => /^(nr\.?|auszug)$/i.test(token.str));
  if (label) {
    const printed = list.find((token) => token.x > label.x && /^\d{1,3}\/\d{4}$/.test(token.str));
    if (printed) return printed.str;
  }
  const bare = list.find((token) => /^\d{1,3}\/20\d{2}$/.test(token.str));
  return bare ? bare.str : '';
}

function pageStatementFacts(lines) {
  let account = '';
  let statementNumber = '';
  let accountY = -1;
  let numberY = -1;
  for (const line of lines) {
    const label = line.tokens.find((token) => /^kontonummer$/i.test(token.str));
    if (label && line.y > accountY) {
      const printed = line.tokens.find(
        (token) => token.x > label.x && accountDigits.test(token.str)
      );
      if (printed) {
        account = printed.str;
        accountY = line.y;
      }
    }
    const printedNumber = statementNumberFromTokens(line.tokens);
    if (printedNumber && line.y > numberY) {
      statementNumber = printedNumber;
      numberY = line.y;
    }
  }
  if (!account) account = accountNumberFrom(lines);
  return { account, statementNumber };
}

export function continueStatementPages(pages) {
  const list = (Array.isArray(pages) ? pages : []).map((page) => ({ ...page }));
  let account = '';
  let statementNumber = '';
  for (const page of list) {
    if (page.account && account && page.account !== account) statementNumber = '';
    if (page.statementNumber) statementNumber = page.statementNumber;
    if (!page.account && account) page.account = account;
    if (
      !page.statementNumber &&
      statementNumber &&
      (!page.account || !account || page.account === account)
    ) {
      page.statementNumber = statementNumber;
    }
    if (page.account) account = page.account;
    if (page.statementNumber) statementNumber = page.statementNumber;
  }
  account = '';
  statementNumber = '';
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const page = list[index];
    if (page.account && account && page.account !== account) statementNumber = '';
    if (page.statementNumber) statementNumber = page.statementNumber;
    if (!page.account && account) page.account = account;
    if (
      !page.statementNumber &&
      statementNumber &&
      (!page.account || !account || page.account === account)
    ) {
      page.statementNumber = statementNumber;
    }
    if (page.account) account = page.account;
    if (page.statementNumber) statementNumber = page.statementNumber;
  }
  return list;
}

export function splitStatementItems(items) {
  if (isUmsatzliste(items)) return parseUmsatzlisteItems(items);
  const byPage = new Map();
  for (const item of items ?? []) {
    const page = Number(item.page) || 1;
    if (!byPage.has(page)) byPage.set(page, []);
    byPage.get(page).push(item);
  }
  const facts = continueStatementPages(
    [...byPage.keys()]
      .sort((left, right) => left - right)
      .map((page) => ({ page, ...pageStatementFacts(linesFrom(byPage.get(page))) }))
  );
  const keys = [
    ...new Set(
      facts
        .filter((row) => row.account && row.statementNumber)
        .map((row) => `${row.account}|${row.statementNumber}`)
    ),
  ];
  if (keys.length <= 1) {
    const parsed = parseStatementItems(items);
    return { statements: parsed.ok ? [parsed] : [], skippedPages: [] };
  }
  const groups = new Map();
  const skippedPages = [];
  for (const row of facts) {
    if (!row.account || !row.statementNumber) {
      skippedPages.push(row.page);
      continue;
    }
    const key = `${row.account}|${row.statementNumber}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row.page);
  }
  const statements = [];
  for (const pages of groups.values()) {
    const grouped = (items ?? []).filter((item) => pages.includes(Number(item.page) || 1));
    const parsed = parseStatementItems(grouped);
    if (parsed.ok) statements.push(parsed);
    else pages.forEach((page) => skippedPages.push(page));
  }
  return { statements, skippedPages };
}

export function partsFromStatement(read, fileName) {
  const list =
    Array.isArray(read?.statements) && read.statements.length
      ? read.statements
      : read?.ok
        ? [read]
        : [];
  return list
    .map((part) => assignStatementAccount(part, fileName))
    .filter((part) => part?.ok && (part.entries?.length ?? 0) > 0);
}

function statementRead(statements, skippedPages = []) {
  const first = statements[0];
  return {
    ok: statements.length > 0,
    statements,
    skippedPages,
    entries: first?.entries ?? [],
    statementKey: first?.statementKey ?? '',
    statementNumber: first?.statementNumber ?? '',
    closingBalanceCents: first?.closingBalanceCents ?? null,
    closingBalanceOn: first?.closingBalanceOn ?? null,
    accountNumber: first?.accountNumber ?? '',
  };
}

function pdfjsWasmUrl() {
  const require = createRequire(import.meta.url);
  return `${path.join(path.dirname(require.resolve('pdfjs-dist/package.json')), 'wasm').replaceAll('\\', '/')}/`;
}

export async function readStatementPdf(bytes) {
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const data = Uint8Array.from(bytes ?? []);
    const task = pdfjs.getDocument({
      data,
      isEvalSupported: false,
      useSystemFonts: true,
      useWorkerFetch: false,
      wasmUrl: pdfjsWasmUrl(),
    });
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
      if (items.some((item) => String(item.str ?? '').trim())) {
        const split = splitStatementItems(items);
        return statementRead(split.statements, split.skippedPages);
      }
      const images = await statementImages(bytes, doc);
      const scanned = await readScannedStatements(images);
      if (scanned.statements.length) return statementRead(scanned.statements, scanned.skippedPages);
      return statementRead([], scanned.skippedPages);
    } finally {
      if (typeof doc.destroy === 'function') await doc.destroy();
    }
  } catch {
    return { ok: false, entries: [], statements: [], skippedPages: [] };
  }
}

async function statementImages(bytes, doc) {
  const { loadImage } = await import('@napi-rs/canvas');
  const embedded = [];
  for (const image of jpegPages(bytes)) {
    try {
      const decoded = await loadImage(image);
      if (decoded.height >= 400 && decoded.height > decoded.width * 0.4) embedded.push(image);
    } catch {
      // Ein unlesbares JPEG bleibt unberücksichtigt.
    }
  }
  if (embedded.length >= doc.numPages) return embedded.slice(0, doc.numPages);
  return renderedPages(doc);
}

async function renderedPages(doc) {
  const { createCanvas } = await import('@napi-rs/canvas');
  const images = [];
  for (let number = 1; number <= doc.numPages; number += 1) {
    const page = await doc.getPage(number);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    images.push(canvas.toBuffer('image/png'));
  }
  return images;
}

function jpegPages(bytes) {
  const source = Buffer.from(bytes ?? []);
  const images = [];
  let from = 0;
  while (from < source.length) {
    const at = source.indexOf(Buffer.from([0xff, 0xd8, 0xff]), from);
    if (at < 0) break;
    const stop = source.indexOf(Buffer.from([0xff, 0xd9]), at + 3);
    if (stop < 0) break;
    const image = source.subarray(at, stop + 2);
    if (image.length >= 8000) images.push(image);
    from = stop + 2;
  }
  return images;
}

function scanDate(text) {
  const match = String(text ?? '').match(/^(\d{2})[.,](\d{2})[.,]?$/);
  if (!match) return '';
  const day = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${match[1]}.${match[2]}.`;
}

function scanAmount(text) {
  const trimmed = String(text ?? '')
    .replace(/^[^0-9]+/, '')
    .replace(/[^0-9]+$/, '');
  return /^\d{1,3}(?:\.\d{3})*,\d{2}$/.test(trimmed) ? trimmed : '';
}

function scanSide(text) {
  const compact = String(text ?? '').replace(/\s/g, '');
  if (compact && compact.length <= 3 && /^[)@_$5sS]+$/.test(compact)) return 'S';
  const raw = compact.replace(/[^A-Za-z0-9]/g, '');
  if (!raw || raw.length > 3) return '';
  if (/s/i.test(raw) && !/h/i.test(raw)) return 'S';
  if (raw === '5') return 'S';
  if (/h/i.test(raw) && !/s/i.test(raw)) return 'H';
  if (raw === 'N' || raw === 'M') return 'H';
  return '';
}

function fullIso(text) {
  const match = String(text ?? '').match(/^(\d{2})[.,](\d{2})[.,](\d{4})$/);
  if (!match) return null;
  return isoDate(Number(match[3]), Number(match[2]), Number(match[1]));
}

function wordCenter(word) {
  return ((Number(word.y) || 0) + (Number(word.y1) || 0)) / 2;
}

function markedScanBalance(words, label) {
  let best = null;
  for (const word of words) {
    if (!/^kontostand$/i.test(word.t)) continue;
    const band = words.filter((other) => Math.abs(other.y - word.y) < 24);
    if (!band.some((other) => new RegExp(`^${label}`, 'i').test(other.t))) continue;
    const dateWord = band.find((other) => fullIso(other.t));
    const amount = band
      .filter((other) => scanAmount(other.t))
      .sort((left, right) => right.x - left.x)[0];
    const side = band
      .filter((other) => other.x > (amount?.x ?? 0) && scanSide(other.t))
      .sort((left, right) => right.x - left.x)[0];
    const on = dateWord ? fullIso(dateWord.t) : null;
    const cents = amount ? centsOf(scanAmount(amount.t)) : null;
    if (!on || cents == null) continue;
    const signed = scanSide(side?.t) === 'S' ? -cents : cents;
    const preferEarlier = label === 'alter';
    if (!best || (preferEarlier ? on < best.on : on > best.on)) best = { on, cents: signed };
  }
  return best;
}

function sheetNumber(words, height) {
  const header = words.filter((word) => word.y < height * 0.5);
  const label = header.find((word) => /^(se[iy]te|blatt)$/i.test(word.t));
  if (label) {
    const number = header
      .filter(
        (word) => word.x > label.x && Math.abs(word.y - label.y) < 14 && /^\d{1,2}$/.test(word.t)
      )
      .sort((left, right) => left.x - right.x)[0];
    if (number) return Number(number.t);
  }
  const mark = header
    .filter((word) => /^(\d{1,2})\/(\d{1,2})$/.test(word.t))
    .sort((left, right) => right.x - left.x)[0];
  if (!mark) return 0;
  const matched = /^(\d{1,2})\/(\d{1,2})$/.exec(mark.t);
  const sheet = Number(matched[1]);
  const total = Number(matched[2]);
  if (sheet >= 1 && total >= sheet && total <= 20) return sheet;
  if (sheet > 10 && total <= 9) {
    const repaired = Number(String(sheet)[0]);
    if (repaired >= 1 && repaired <= total) return repaired;
  }
  return 0;
}

function headerYear(words, height) {
  const counts = new Map();
  for (const word of words) {
    if (word.y > height * 0.5) continue;
    const match = String(word.t).match(/(\d{2})[.,](\d{2})[.,](20\d{2})/);
    if (!match) continue;
    const year = Number(match[3]);
    counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  let best = null;
  let bestCount = 0;
  let second = 0;
  for (const [year, count] of counts) {
    if (count > bestCount) {
      second = bestCount;
      best = year;
      bestCount = count;
    } else if (count > second) second = count;
  }
  if (!best || bestCount < 1 || (second > 0 && bestCount === second)) return null;
  return best;
}

function accountFromWords(words, height) {
  const label = words
    .filter((word) => /^k.+nummer$/i.test(word.t) && word.y < height * 0.55)
    .sort((left, right) => left.y - right.y)[0];
  if (label) {
    const number = words.find(
      (word) =>
        word.x > label.x &&
        Math.abs(word.y - label.y) < 22 &&
        accountDigits.test(String(word.t).replace(/\D/g, ''))
    );
    if (number) return String(number.t).replace(/\D/g, '');
  }
  const printed = [
    ...new Set(
      words
        .filter((word) => word.y < height * 0.22)
        .map((word) => String(word.t).trim())
        .filter((value) => accountDigits.test(value))
    ),
  ];
  return printed.length === 1 ? printed[0] : '';
}

function statementNumberFromWords(words, height) {
  const header = words.filter((word) => word.y < height * 0.22);
  const label = header
    .filter((word) => /^(auszug|nr[.,]?)$/i.test(word.t))
    .sort((left, right) => left.y - right.y)[0];
  if (label) {
    const token = header
      .filter(
        (word) =>
          word.x > label.x &&
          Math.abs(word.y - label.y) < 22 &&
          /^\d{1,3}\/\d{4}$/.test(String(word.t).replace(/\s+/g, ''))
      )
      .sort((left, right) => left.x - right.x)[0];
    if (token) {
      const matched = /^(\d{1,3})\/(\d{4})$/.exec(String(token.t).replace(/\s+/g, ''));
      if (matched) return `${Number(matched[1])}/${matched[2]}`;
    }
  }
  const bare = header
    .map((word) => String(word.t).replace(/\s+/g, ''))
    .map((text) => /^(\d{1,3})\/(20\d{2})$/.exec(text))
    .find(Boolean);
  return bare ? `${Number(bare[1])}/${bare[2]}` : '';
}

function scanSeiteKind(words) {
  const text = words.map((word) => word.t).join(' ');
  if (/kontoabschluss/i.test(text) && !/\bbu-tag\b/i.test(text)) return 'anlage';
  return 'statement';
}

function scanProduct(words, height) {
  const text = words
    .filter((word) => word.y < height * 0.28)
    .map((word) => word.t)
    .join(' ');
  const term = text.match(/Termingeld\s+(\d+)\s+Monate/i);
  if (term) return `termingeld-${term[1]}`;
  if (/Vereine/i.test(text)) return 'giro';
  return 'konto';
}

function bookingRows(words, width) {
  const dates = words.filter((word) => scanDate(word.t) && word.x < width * 0.16);
  const used = new Set();
  const rows = [];
  for (const date of [...dates].sort((left, right) => left.y - right.y || left.x - right.x)) {
    if (used.has(date)) continue;
    const same = dates.filter((other) => Math.abs(other.y - date.y) < 14);
    const primary = [...same].sort((left, right) => left.x - right.x)[0];
    if (primary !== date) continue;
    for (const other of same) used.add(other);
    const mid = wordCenter(date);
    const band = words.filter((word) => Math.abs(wordCenter(word) - mid) < 22);
    const amount = band
      .filter((word) => scanAmount(word.t) && word.x > width * 0.55)
      .sort((left, right) => right.x - left.x)[0];
    if (!amount) continue;
    const side = band
      .filter(
        (word) =>
          word.x > amount.x1 - 4 &&
          word.x > width * 0.78 &&
          scanSide(word.t) &&
          Math.abs(word.y - amount.y) < 16
      )
      .sort(
        (left, right) =>
          Math.abs(left.y - amount.y) - Math.abs(right.y - amount.y) || right.x - left.x
      )[0];
    rows.push({
      y: date.y,
      date: scanDate(date.t),
      amount: scanAmount(amount.t),
      side: side ? scanSide(side.t) : '',
      amountX: amount.x,
      amountBox: amount,
    });
  }
  return rows.map((row, index) => {
    const next = rows[index + 1];
    const balanceY = words
      .filter((word) => /kontostand/i.test(word.t) && word.y > row.y + 8)
      .sort((left, right) => left.y - right.y)[0]?.y;
    const end = Math.min(next?.y ?? Number.POSITIVE_INFINITY, balanceY ?? Number.POSITIVE_INFINITY);
    const purpose = words
      .filter((word) => {
        const y = wordCenter(word);
        return (
          y >= row.y - 8 &&
          y < end &&
          word.x >= width * 0.18 &&
          word.x < row.amountX - 4 &&
          !scanAmount(word.t) &&
          word !== row.amountBox &&
          !scanDate(word.t) &&
          !fullIso(word.t)
        );
      })
      .sort((left, right) => left.y - right.y || left.x - right.x)
      .map((word) => word.t)
      .join(' ');
    const matched = /^(\d{2})\.(\d{2})\.$/.exec(row.date);
    return {
      month: Number(matched[2]),
      day: Number(matched[1]),
      side: row.side,
      kind: row.side ? bookingKind(row.side) : '',
      amountCents: centsOf(row.amount),
      amountBox: row.amountBox,
      purpose,
    };
  });
}

async function fillMissingSides(image, rows, worker) {
  const filled = [];
  for (const row of rows) {
    let side = row.side;
    if (!side) side = await readSideMark(image, row.amountBox, worker);
    if (!side || row.amountCents == null) continue;
    filled.push({ ...row, side, kind: bookingKind(side) });
  }
  return filled;
}

async function readSideMark(image, amount, worker) {
  if (!amount) return '';
  const png = await cropPng(image, {
    x: amount.x1 + 1,
    y: amount.y - 8,
    w: 78,
    h: Math.max(28, amount.y1 - amount.y + 18),
  });
  await worker.setParameters({
    tessedit_char_whitelist: 'SH',
    tessedit_pageseg_mode: '10',
  });
  const result = await worker.recognize(png);
  await worker.setParameters({
    tessedit_char_whitelist: '0123456789/',
    tessedit_pageseg_mode: '7',
  });
  const text = String(result?.data?.text ?? '')
    .replace(/\s+/g, '')
    .toUpperCase();
  if (text.startsWith('S')) return 'S';
  if (text.startsWith('H')) return 'H';
  return '';
}

function printedYear(page, statementNumber) {
  const fromNumber = Number(String(statementNumber || '').split('/')[1]);
  if (Number.isInteger(fromNumber) && fromNumber >= 1990) return fromNumber;
  const dated = page.opening?.on || page.closing?.on;
  const fromBalance = Number(String(dated || '').slice(0, 4));
  if (fromBalance >= 1990) return fromBalance;
  return page.headerYear || null;
}

function scannedStatement(pages) {
  const usable = pages.filter((page) => page.kind !== 'anlage');
  const source = usable.length ? usable : pages;
  const first = source[0];
  const statementNumber =
    source.map((page) => page.statementNumber).find((value) => value) || first.statementNumber;
  const year = source.reduce(
    (found, page) => found || printedYear(page, page.statementNumber),
    null
  );
  const firstBooking = (page) => {
    const dates = (page.rows ?? [])
      .map((row) =>
        Number.isInteger(row.month) && Number.isInteger(row.day) ? row.month * 40 + row.day : null
      )
      .filter((value) => value != null);
    return dates.length ? Math.min(...dates) : 9999;
  };
  const rank = (page) => {
    if (page.opening) return 0;
    if (page.closing) return 2;
    return 1;
  };
  const ordered = [...source].sort(
    (left, right) =>
      rank(left) - rank(right) ||
      firstBooking(left) - firstBooking(right) ||
      (left.sheet || 99) - (right.sheet || 99) ||
      left.page - right.page
  );
  const opening = ordered.map((page) => page.opening).find(Boolean) ?? null;
  const closing = ordered.reduce((best, page) => {
    if (!page.closing) return best;
    if (!best || page.closing.on > best.on) return page.closing;
    return best;
  }, null);
  let cursor = opening?.on ?? null;
  const bookings = [];
  for (const page of ordered) {
    const rows = page.rows.filter((row) => row.amountCents != null && row.kind);
    if (!assignDates(rows, cursor, year)) continue;
    if (rows.length) cursor = rows[rows.length - 1].bookedOn;
    bookings.push(...rows);
  }
  const unique = [];
  const seen = new Set();
  for (const booking of bookings) {
    const purpose = cleanPurpose(booking.purpose).slice(0, 2000) || 'Buchung';
    const mark = `${booking.bookedOn}|${booking.kind}|${booking.amountCents}`;
    if (seen.has(mark)) continue;
    seen.add(mark);
    unique.push({ ...booking, purpose });
  }
  if (unique.length === 0 || !year) return null;
  const product =
    ordered.map((page) => page.product).find((value) => value && value !== 'konto') ||
    ordered[0].product ||
    'konto';
  const accountNumber =
    ordered.map((page) => page.account).find((value) => accountDigits.test(String(value ?? ''))) ||
    '';
  const identity = `${product}|${statementNumber}`;
  const entries = unique.map((booking, index) => ({
    kind: booking.kind,
    bookedOn: booking.bookedOn,
    purpose: booking.purpose,
    amountCents: booking.amountCents,
    entryKey: entryKey(identity, index, booking),
    statementNumber,
  }));
  return {
    ok: true,
    entries,
    statementNumber,
    statementKey: statementNumber
      ? [product, statementNumber, String(year), closing?.on ?? ''].join('|')
      : '',
    openingBalanceCents: opening?.cents ?? null,
    openingBalanceOn: opening?.on ?? null,
    closingBalanceCents: closing?.cents ?? null,
    closingBalanceOn: closing?.on ?? null,
    accountNumber,
  };
}

async function cropPng(image, box) {
  const { createCanvas } = await import('@napi-rs/canvas');
  const scale = 4;
  const x = Math.max(0, Math.floor(box.x));
  const y = Math.max(0, Math.floor(box.y));
  const width = Math.min(image.width - x, Math.max(1, Math.ceil(box.w)));
  const height = Math.min(image.height - y, Math.max(1, Math.ceil(box.h)));
  const canvas = createCanvas(width * scale, height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, x, y, width, height, 0, 0, width * scale, height * scale);
  return canvas.toBuffer('image/png');
}

function wordsFromOcr(result) {
  const words = [];
  for (const block of result?.data?.blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        for (const word of line.words ?? []) {
          const text = String(word.text ?? '').trim();
          if (!text || !word.bbox) continue;
          words.push({
            t: text,
            x: word.bbox.x0,
            y: word.bbox.y0,
            x1: word.bbox.x1,
            y1: word.bbox.y1,
          });
        }
      }
    }
  }
  return words;
}

async function statementNumberFromCrop(image, words, worker) {
  const label = words
    .filter(
      (word) =>
        /^nr[.,]?$/i.test(word.t) && word.y < image.height * 0.5 && word.x > image.width * 0.2
    )
    .sort((left, right) => left.y - right.y)[0];
  if (!label) return '';
  const token = words
    .filter((word) => Math.abs(word.y - label.y) < 16 && word.x > label.x1 - 4)
    .sort((left, right) => left.x - right.x)[0];
  if (!token) return '';
  const png = await cropPng(image, {
    x: token.x - 8,
    y: token.y - 10,
    w: token.x1 - token.x + 16,
    h: token.y1 - token.y + 20,
  });
  await worker.setParameters({
    tessedit_char_whitelist: '0123456789/',
    tessedit_pageseg_mode: '7',
  });
  const result = await worker.recognize(png);
  const text = String(result?.data?.text ?? '').replace(/\s+/g, '');
  const match = text.match(/^(\d{1,2})\/(20\d{2})/);
  return match ? `${Number(match[1])}/${match[2]}` : '';
}

export function fillMissingStatementNumbers(pages) {
  const continued = continueStatementPages(pages);
  const numbered = continued.filter((page) => page?.account && page?.statementNumber);
  return continued.map((page) => {
    if (!page || page.statementNumber || !page.account) return page;
    const numbers = [
      ...new Set(
        numbered
          .filter((other) => other.account === page.account)
          .map((other) => other.statementNumber)
      ),
    ];
    if (numbers.length !== 1) return page;
    return { ...page, statementNumber: numbers[0] };
  });
}

async function readScannedStatements(images) {
  if (!images?.length) return { statements: [], skippedPages: [] };
  const { createWorker } = await import('tesseract.js');
  const { loadImage } = await import('@napi-rs/canvas');
  const os = await import('os');
  const path = await import('path');
  const cachePath = path.join(os.tmpdir(), 'schulverein-tess');
  const pageWorker = await createWorker('deu', 1, {
    cachePath,
    logger: () => {},
    errorHandler: () => {},
  });
  const numberWorker = await createWorker('eng', 1, {
    cachePath,
    logger: () => {},
    errorHandler: () => {},
  });
  const pages = [];
  const skippedPages = [];
  try {
    for (let index = 0; index < images.length; index += 1) {
      const page = index + 1;
      try {
        const image = await loadImage(images[index]);
        const recognized = await pageWorker.recognize(
          images[index],
          {},
          { text: true, blocks: true }
        );
        const words = wordsFromOcr(recognized);
        const account = accountFromWords(words, image.height);
        const statementNumber =
          statementNumberFromWords(words, image.height) ||
          (await statementNumberFromCrop(image, words, numberWorker));
        if (!account) {
          skippedPages.push(page);
          continue;
        }
        pages.push({
          page,
          account,
          statementNumber,
          kind: scanSeiteKind(words),
          headerYear: headerYear(words, image.height),
          sheet: sheetNumber(words, image.height),
          product: scanProduct(words, image.height),
          opening: markedScanBalance(words, 'alter'),
          closing: markedScanBalance(words, 'neuer'),
          rows: await fillMissingSides(image, bookingRows(words, image.width), numberWorker),
        });
      } catch {
        skippedPages.push(page);
      }
    }
  } finally {
    await pageWorker.terminate();
    await numberWorker.terminate();
  }
  const groups = new Map();
  for (const page of fillMissingStatementNumbers(pages)) {
    if (!page.account || !page.statementNumber) {
      skippedPages.push(page.page);
      continue;
    }
    const key = `${page.account}|${page.statementNumber}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(page);
  }
  const statements = [];
  for (const group of groups.values()) {
    const parsed = scannedStatement(group);
    if (parsed) statements.push(parsed);
    else
      group
        .filter((page) => page.kind !== 'anlage')
        .forEach((page) => skippedPages.push(page.page));
  }
  return { statements, skippedPages };
}
