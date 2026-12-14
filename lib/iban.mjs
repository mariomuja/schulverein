// SEPA-Länder, die die VR Bank in Holstein eG (Filiale Norderstedt) per Lastschrift verarbeitet.
// Im EWR reicht die IBAN. Außerhalb des EWR braucht die Bank zusätzlich den BIC.
// n = Ziffer, a = Buchstabe, c = Buchstabe oder Ziffer. Die Länge ist die des BBAN.
const characterClass = { n: '\\d', a: '[A-Z]', c: '[A-Z0-9]' };

function countrySpec(pattern, eea) {
  const shape = pattern.replace(/([nac])(\d+)/g, (_, kind, count) => kind.repeat(Number(count)));
  let source = '^';
  for (let index = 0; index < shape.length;) {
    const kind = shape[index];
    let end = index + 1;
    while (end < shape.length && shape[end] === kind) end += 1;
    source += `${characterClass[kind]}{${end - index}}`;
    index = end;
  }
  return { shape, body: new RegExp(`${source}$`), eea, length: shape.length + 4 };
}

const sepaBodies = {
  AD: countrySpec('n8c12', false),
  AL: countrySpec('n8c16', false),
  AT: countrySpec('n16', true),
  AX: countrySpec('n14', true),
  BE: countrySpec('n12', true),
  BG: countrySpec('a4n6c8', true),
  BL: countrySpec('n10c11n2', true),
  CH: countrySpec('n5c12', false),
  CY: countrySpec('n8c16', true),
  CZ: countrySpec('n20', true),
  DE: countrySpec('n18', true),
  DK: countrySpec('n14', true),
  EE: countrySpec('n16', true),
  ES: countrySpec('n20', true),
  FI: countrySpec('n14', true),
  FR: countrySpec('n10c11n2', true),
  GB: countrySpec('a4n14', false),
  GF: countrySpec('n10c11n2', true),
  GI: countrySpec('a4c15', false),
  GP: countrySpec('n10c11n2', true),
  GR: countrySpec('n7c16', true),
  HR: countrySpec('n17', true),
  HU: countrySpec('n24', true),
  IE: countrySpec('a4n14', true),
  IS: countrySpec('n22', true),
  IT: countrySpec('a1n10c12', true),
  LI: countrySpec('n5c12', true),
  LT: countrySpec('n16', true),
  LU: countrySpec('n3c13', true),
  LV: countrySpec('a4c13', true),
  MC: countrySpec('n10c11n2', false),
  MD: countrySpec('c20', false),
  ME: countrySpec('n18', false),
  MF: countrySpec('n10c11n2', true),
  MK: countrySpec('n3c10n2', false),
  MQ: countrySpec('n10c11n2', true),
  MT: countrySpec('a4n5c18', true),
  NL: countrySpec('a4n10', true),
  NO: countrySpec('n11', true),
  PL: countrySpec('n24', true),
  PM: countrySpec('n10c11n2', true),
  PT: countrySpec('n21', true),
  RE: countrySpec('n10c11n2', true),
  RO: countrySpec('a4c16', true),
  RS: countrySpec('n18', false),
  SE: countrySpec('n20', true),
  SI: countrySpec('n15', true),
  SK: countrySpec('n20', true),
  SM: countrySpec('a1n10c12', false),
  VA: countrySpec('n18', false),
  YT: countrySpec('n10c11n2', true),
};

function shapeAccepts(shape, body) {
  const length = Math.min(body.length, shape.length);
  for (let index = 0; index < length; index += 1) {
    const kind = shape[index];
    const char = body[index];
    const digit = char >= '0' && char <= '9';
    const letter = char >= 'A' && char <= 'Z';
    if (kind === 'n' && !digit) return false;
    if (kind === 'a' && !letter) return false;
  }
  return body.length <= shape.length;
}

function checksumOk(iban) {
  const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`;
  let remainder = 0;
  for (const char of rearranged) {
    const digits = char >= 'A' && char <= 'Z' ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

export function cleanIban(value) {
  return String(value ?? '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
}

export function ibanEntryState(value) {
  const raw = String(value ?? '');
  if (raw.trim() === '') return 'empty';
  const iban = cleanIban(raw);
  if (!iban || !/^[A-Z]/.test(iban)) return 'invalid';
  if (iban.length === 1) return 'partial';
  const country = iban.slice(0, 2);
  if (!/^[A-Z]{2}$/.test(country)) return 'invalid';
  const spec = sepaBodies[country];
  if (!spec) return 'invalid';
  if (iban.length > 2 && !/^\d+$/.test(iban.slice(2, Math.min(4, iban.length)))) return 'invalid';
  if (iban.length > spec.length) return 'invalid';
  if (!shapeAccepts(spec.shape, iban.slice(4))) return 'invalid';
  if (iban.length < spec.length) return 'partial';
  if (!spec.body.test(iban.slice(4)) || !checksumOk(iban)) return 'invalid';
  return 'valid';
}

export function sepaIbanParts(value) {
  if (ibanEntryState(value) !== 'valid') return null;
  const iban = cleanIban(value);
  const spec = sepaBodies[iban.slice(0, 2)];
  return { iban, country: iban.slice(0, 2), eea: spec.eea };
}

export function validSepaIban(value) {
  return Boolean(sepaIbanParts(value));
}

export function validGermanIban(value) {
  const parts = sepaIbanParts(value);
  return Boolean(parts && parts.country === 'DE');
}

export function germanIbanParts(value) {
  const parts = sepaIbanParts(value);
  if (!parts || parts.country !== 'DE') return null;
  return {
    country: parts.country,
    bankCode: parts.iban.slice(4, 12),
  };
}

export function maskIban(value) {
  const iban = cleanIban(value);
  if (iban.length < 8) return '';
  return `${iban.slice(0, 4)} •••• ${iban.slice(-4)}`;
}

const ibanCandidate = /[A-Za-z]{2}[ \u00a0]*\d{2}(?:[ \u00a0]*[A-Za-z0-9]){10,40}/g;

export function hideIbans(value) {
  return String(value ?? '')
    .replace(ibanCandidate, (token) => {
      const compact = cleanIban(token);
      for (let length = Math.min(compact.length, 34); length >= 15; length -= 1) {
        if (!validSepaIban(compact.slice(0, length))) continue;
        let seen = 0;
        let index = 0;
        while (index < token.length && seen < length) {
          if (/[A-Za-z0-9]/.test(token[index])) seen += 1;
          index += 1;
        }
        return token.slice(index);
      }
      return token;
    })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.])/g, '$1')
    .trim();
}
