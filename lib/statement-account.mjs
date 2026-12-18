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
