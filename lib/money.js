export function parseEuroToCents(raw) {
  let value = String(raw ?? '')
    .trim()
    .replace(/\s/g, '')
    .replaceAll('€', '');
  if (!value) return null;

  const germanGrouped = /^\d{1,3}(?:\.\d{3})+,\d{1,2}$/;
  const commaGrouped = /^\d{1,3}(?:,\d{3})+\.\d{1,2}$/;
  const plain = /^\d+(?:[.,]\d{1,2})?$/;
  if (!germanGrouped.test(value) && !commaGrouped.test(value) && !plain.test(value)) {
    return null;
  }

  if (germanGrouped.test(value)) {
    value = value.replace(/\./g, '').replace(',', '.');
  } else if (commaGrouped.test(value)) {
    value = value.replace(/,/g, '');
  } else {
    value = value.replace(',', '.');
  }

  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100);
}

export function formatEuro(cents) {
  return new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatGermanDate(isoDate) {
  if (!isoDate) return '';
  const [year, month, day] = String(isoDate).split('T')[0].split('-');
  if (!year || !month || !day) return '';
  return `${day}.${month}.${year.slice(-2)}`;
}

export function formatGermanDateTime(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}
