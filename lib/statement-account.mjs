export function accountNumberFromName(name) {
  const base = String(name ?? '')
    .split(/[/\\]/)
    .pop();
  const match = base.match(/^(\d{6,12})_/);
  return match ? match[1] : '';
}

export function statementsForAccount(files, account) {
  const selected = String(account ?? '');
  if (!/^\d{6,12}$/.test(selected)) return [];
  return (Array.isArray(files) ? files : []).filter(
    (file) => accountNumberFromName(file?.name) === selected
  );
}
