/** Club-internal Beitritt failure notice (app mails itself). Hide from Gesendet. */
export const JOIN_FAILURE_MAIL_SUBJECT = 'Beitrittsformular: Prüfung fehlgeschlagen';

export function joinFailureMailSubject(accountHolder) {
  const holder = String(accountHolder ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 170);
  if (!holder) return JOIN_FAILURE_MAIL_SUBJECT;
  return `${JOIN_FAILURE_MAIL_SUBJECT}; ${holder}`;
}

export function isJoinFailureNoticeSubject(subject) {
  const text = String(subject ?? '').trim();
  return text === JOIN_FAILURE_MAIL_SUBJECT || text.startsWith(`${JOIN_FAILURE_MAIL_SUBJECT};`);
}
