import { statementNumberLabel } from './ledger-view.mjs';
import { formatEuro } from './money.js';

function cents(value) {
  if (value == null || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

function movement(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
}

function euro(amount) {
  return `${formatEuro(amount)} EUR`;
}

function statementLabel(number) {
  return statementNumberLabel(number);
}

function sortKey(row) {
  const on = String(row.openingOn || row.closingOn || '');
  const dated = /^\d{4}-\d{2}-\d{2}$/.test(on) ? on : '9999-99-99';
  const match = String(row.statementNumber ?? '').match(/^(\d+)\/(\d{4})$/);
  const year = match ? Number(match[2]) : 9999;
  const number = match ? Number(match[1]) : 999;
  return [dated, year, number];
}

function compareRows(left, right) {
  const a = sortKey(left);
  const b = sortKey(right);
  if (a[0] !== b[0]) return a[0].localeCompare(b[0]);
  if (a[1] !== b[1]) return a[1] - b[1];
  return a[2] - b[2];
}

function incompleteText(row, expected, closing) {
  const number = statementLabel(row.statementNumber);
  const head = number
    ? `Auszug ${number} ist unvollständig gelesen.`
    : 'Ein Auszug ist unvollständig gelesen.';
  return `${head} Alter Kontostand plus Buchungen ergeben ${euro(expected)}, der Auszug nennt ${euro(closing)}.`;
}

function gapText(left, right, difference) {
  const from = statementLabel(left.statementNumber);
  const to = statementLabel(right.statementNumber);
  const head =
    from && to
      ? `Zwischen Auszug ${from} und Auszug ${to} fehlt ein Auszug.`
      : 'Zwischen zwei Auszügen fehlt ein Auszug.';
  return `${head} Der Kontostand springt um ${euro(Math.abs(difference))}.`;
}

/**
 * Kontostände prüfen die Auszüge. Eine Lücke bleibt ein Hinweis und wird keine Buchung.
 * @param {Array<{ accountNumber?: string, statementNumber?: string, openingCents?: number, openingOn?: string, closingCents?: number, closingOn?: string, incomeCents?: number, expenseCents?: number }>} rows
 */
export function statementBalanceNotices(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const byAccount = new Map();
  for (const row of list) {
    const accountNumber = String(row?.accountNumber ?? '').trim();
    if (!accountNumber) continue;
    if (!byAccount.has(accountNumber)) byAccount.set(accountNumber, []);
    byAccount.get(accountNumber).push(row);
  }
  const notices = [];
  for (const [accountNumber, accountRows] of byAccount) {
    const ordered = [...accountRows].sort(compareRows);
    for (const row of ordered) {
      const opening = cents(row.openingCents);
      const closing = cents(row.closingCents);
      if (opening == null || closing == null) continue;
      const expected = opening + movement(row.incomeCents) - movement(row.expenseCents);
      if (expected !== closing) {
        notices.push({ accountNumber, text: incompleteText(row, expected, closing) });
      }
    }
    for (let index = 1; index < ordered.length; index += 1) {
      const previous = ordered[index - 1];
      const next = ordered[index];
      const closing = cents(previous.closingCents);
      const opening = cents(next.openingCents);
      if (closing == null || opening == null || opening === closing) continue;
      notices.push({
        accountNumber,
        text: gapText(previous, next, opening - closing),
      });
    }
  }
  return notices;
}
