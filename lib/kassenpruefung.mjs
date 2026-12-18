const maxAuditors = 5;
const maxName = 80;
const maxNote = 1200;

export const auditScope =
  'Geprüft wurden die rechnerische Richtigkeit der Aufzeichnungen, das Vorhandensein der Belege, die Übereinstimmung der Buchungen mit den Kontoauszügen und die satzungsgemäße Verwendung der Mittel. Maßstab sind die Pflicht des Vorstands zur Rechenschaft nach § 27 Abs. 3 BGB und nach den §§ 259, 260 und 666 BGB sowie die für die Kassenprüfung eines eingetragenen Vereins üblichen Grundsätze. Diese Bescheinigung ist keine Abschlussprüfung nach den §§ 316 ff. HGB.';

export const auditConfirmation =
  'Die Prüfung hat keinen Klärungsbedarf ergeben. Nach den genannten Vorschriften wird bestätigt, dass die Kasse ordnungsgemäß geführt ist.';

export const auditClarificationLead = 'Die Prüfung hat Klärungsbedarf ergeben:';

function germanDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1990 || year > 2100) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return '';
  }
  return `${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`;
}

function linesOf(value) {
  return String(value ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Angaben für die Bescheinigung der Kassenprüfer eines eingetragenen Vereins. */
export function cashAuditCertificate(input) {
  const examinedOn = germanDate(input?.examinedOn);
  if (!examinedOn) return { error: 'Das Datum der Prüfung fehlt oder ist ungültig.' };
  const auditors = linesOf(input?.auditors);
  if (auditors.length === 0) return { error: 'Mindestens ein Kassenprüfer fehlt.' };
  if (auditors.length > maxAuditors || auditors.some((name) => name.length > maxName)) {
    return { error: 'Die Namen der Kassenprüfer sind zu lang.' };
  }
  const clarification = String(input?.clarification ?? '').trim();
  if (clarification !== 'ja' && clarification !== 'nein') {
    return { error: 'Bitte angeben, ob die Prüfung Klärungsbedarf ergeben hat.' };
  }
  const note = String(input?.note ?? '').trim();
  if (clarification === 'ja') {
    if (!note) return { error: 'Der Klärungsbedarf muss näher erläutert werden.' };
    if (note.length > maxNote) return { error: 'Die Erläuterung ist zu lang.' };
  }
  return {
    certificate: {
      examinedOn,
      auditors,
      clarification,
      note: clarification === 'ja' ? note : '',
    },
  };
}
