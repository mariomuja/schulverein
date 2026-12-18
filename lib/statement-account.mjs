import { retiredLedgerYear } from './finanzamt-bericht-years.mjs';

export function accountNumberFromName(name) {
  const base = String(name ?? '')
    .split(/[/\\]/)
    .pop();
  const match = base.match(/^(\d{6,12})_/);
  return match ? match[1] : '';
}

/** Year is the second underscore-separated field of the bank filename. */
export function statementYearFromName(name) {
  const base = String(name ?? '')
    .split(/[/\\]/)
    .pop();
  const year = String(base.split('_')[1] ?? '');
  if (!/^\d{4}$/.test(year)) return '';
  const number = Number(year);
  if (number < 1990 || number > 2100) return '';
  return year;
}

function listedValues(file, field, pattern) {
  return String(file?.[field] ?? '')
    .split(/[\s,]+/)
    .filter((value) => pattern.test(value));
}

function statementIdentityFromName(name) {
  const base = String(name ?? '')
    .split(/[/\\]/)
    .pop();
  const bank = base.match(/^(\d{6,12})_(\d{4})_Nr\.(\d{1,3})(?:\D|$)/i);
  if (bank) return { account: bank[1], year: bank[2], number: String(Number(bank[3])) };
  const auszug = base.match(/Auszug\s+(\d{1,3})-(\d{4})/i);
  const account = base.match(/(\d{6,12})/);
  if (auszug && account) {
    return { account: account[1], year: auszug[2], number: String(Number(auszug[1])) };
  }
  return null;
}

/** Datei zum Konto und zur Auszugnummer. Ein Einzelauszug gewinnt vor einer Sammeldatei. */
export function statementFileFor(files, accountNumber, statementNumber) {
  const match = /^(\d{1,3})\/(\d{4})$/.exec(String(statementNumber ?? '').trim());
  if (!match) return null;
  const number = String(Number(match[1]));
  const year = match[2];
  const account = String(accountNumber ?? '');
  const list = Array.isArray(files) ? files : [];
  const exact = list.filter((file) => {
    const identity = statementIdentityFromName(file?.name);
    return identity?.account === account && identity.year === year && identity.number === number;
  });
  const canonical = exact.find((file) => {
    const base = String(file?.name ?? '')
      .split(/[/\\]/)
      .pop();
    return /^(\d{6,12})_(\d{4})_Nr\.\d{1,3}(?:\D|$)/i.test(base);
  });
  if (canonical) return canonical;
  if (exact.length) return exact[0];
  return (
    list.find((file) => {
      if (statementIdentityFromName(file?.name)) return false;
      const accounts = listedValues(file, 'accountNumbers', /^\d{6,12}$/);
      const years = listedValues(file, 'statementYears', /^\d{4}$/);
      const accountOk = accounts.length
        ? accounts.includes(account)
        : accountNumberFromName(file?.name) === account;
      if (!accountOk) return false;
      return years.length ? years.includes(year) : statementYearFromName(file?.name) === year;
    }) ?? null
  );
}

/** Auszüge eines Kontos, neuestes Jahr zuerst, darin aufsteigend nach Nummer. */
export function statementCatalog({ files, closings, entries, accountNumber }) {
  const account = String(accountNumber ?? '');
  const seen = new Map();
  const add = (raw) => {
    const match = /^(\d{1,3})\/(\d{4})$/.exec(String(raw ?? '').trim());
    if (!match) return;
    const number = Number(match[1]);
    const year = Number(match[2]);
    if (!Number.isInteger(number) || number < 1 || year < 1990 || year > 2100) return;
    if (year === retiredLedgerYear) return;
    const key = `${year}:${number}`;
    if (seen.has(key)) return;
    const label = `${String(number).padStart(2, '0')}/${year}`;
    seen.set(key, {
      year,
      number,
      label,
      file: statementFileFor(files, account, label),
    });
  };
  for (const file of Array.isArray(files) ? files : []) {
    const identity = statementIdentityFromName(file?.name);
    if (identity?.account === account) add(`${identity.number}/${identity.year}`);
  }
  for (const row of Array.isArray(closings) ? closings : []) {
    if (String(row?.accountNumber ?? '') === account) add(row?.statementNumber);
  }
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (String(entry?.accountNumber ?? '') === account) add(entry?.statementNumber);
  }
  return [...seen.values()].sort(
    (left, right) => right.year - left.year || left.number - right.number
  );
}

export function statementsForAccount(files, account, year = '') {
  const selected = String(account ?? '');
  if (!/^\d{6,12}$/.test(selected)) return [];
  const selectedYear = String(year ?? '');
  return (Array.isArray(files) ? files : []).filter((file) => {
    const accounts = listedValues(file, 'accountNumbers', /^\d{6,12}$/);
    const matchesAccount = accounts.length
      ? accounts.includes(selected)
      : accountNumberFromName(file?.name) === selected;
    if (!matchesAccount) return false;
    if (!selectedYear) return true;
    const years = listedValues(file, 'statementYears', /^\d{4}$/);
    if (years.length) return years.includes(selectedYear);
    return statementYearFromName(file?.name) === selectedYear;
  });
}
