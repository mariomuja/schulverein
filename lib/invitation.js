import { createHash } from 'crypto';
import { query } from './db';
import { sendPlainMails } from './mail.mjs';
import { clubName, renderMail } from './mail-templates.mjs';
import { collectableMember, listMemberRecords, splitEmails } from './members';
import { getMailTemplate } from './outgoing-mail';
import { validEmail } from './patterns.mjs';
import { hashSecret } from './secret';
import { appendLog } from './seal';
import { invitationBatchSize, invitationResumeAttachment } from './invitation-constants.mjs';
import { purgeSentMailsBySubject } from './sent-mail.mjs';

export { invitationBatchSize, invitationResumeAttachment } from './invitation-constants.mjs';

const emailPattern = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const maxPdf = 5 * 1024 * 1024;

function addressesOf(member) {
  const seen = new Set();
  const addresses = [];
  for (const address of splitEmails(member?.email)) {
    const clean = address.trim();
    const key = clean.toLocaleLowerCase('de');
    if (!emailPattern.test(clean) || seen.has(key)) continue;
    seen.add(key);
    addresses.push(clean);
  }
  return addresses;
}

async function confirmedMembers() {
  return listMemberRecords();
}

export function countInvitationRecipients(members) {
  let recipientCount = 0;
  for (const member of members ?? []) {
    if (!collectableMember(member)) continue;
    if (addressesOf(member).length > 0) recipientCount += 1;
  }
  return recipientCount;
}

export async function invitationContext() {
  const template = await getMailTemplate('versammlung');
  const members = await confirmedMembers();
  return {
    subject: template.subject,
    body: template.body,
    recipientCount: countInvitationRecipients(members),
  };
}

