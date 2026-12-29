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

function statementParts(number) {
  const match = /^(\d{2,3})\/(\d{4})$/.exec(statementLabel(number));
  if (!match) return null;
  return { n: Number(match[1]), year: Number(match[2]) };
}

function consecutiveStatements(left, right) {
  const from = statementParts(left);
  const to = statementParts(right);
  if (!from || !to) return false;
  if (from.year === to.year) return to.n === from.n + 1;
  return from.n === 12 && to.year === from.year + 1 && to.n === 1;
}

function missingStatementLabels(left, right) {
  const from = statementParts(left);
  const to = statementParts(right);
  if (!from || !to || from.year !== to.year || to.n <= from.n + 1) return [];
  const labels = [];
  for (let number = from.n + 1; number < to.n; number += 1) {
    labels.push(statementNumberLabel(`${number}/${from.year}`));
  }
  return labels;
}

function statementBalance(row) {
  return {
    statementNumber: statementLabel(row.statementNumber),
    openingCents: cents(row.openingCents),
    openingOn: String(row.openingOn ?? '').slice(0, 10),
    closingCents: cents(row.closingCents),
    closingOn: String(row.closingOn ?? '').slice(0, 10),
  };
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
  const jump = euro(Math.abs(difference));
  if (from && to && consecutiveStatements(left.statementNumber, right.statementNumber)) {
    return `Die Auszüge ${from} und ${to} folgen aufeinander. In Auszug ${from} und/oder Auszug ${to} fehlt etwas. Der Kontostand springt um ${jump}.`;
  }
  if (from && to) {
    const missing = missingStatementLabels(left.statementNumber, right.statementNumber);
    if (missing.length === 1) {
      return `Zwischen Auszug ${from} und Auszug ${to} fehlt Auszug ${missing[0]}. Der Kontostand springt um ${jump}.`;
    }
    if (missing.length > 1) {
      return `Zwischen Auszug ${from} und Auszug ${to} fehlen die Auszüge ${missing.join(', ')}. Der Kontostand springt um ${jump}.`;
    }
    return `Zwischen Auszug ${from} und Auszug ${to} folgen die Auszugsnummern nicht aufeinander. Der Kontostand springt um ${jump}.`;
  }
  return `Zwischen zwei Auszügen springt der Kontostand um ${jump}.`;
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
        statements: [statementBalance(previous), statementBalance(next)],
      });
    }
  }
  return notices;
}
