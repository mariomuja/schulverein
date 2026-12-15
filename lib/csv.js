import { sepaIbanParts } from './iban.mjs';
import { collectableMember } from './members.js';
import { creditorId, mandateReference } from './mandate.mjs';
import { formatEuro, formatGermanDate, formatGermanDateTime } from './money';
import { validBic } from './patterns.mjs';
import { isVoteParticipant, voterColumns } from './voters';

function cell(value) {
  const text = String(value ?? '');
  // Spreadsheet-/Formel-Injection verhindern: Ein führendes =, +, -, @,
  // Tabulator oder CR darf nicht als Formel interpretiert werden.
  const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  if (/[;"\n\r]/.test(guarded) || /^[=+\-@\t\r]/.test(text)) {
    return `"${guarded.replaceAll('"', '""')}"`;
  }
  return text;
}

function voteCell(application, writer) {
  if (!isVoteParticipant(application, writer.id)) return '';
  const decision = application.votes[writer.id];
  if (decision === 'yes') return 'Ja';
  if (decision === 'no') return 'Nein';
  return application.voting_closed ? '—' : '';
}

function writerHeading(writer) {
  return writer.role_label ? `${writer.name} (${writer.role_label})` : writer.name;
}

export function applicationsToCsv({ writers, applications }) {
  const columns = voterColumns(applications, writers);
  const header = [
    'Datum',
    'Antragsteller',
    'Zweck',
    'Höchstbetrag',
    'Belege',
    ...columns.map(writerHeading),
    'Genehmigt',
    'Abstimmung abgeschlossen',
    'Abgeschlossen am',
    'Abgeschlossen durch',
  ];
  const rows = applications.map((application) => [
    formatGermanDate(application.application_date),
    application.applicant,
    application.purpose,
    formatEuro(application.amount_cents),
    (application.files ?? []).map((file) => file.name).join(', '),
    ...columns.map((writer) => voteCell(application, writer)),
    application.approved ? 'Ja' : 'Nein',
    application.voting_closed ? 'Ja' : 'Nein',
    application.sealedAt ? formatGermanDateTime(application.sealedAt) : '',
    application.sealedByName ?? '',
  ]);

  const body = [header, ...rows].map((row) => row.map(cell).join(';')).join('\r\n');

  return `\uFEFF${body}\r\n`;
}

function fullDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) return '';
  const [year, month, day] = value.split('-');
  return `${day}.${month}.${year}`;
}

const sepaColumnCount = 215;
const creditorIban = 'DE54201901090031838740';
const creditorName = 'Schulverein des Gymnasium Heidberg';

function sepaLine(values) {
  return Array.from({ length: sepaColumnCount }, (_, index) => cell(values[index] ?? '')).join(';');
}

function memberOrder(left, right) {
  const leftNumber = Number(left.memberNumber);
  const rightNumber = Number(right.memberNumber);
  if (Number.isInteger(leftNumber) && Number.isInteger(rightNumber) && leftNumber !== rightNumber) {
    return leftNumber - rightNumber;
  }
  const family = String(left.familyName ?? '').localeCompare(String(right.familyName ?? ''), 'de');
  if (family) return family;
  return String(left.givenName ?? '').localeCompare(String(right.givenName ?? ''), 'de');
}

export function membersToSepaCsv(members, year, bicByIban = new Map()) {
  const header = sepaLine([
    'Bezeichnung',
    'Zahlungspflichtiger',
    'IBAN des Zahlungspflichtigen',
    'BIC',
    'Bei Kreditinstitut',
    'Betrag',
    'Verwendungszweck',
    'IBAN Zahlungsempfänger',
    'Zahlungsempfänger',
    'Mandatsreferenz',
    'Unterschrieben',
    'Ausführungsart',
    'Gläubiger ID Zahlungsempfänger',
  ]);
  const purpose = `Schulverein Beitrag ${year}`;
  const rows = members
    .filter((member) => {
      if (!collectableMember(member)) return false;
      const parts = sepaIbanParts(member.iban);
      if (!parts) return false;
      if (parts.eea) return true;
      return validBic(member.bic);
    })
    .sort(memberOrder)
    .map((member) => {
      const iban = String(member.iban).replace(/\s/g, '').toUpperCase();
      const number = String(member.memberNumber ?? '').trim();
      const payer =
        String(member.accountHolder ?? '').trim() ||
        [member.givenName, member.familyName].filter(Boolean).join(' ');
      const bic = String(bicByIban.get(iban) ?? '').trim() || String(member.bic ?? '').trim();
      return sepaLine([
        payer,
        payer,
        iban,
        bic,
        '',
        member.contributionCents ? formatEuro(member.contributionCents) : '',
        purpose,
        creditorIban,
        creditorName,
        mandateReference(number),
        fullDate(member.joinedOn),
        '',
        creditorId,
      ]);
    });
  return `${[header, ...rows].join('\r\n')}\r\n`;
}

export function encodeWindows1252(text) {
  const bytes = [];
  for (const char of text) {
    const code = char.codePointAt(0);
    bytes.push(code <= 255 ? code : 63);
  }
  return Buffer.from(bytes);
}