function sanitizePdfName(name) {
  const raw = String(name ?? 'anhang.pdf').trim() || 'anhang.pdf';
  const cleaned = raw
    .replace(/["\\/\u0000-\u001f]+/g, '') // eslint-disable-line no-control-regex
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  const base = cleaned || 'anhang.pdf';
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
}

export function readAgenda(file) {
  if (!file || typeof file.arrayBuffer !== 'function' || Number(file.size) === 0) return null;
  if (Number(file.size) > maxPdf) return { error: 'pdf' };
  const original = String(file.name ?? '');
  if (!original.toLowerCase().endsWith('.pdf')) return { error: 'pdf' };
  return { file, filename: sanitizePdfName(original) };
}

async function agendaContent(agenda) {
  if (!agenda) return null;
  if (agenda.error) return agenda;
  const content = Buffer.from(await agenda.file.arrayBuffer());
  if (content.length > maxPdf || content.subarray(0, 5).toString('latin1') !== '%PDF-')
    return { error: 'pdf' };
  return { filename: sanitizePdfName(agenda.filename), content };
}

function targetsFrom(members) {
  const seen = new Set();
  const targets = [];
  for (const member of members) {
    if (!collectableMember(member)) continue;
    for (const address of addressesOf(member)) {
      const key = address.toLocaleLowerCase('de');
      if (seen.has(key)) continue;
      seen.add(key);
      targets.push({ address });
    }
  }
  return targets;
}

function parseExtraBcc(value) {
  const seen = new Set();
  const list = [];
  for (const part of String(value ?? '').split(/[,;\s]+/)) {
    const address = part.trim();
    const key = address.toLocaleLowerCase('de');
    if (!emailPattern.test(address) || seen.has(key)) continue;
    seen.add(key);
    list.push(address);
  }
  return list;
}

function mailFromAddress() {
  const from = String(process.env.MAIL_FROM ?? process.env.MAIL_USER ?? '').trim();
  return emailPattern.test(from) ? from : '';
}

function renderedBody(subject, body) {
  const values = { Verein: clubName, Vorname: '', Name: '' };
  return {
    subject: renderMail(subject, values)
      .replace(/[\r\n]+/g, ' ')
      .trim()
      .slice(0, 200),
    text: renderMail(body, values),
  };
}

function emailHashFor(address) {
  return hashSecret(`invitation:${address.toLocaleLowerCase('de')}`);
}

function chunk(items, size) {
  const batches = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
}

/**
 * Sends assembly / “Mail an alle” messages.
 * Mass mode: one SMTP mail per up to 50 BCC recipients (no per-member mails, no club CC).
 * Client should call repeatedly with increasing batchIndex until done=true.
 */
export async function deliverInvitation({
  user,
  mode,
  subject,
  body,
  agenda,
  testAddress,
  extraBcc,
  batchIndex = 0,
  purgeSent = false,
}) {
  const cleanSubject = String(subject ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 200);
  const cleanBody = String(body ?? '')
    .replace(/\r\n/g, '\n')
    .slice(0, 8000);
  if (!cleanSubject || !cleanBody.trim()) return { error: 'Betreff und Text werden benötigt.' };
  const attachment = await agendaContent(agenda);
  if (attachment?.error)
    return { error: 'Die angehängte Einladung muss eine PDF-Datei mit höchstens 5 MB sein.' };

  const content = renderedBody(cleanSubject, cleanBody);
  if (!content.subject || !content.text.trim()) {
    return { error: 'Betreff und Text werden benötigt.' };
  }

  if (mode === 'test') {
    const address = String(testAddress ?? '').trim();
    if (!validEmail(address)) {
      return { error: 'Bitte eine gültige E-Mail-Adresse eingeben.' };
    }
    const digest = attachment ? createHash('sha256').update(attachment.content).digest('hex') : '';
    const batchHash = hashSecret(['invitation', cleanSubject, cleanBody, digest].join('\n'));
    const emailHash = emailHashFor(address);
    const known = await query(
      `SELECT email_hash FROM invitation_deliveries WHERE batch_hash = $1 AND email_hash = $2`,
      [batchHash, emailHash]
    );
    if (known.rows[0]) {
      return { message: 'Diese Testmail wurde an diese Adresse bereits gesendet.', done: true };
    }
    const from = mailFromAddress();
    const message = {
      purpose: 'einladung',
      to: address,
      subject: content.subject,
      text: content.text,
      rcpts: [address],
      toHeader: address,
      ccHeader: '',
      ...(attachment
        ? {
            attachment: {
              filename: attachment.filename,
              content: attachment.content,
              contentType: 'application/pdf',
            },
          }
        : {}),
    };
    // Visible To is the test address only — never BCC-batch or club copy.
    if (!from) {
      // still allow send via non-composed path shape
      delete message.rcpts;
      delete message.toHeader;
      delete message.ccHeader;
    }
    const [ok] = await sendPlainMails([message]);
    if (!ok) return { error: 'Die Testmail konnte nicht zugestellt werden.', done: true };
    await query(
      `INSERT INTO invitation_deliveries (batch_hash, email_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [batchHash, emailHash]
    );
    await appendLog(query, {
      user,
      action: 'einladung',
      detail: 'Test der Einladung zur Mitgliederversammlung.',
    });
    return { message: 'Die Testmail wurde gesendet.', done: true };
  }

  if (mode !== 'all') {
    return { error: 'Der Versand konnte nicht gestartet werden.' };
  }

  const from = mailFromAddress() || 'noreply@schulverein.local';

  const memberTargets = targetsFrom(await confirmedMembers());
  const extras = parseExtraBcc(extraBcc);
  const seen = new Set(memberTargets.map((t) => t.address.toLocaleLowerCase('de')));
  for (const address of extras) {
    const key = address.toLocaleLowerCase('de');
    if (seen.has(key)) continue;
    seen.add(key);
    memberTargets.push({ address });
  }
  if (memberTargets.length === 0) return { error: 'Es gibt keine Mitglieder mit E-Mail-Adresse.' };

  const digest = attachment ? createHash('sha256').update(attachment.content).digest('hex') : '';
  const batchHash = hashSecret(['invitation', cleanSubject, cleanBody, digest].join('\n'));
  const known = await query(`SELECT email_hash FROM invitation_deliveries WHERE batch_hash = $1`, [
    batchHash,
  ]);
  const already = new Set(known.rows.map((row) => row.email_hash));
  const pending = [];
  let skipped = 0;
  for (const target of memberTargets) {
    const emailHash = emailHashFor(target.address);
    if (already.has(emailHash)) {
      skipped += 1;
      continue;
    }
    pending.push({ address: target.address, emailHash });
  }

  const total = memberTargets.length;
  const completedBefore = skipped;
  if (pending.length === 0) {
    return {
      done: true,
      progress: { completed: total, total, batch: 0, batches: 0 },
      message: 'Diese Einladung wurde bereits an alle Empfänger gesendet.',
    };
  }

  const batches = chunk(pending, invitationBatchSize);
  const index = Math.max(0, Number.parseInt(String(batchIndex ?? 0), 10) || 0);
  if (index >= batches.length) {
    return {
      done: true,
      progress: { completed: total, total, batch: batches.length, batches: batches.length },
      message: `Die Einladung wurde an ${total} Adressen gesendet.`,
    };
  }

  if (index === 0 && purgeSent) {
    await purgeSentMailsBySubject(cleanSubject);
  }

  // Resume after a partial/individual send: rename attachment for remaining batches.
  const filename =
    skipped > 0 || index > 0
      ? invitationResumeAttachment
      : attachment?.filename || invitationResumeAttachment;

  const group = batches[index];
  if (group.length > invitationBatchSize) {
    return { error: 'Interner Fehler: BCC-Batch zu groß.', done: true };
  }

  const message = {
    purpose: 'einladung',
    to: from,
    subject: content.subject,
    text: content.text,
    // Recipients only via RCPT (BCC); To header is the club mailbox, never per-member To.
    rcpts: group.map((entry) => entry.address),
    toHeader: from,
    ccHeader: '',
    ...(attachment
      ? {
          attachment: {
            filename,
            content: attachment.content,
            contentType: 'application/pdf',
          },
        }
      : {}),
  };

  const [ok] = await sendPlainMails([message]);
  if (!ok) {
    return {
      done: false,
      progress: {
        completed: completedBefore + index * invitationBatchSize,
        total,
        batch: index + 1,
        batches: batches.length,
      },
      error: `Der Versand-Batch ${index + 1} von ${batches.length} wurde abgelehnt. Bereits zugestellte Adressen bleiben übersprungen — bitte erneut senden.`,
    };
  }

  for (const entry of group) {
    await query(
      `INSERT INTO invitation_deliveries (batch_hash, email_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [batchHash, entry.emailHash]
    );
  }

  const completed = completedBefore + index * invitationBatchSize + group.length;
  const done = index + 1 >= batches.length;
  if (done) {
    await appendLog(query, {
      user,
      action: 'einladung',
      detail: `Einladung zur Mitgliederversammlung an ${completed} Adressen gesendet (BCC-Batches à ${invitationBatchSize}).`,
    });
  }

  const repeated =
    skipped > 0 ? ' Bereits zugestellte Adressen wurden nicht erneut angeschrieben.' : '';
  return {
    done,
    progress: {
      completed,
      total,
      batch: index + 1,
      batches: batches.length,
    },
    message: done
      ? `Die Einladung wurde an ${completed} Adressen gesendet.${repeated}`
      : `Batch ${index + 1} von ${batches.length}: ${completed} von ${total} Adressen.`,
  };
}
