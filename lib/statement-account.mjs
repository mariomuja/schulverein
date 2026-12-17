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

export function statementsForAccount(files, account, year = '') {
  const selected = String(account ?? '');
  if (!/^\d{6,12}$/.test(selected)) return [];
  const selectedYear = String(year ?? '');
  return (Array.isArray(files) ? files : []).filter((file) => {
    if (accountNumberFromName(file?.name) !== selected) return false;
    if (!selectedYear) return true;
    return statementYearFromName(file?.name) === selectedYear;
  });
}
