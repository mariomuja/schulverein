import { creditorId, mandateReference } from './mandate.mjs';

export const mandateProofTitle = 'Nachweis des SEPA-Lastschriftmandats';

export const mandateProofExplanation = [
  'Dieses Dokument hält das SEPA-Lastschriftmandat fest, das das Mitglied beim Beitritt erteilt hat. Der Verein legt es vor, wenn eine Lastschrift als unberechtigt zurückgegeben wird und das Kreditinstitut das Mandat sehen will.',
  'Die Mitgliedschaft wird erst gespeichert, nachdem ein einmaliger Link an die unten genannte E-Mail-Adresse gesendet wurde. Über diesen Link hat das Mitglied den Button „zahlungspflichtig bestellen“ betätigt. Damit hat es die E-Mail-Adresse bestätigt, den wiedergegebenen Mandatstext angenommen und der jährlichen Zahlung des Mitgliedsbeitrags zugestimmt.',
  'Der Link war danach ungültig und wird nicht aufbewahrt. Gespeichert sind der Mandatstext und der Zeitpunkt der Bestätigung. Eine handschriftliche Unterschrift liegt nicht vor. Die Zustimmung ist diese elektronische Bestätigung.',
].join('\n\n');

const clubLines = [
  'Schulverein des Gymnasiums Heidberg e.V.',
  'Fritz-Schumacher-Allee 200',
  '22417 Hamburg',
];

function acceptedLabel(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const pick = (type) => parts.find((part) => part.type === type).value;
  return `${pick('day')}.${pick('month')}.${pick('year')}, ${pick('hour')}:${pick('minute')} Uhr`;
}

function fullDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').slice(0, 10));
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const iso = new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
  if (iso !== `${match[1]}-${match[2]}-${match[3]}`) return '';
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function spacedIban(value) {
  const compact = String(value ?? '')
    .replace(/\s+/g, '')
    .toUpperCase();
  if (!compact) return '';
  return compact.replace(/(.{4})(?=.)/g, '$1 ');
}

export function mandateProofDocument(member) {
  const acceptedOn = acceptedLabel(member?.mandateAcceptedAt);
  const mandateText = String(member?.mandateText ?? '').trim();
  const holder = String(member?.accountHolder ?? '').trim();
  const iban = spacedIban(member?.iban);
  const reference = mandateReference(member?.memberNumber);
  if (!acceptedOn || !mandateText || !holder || !iban || !reference) return null;
  const name =
    [member.givenName, member.familyName]
      .map((part) => String(part ?? '').trim())
      .filter(Boolean)
      .join(' ') || holder;
  const email = String(member.email ?? '').trim();
  const joined = fullDate(member.joinedOn);
  return {
    title: mandateProofTitle,
    club: clubLines,
    creditorId,
    explanation: mandateProofExplanation,
    facts: [
      `Mitglied: ${name}`,
      `Mitgliedsnummer: ${String(member.memberNumber).trim()}`,
      `E-Mail-Adresse: ${email || 'nicht gespeichert'}`,
      `Kontoinhaber: ${holder}`,
      `IBAN: ${iban}`,
      `Mandatsreferenz: ${reference}`,
      'Zahlungsart: wiederkehrende Lastschrift',
      `Gläubiger-Identifikationsnummer: ${creditorId}`,
      `Eintritt: ${joined || 'nicht gespeichert'}`,
      `Bestätigt am: ${acceptedOn}`,
    ],
    mandateText,
  };
}
