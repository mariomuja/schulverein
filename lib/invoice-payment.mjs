import { cleanIban, ibanEntryState } from './iban.mjs';

const looseIban = /(?:^|[^A-Za-z0-9])([A-Za-z]{2}[0-9OILOil]{2}(?:[ \t.-]*[A-Za-z0-9]){11,32})/g;

const holderLabels = [
  'kontoinhaberin',
  'kontoinhaber',
  'zahlungsempfaengerin',
  'zahlungsempfaenger',
  'zahlungsempfängerin',
  'zahlungsempfänger',
  'beguenstigte',
  'begünstigter',
  'account holder',
  'empfaengerin',
  'empfaenger',
  'empfängerin',
  'empfänger',
];

function repairIban(value) {
  const cleaned = cleanIban(value);
  if (!/^[A-Z]{2}/.test(cleaned)) return '';
  const repaired = `${cleaned.slice(0, 2)}${cleaned.slice(2).replace(/[OIL]/g, (char) => (char === 'O' ? '0' : '1'))}`;
  const max = Math.min(repaired.length, 34);
  for (let length = max; length >= 15; length -= 1) {
    const candidate = repaired.slice(0, length);
    if (ibanEntryState(candidate) === 'valid') return candidate;
  }
  return '';
}

function holderNear(source, ibanIndex) {
  const window = source.slice(Math.max(0, ibanIndex - 600), ibanIndex);
  const lower = window.toLocaleLowerCase('de');
  let bestEnd = -1;
  let bestLabel = '';
  for (const label of holderLabels) {
    const at = lower.lastIndexOf(label);
    if (at < 0) continue;
    const end = at + label.length;
    if (end > bestEnd || (end === bestEnd && label.length > bestLabel.length)) {
      bestEnd = end;
      bestLabel = label;
    }
  }
  if (bestEnd < 0) return '';
  const after = window.slice(bestEnd).replace(/^[\s:–\-./]+/, '');
  const line = after
    .split(/\r?\n/)
    .map((part) => part.split(/\bIBAN\b/i)[0].trim())
    .find((part) => part && !/^(iban|bic|bank|konto)\b/i.test(part));
  if (!line) return '';
  const cleaned = withoutLiability(line.replace(/\s+/g, ' ').replace(/[,:;]+$/, '')).slice(0, 170);
  if (cleaned.length < 2 || ibanEntryState(cleaned) === 'valid') return '';
  return cleaned;
}

function withoutLiability(name) {
  return String(name ?? '')
    .replace(
      /\s*\(\s*(?:haftungsbeschr(?:änkt|aenkt|ankt)?\.?|mit\s+beschr(?:änkter|aenkter|ankter)\s+haftung|with\s+limited\s+liability|limited\s+liability)\s*\)/gi,
      ''
    )
    .replace(/\s+haftungsbeschr(?:änkt|aenkt|ankt)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const legalForm = /\b(?:ggmbh|gmbh|gug|mbh|ug|ag|e\.?\s?v\.|kg|ohg|gbr|stiftung)\b/i;
const stopWord =
  /^(?:der|die|das|den|dem|des|bei|auf|für|fur|von|vom|und|am|im|zur|zum|konto|unserer|unsere|wir|bitten|um|überweisung|ueberweisung|an|in)$/i;

function nameAtLegalForm(text) {
  const form = text.match(legalForm);
  if (!form || form.index == null) return text;
  const after = text.slice(form.index + form[0].length);
  const end = /^\s+(?:bei|auf|für|fur|und|in|der|die|das|an|von)\b/i.test(after)
    ? form.index + form[0].length
    : text.length;
  const head = text.slice(0, form.index).trim().split(/\s+/).filter(Boolean);
  const kept = [];
  for (let index = head.length - 1; index >= 0; index -= 1) {
    const word = head[index].replace(/[,:;]+$/g, '');
    if (!word || stopWord.test(word)) break;
    kept.unshift(word);
    if (kept.length >= 6) break;
  }
  return `${kept.join(' ')} ${text.slice(form.index, end).trim()}`.replace(/\s+/g, ' ').trim();
}

function companyName(line) {
  const text = String(line ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!legalForm.test(text)) return '';
  if (/^(iban|bic|bank|konto)\b/i.test(text)) return '';
  const street = text.search(
    /\s+[·•|+]\s+|\s+-\s+(?=\d{5}\b|\S*(?:straße|strasse|str\.|weg|allee|platz|gasse)\b)/i
  );
  const name = nameAtLegalForm(
    withoutLiability((street > 0 ? text.slice(0, street) : text).replace(/[,:;]+$/, '').trim())
  );
  if (name.length < 3 || name.length > 170 || ibanEntryState(name) === 'valid') return '';
  return name;
}

export function providerFromText(text) {
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const name = companyName(line);
    if (name) return name;
  }
  return '';
}

function addIban(found, seen, raw, index) {
  const iban = repairIban(raw);
  if (!iban || seen.has(iban)) return;
  seen.add(iban);
  found.push({ iban, index });
}

export function paymentFromInvoiceText(text, options = {}) {
  const source = String(text ?? '').replace(/\u00a0/g, ' ');
  const found = [];
  const seen = new Set();
  for (const match of source.matchAll(
    /iban[\s.:/-]{0,8}([A-Za-z]{2}(?:[\s.-]*[A-Za-z0-9]){12,40})/gi
  )) {
    addIban(found, seen, match[1], (match.index ?? 0) + match[0].length - match[1].length);
  }
  for (const match of source.matchAll(/\bDE(?:[\s.-]*[0-9OIL]){18,24}/gi)) {
    addIban(found, seen, match[0], match.index ?? 0);
  }
  for (const match of source.matchAll(looseIban)) {
    addIban(found, seen, match[1], (match.index ?? 0) + match[0].length - match[1].length);
  }
  if (!found.length) return null;
  const labeledAt = source.toLocaleLowerCase('de').lastIndexOf('iban');
  const chosen =
    labeledAt >= 0 ? (found.find((item) => item.index >= labeledAt) ?? found[0]) : found[0];
  return {
    iban: chosen.iban,
    holder:
      holderNear(source, chosen.index) || (options.seekProvider ? providerFromText(source) : ''),
    several: found.length > 1,
  };
}
