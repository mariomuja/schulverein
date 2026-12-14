import { createHmac } from 'crypto';
import { cleanIban } from './iban.mjs';

function key() {
  const decoded = Buffer.from(process.env.MEMBER_DATA_KEY ?? '', 'base64');
  if (decoded.length !== 32) throw new Error('MEMBER_DATA_KEY fehlt');
  return decoded;
}

function fold(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('de');
}

function emails(value) {
  return String(value ?? '')
    .split(/[;,\s]+/)
    .map((part) => fold(part))
    .filter((part) => part.includes('@'));
}

export function blindDigest(kind, value) {
  const text = String(value ?? '');
  if (!text) return '';
  return createHmac('sha256', key()).update(`${kind}:${text}`).digest('hex');
}

function holderVariants(data) {
  const holder = fold(data?.accountHolder);
  const given = fold(data?.givenName);
  const family = fold(data?.familyName);
  const forward = [given, family].filter(Boolean).join(' ');
  const reverse = [family, given].filter(Boolean).join(' ');
  const listed = family && given ? fold(`${family}, ${given}`) : '';
  return [...new Set([holder, forward, reverse, listed].filter(Boolean))];
}

export function memberLookupKeys(data) {
  const keys = [];
  for (const email of emails(data?.email)) {
    keys.push({ kind: 'email', digest: blindDigest('email', email) });
  }
  const iban = cleanIban(data?.iban);
  if (iban) keys.push({ kind: 'iban', digest: blindDigest('iban', iban) });
  for (const variant of holderVariants(data)) {
    keys.push({ kind: 'holder', digest: blindDigest('holder', variant) });
  }
  const given = fold(data?.givenName);
  const family = fold(data?.familyName);
  if (given && family) {
    keys.push({ kind: 'name', digest: blindDigest('name', `${given}\n${family}`) });
  }
  return keys;
}

export function lookupDigest(kind, value) {
  if (kind === 'email') {
    const email = fold(value);
    return email.includes('@') ? blindDigest('email', email) : '';
  }
  if (kind === 'iban') {
    const iban = cleanIban(value);
    return iban ? blindDigest('iban', iban) : '';
  }
  if (kind === 'holder') {
    const holder = fold(value);
    return holder ? blindDigest('holder', holder) : '';
  }
  if (kind === 'name') {
    const given = fold(value?.givenName);
    const family = fold(value?.familyName);
    return given && family ? blindDigest('name', `${given}\n${family}`) : '';
  }
  return '';
}
