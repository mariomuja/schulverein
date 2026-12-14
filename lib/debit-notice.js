import { query } from './db';
import { sendPlainMails } from './mail.mjs';
import { clubName, renderMail } from './mail-templates.mjs';
import { listMemberRecords, splitEmails } from './members';
import { currentYear } from './membership-stats';
import { getMailTemplate } from './outgoing-mail';
import { appendLog } from './seal';

const emailPattern = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

export async function debitNoticeSent(year = currentYear()) {
  const { rows } = await query(
    `SELECT id FROM audit_log
     WHERE action = 'vorankuendigung'
       AND EXTRACT(YEAR FROM occurred_at AT TIME ZONE 'Europe/Berlin') = $1
     LIMIT 1`,
    [year]
  );
  return Boolean(rows[0]);
}

export async function deliverDebitNotice({ user }) {
  const template = await getMailTemplate('vorankuendigung');
  if (!template) return { error: 'Die Vorlage für die Vorankündigung fehlt.' };
  const values = { Verein: clubName };
  const subject = renderMail(template.subject, values)
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 200);
  const text = renderMail(template.body, values);
  if (!subject || !text.trim()) return { error: 'Die Vorlage für die Vorankündigung ist leer.' };

  const seen = new Set();
  const messages = [];
  for (const member of await listMemberRecords()) {
    for (const address of splitEmails(member.email)) {
      const clean = address.trim();
      const key = clean.toLocaleLowerCase('de');
      if (!emailPattern.test(clean) || seen.has(key)) continue;
      seen.add(key);
      messages.push({ to: clean, subject, text });
    }
  }
  if (messages.length === 0) return { error: 'Es gibt keine Mitglieder mit E-Mail-Adresse.' };

  const results = await sendPlainMails(messages);
  let sent = 0;
  let failed = 0;
  for (const ok of results) {
    if (ok) sent += 1;
    else failed += 1;
  }
  if (sent > 0) {
    await appendLog(query, {
      user,
      action: 'vorankuendigung',
      detail: `Vorankündigung der Abbuchung an ${sent} Adressen gesendet.`,
    });
  }
  if (sent === 0) return { error: 'Die Vorankündigung konnte nicht zugestellt werden.' };
  if (failed > 0) {
    return {
      message: `Die Vorankündigung wurde an ${sent} Adressen gesendet. ${failed} Zustellungen wurden abgelehnt.`,
    };
  }
  return { message: `Die Vorankündigung wurde an ${sent} Adressen gesendet.` };
}
