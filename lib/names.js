export function splitListedName(value) {
  const text = String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  const comma = text.indexOf(',');
  if (comma < 0) return null;
  const familyName = text.slice(0, comma).trim().replace(/\s+/g, ' ');
  const givenName = text
    .slice(comma + 1)
    .trim()
    .replace(/\s+/g, ' ');
  if (!familyName || !givenName || familyName.length > 80 || givenName.length > 80) return null;
  return { familyName, givenName };
}

const nameParticles = new Set([
  'von',
  'van',
  'de',
  'da',
  'di',
  'du',
  'zu',
  'zum',
  'zur',
  'der',
  'den',
  'ten',
  'ter',
  'und',
  'u.',
  'u',
]);

export function consistentName(value) {
  const text = String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!text) return '';
  let seenWord = false;
  return text
    .split(/(\s+|-|\+|\/|&)/)
    .map((part) => {
      if (!part || /^(\s+|-|\+|\/|&)$/.test(part)) return part;
      const lower = part.toLocaleLowerCase('de');
      const capped = lower.charAt(0).toLocaleUpperCase('de') + lower.slice(1);
      const next =
        nameParticles.has(lower) && (seenWord || text.split(/\s+/).length > 1) ? lower : capped;
      seenWord = true;
      return next;
    })
    .join('');
}

export function readAccountHolder(value) {
  const accountHolder = String(value ?? '').trim();
  if (!accountHolder || accountHolder.length > 170) return '';
  return accountHolder;
}

function foldLabel(value) {
  return String(value ?? '')
    .toLocaleLowerCase('de')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function accountHolderIsBank(holder, bankName = '') {
  const person = foldLabel(holder);
  const bank = foldLabel(bankName);
  if (!person) return false;
  if (bank && (person === bank || person.includes(bank))) return true;
  const words = person.split(' ');
  if (
    words.some(
      (word) =>
        word === 'bank' ||
        word.endsWith('bank') ||
        word === 'sparkasse' ||
        word.includes('sparkasse')
    )
  ) {
    return true;
  }
  if (!bank) return false;
  return bank
    .split(' ')
    .filter((word) => word.length >= 5)
    .some((word) => words.includes(word));
}

export function listedName(familyName, givenName) {
  const family = String(familyName ?? '').trim();
  const given = String(givenName ?? '').trim();
  if (family && given) return `${family}, ${given}`;
  return family || given;
}

export function listedAccountHolder(value) {
  const text = String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!text) return '';
  const listed = splitListedName(text);
  if (listed) return `${listed.familyName}, ${listed.givenName}`;
  const parts = text.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return text;
  return `${parts.at(-1)}, ${parts.slice(0, -1).join(' ')}`;
}

export function familyNameFromHolder(value) {
  const listed = splitListedName(value);
  if (listed) return listed.familyName;
  const parts = String(value ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return parts.at(-1) ?? '';
}

export function filingName(member) {
  const familyName = String(member?.familyName ?? '').trim();
  if (familyName) return familyName;
  return familyNameFromHolder(member?.accountHolder);
}

export function givenName(name) {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length < 2) return parts.join(' ');
  return parts.slice(0, -1).join(' ');
}

export function hasGivenAndFamilyName(name) {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return parts.length >= 2;
}
