import { formatEuro } from './money.js';
import { cleanPurpose } from './purpose.mjs';

export const openingLedgerBalanceCents = 2570455;

export function ledgerBalanceAfterImport(balanceCents, entries) {
  const start = Number(balanceCents);
  let next = Number.isFinite(start) ? start : openingLedgerBalanceCents;
  for (const entry of entries ?? []) {
    const cents = Number(entry?.amountCents);
    if (!Number.isFinite(cents)) continue;
    next += entry.kind === 'income' ? cents : -cents;
  }
  return next;
}

export function ledgerBalanceNotice(appBalanceCents, statementBalanceCents) {
  const app = Number(appBalanceCents);
  const statement = Number(statementBalanceCents);
  if (!Number.isFinite(app) || !Number.isFinite(statement) || app === statement) return '';
  return `Hinweis: Der berechnete Kontostand ${ledgerAmountLabel(app)} entspricht nicht dem Saldo auf dem Kontoauszug (${ledgerAmountLabel(statement)}).`;
}

export function ledgerBalanceDateLabel(value) {
  const raw = value instanceof Date ? '' : String(value ?? '').slice(0, 10);
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const date = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12))
    : value instanceof Date
      ? value
      : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function ledgerSummaryLines(balances = {}) {
  const source = balances && typeof balances === 'object' ? balances : {};
  const line = (label, cents, on) => {
    const amount = Number(cents);
    if (!Number.isFinite(amount)) return `${label}:`;
    const dated = ledgerBalanceDateLabel(on);
    const text = `${label}: ${ledgerAmountLabel(amount)}`;
    return dated ? `${text} (${dated})` : text;
  };
  return [
    line('Hauptkonto', source.currentCents, source.currentOn),
    line('Termingeld 6 Monate', source.termingeld6Cents, source.termingeld6On),
    line('Termingeld 3 Monate', source.termingeld3Cents, source.termingeld3On),
  ];
}

export function newerStatementBalance(storedOn, nextOn) {
  const next = String(nextOn ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(next)) return false;
  const stored = String(storedOn ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(stored)) return true;
  return next > stored;
}

/** Club bank accounts used in ledger imports and Freistellung Vermögen. */
export const clubLedgerAccounts = [
  { accountNumber: '31838740', kind: 'hauptkonto', label: 'Hauptkonto' },
  { accountNumber: '3031838740', kind: 'termingeld6', label: 'Termingeld 6 Monate' },
  { accountNumber: '3031838741', kind: 'termingeld3', label: 'Termingeld 3 Monate' },
  { accountNumber: '1015453600', kind: 'sparkonto', label: 'SparKonto - aufgelöst' },
];

const accountLabels = Object.fromEntries(
  clubLedgerAccounts.map((account) => [account.accountNumber, account.label])
);

export const preferredLedgerAccount = '31838740';

export function initialLedgerAccount(accounts) {
  const list = (Array.isArray(accounts) ? accounts : [])
    .map((account) => String(account ?? ''))
    .filter(Boolean);
  if (list.includes(preferredLedgerAccount)) return preferredLedgerAccount;
  return list[0] ?? '';
}

export const closedSparkontoAccount = clubLedgerAccounts.find(
  (account) => account.kind === 'sparkonto'
)?.accountNumber;

/** Gleicher Wortlaut wie der Hinweis am Anfang dieses Kontos im Finanzamt-Bericht. */
export const closedSparkontoNotice =
  'Diese Konto wurde am 28.04.2024 aufgelöst. Das Guthaben wurde auf Konto 31838740 gutgeschrieben.';

/** Aufgelöstes Sparkonto steht in der Kontenauswahl hinter den übrigen Konten. */
export function compareLedgerAccounts(left, right) {
  const rank = (value) => (String(value ?? '') === closedSparkontoAccount ? 1 : 0);
  const byClosed = rank(left) - rank(right);
  if (byClosed !== 0) return byClosed;
  return String(left ?? '').localeCompare(String(right ?? ''), 'de', { numeric: true });
}

export function selectedLedgerAccount(accounts, requested) {
  const list = (Array.isArray(accounts) ? accounts : [])
    .map((account) => String(account ?? ''))
    .filter(Boolean);
  const raw = Array.isArray(requested) ? requested[0] : requested;
  const query = String(raw ?? '').trim();
  if (/^\d{6,12}$/.test(query) && list.includes(query)) return query;
  return initialLedgerAccount(list);
}

export function ledgerAccountLabel(accountNumber) {
  const number = String(accountNumber ?? '');
  const label = accountLabels[number];
  return label ? `${number} (${label})` : number;
}

export const ledgerSummaries = ledgerSummaryLines();

export function ledgerDateLabel(isoDate) {
  const [year, month, day] = String(isoDate ?? '')
    .split('T')[0]
    .split('-');
  if (!year || !month || !day) return '';
  const shownYear = /^20\d{2}$/.test(year) ? year.slice(2) : year;
  return `${day}.${month}.${shownYear}`;
}

function ledgerFullDateLabel(isoDate) {
  const [year, month, day] = String(isoDate ?? '')
    .split('T')[0]
    .split('-');
  if (!year || !month || !day) return '';
  return `${day}.${month}.${year}`;
}

export function ledgerAmountLabel(cents) {
  const amount = Number(cents);
  if (!Number.isFinite(amount)) return '';
  return `${formatEuro(amount)} EUR`;
}

export function ledgerPurposeLabel(purpose) {
  return cleanPurpose(purpose) || 'Buchung';
}

export function ledgerMatches(entry, query) {
  const needle = String(query ?? '')
    .trim()
    .toLocaleLowerCase('de');
  if (!needle) return true;
  const purpose = ledgerPurposeLabel(entry.purpose);
  const haystack = [
    ledgerDateLabel(entry.bookedOn),
    ledgerFullDateLabel(entry.bookedOn),
    String(entry.statementNumber ?? ''),
    purpose,
    ledgerAmountLabel(entry.amountCents),
  ]
    .join(' ')
    .toLocaleLowerCase('de');
  return haystack.includes(needle);
}

export function sortLedgerEntries(entries, key, direction) {
  const factor = direction === 'asc' ? 1 : -1;
  return [...entries].sort((left, right) => {
    if (key === 'purpose') {
      const compared = ledgerPurposeLabel(left.purpose).localeCompare(
        ledgerPurposeLabel(right.purpose),
        'de',
        { sensitivity: 'base' }
      );
      if (compared !== 0) return compared * factor;
    }
    if (key === 'amount') {
      const compared = Number(left.amountCents) - Number(right.amountCents);
      if (Number.isFinite(compared) && compared !== 0) return compared * factor;
    }
    if (key === 'statement') {
      const compared = String(left.statementNumber ?? '').localeCompare(
        String(right.statementNumber ?? ''),
        'de',
        { numeric: true }
      );
      if (compared !== 0) return compared * factor;
    }
    if (left.bookedOn !== right.bookedOn) return left.bookedOn < right.bookedOn ? -factor : factor;
    return (Number(left.id) - Number(right.id)) * factor;
  });
}
