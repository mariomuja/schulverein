import { query } from './db';
import { reportFailure } from './failure';
import { plainTextToHtml } from './mail-html.mjs';
import { sendComposedMail, sendPlainMail } from './mail.mjs';
import { clubName, renderMail, templateDefaults } from './mail-templates.mjs';
import { validEmail } from './patterns.mjs';
import { usersHaveEmailColumn } from './user-columns.mjs';

const greetingReplacements = [
  ['Guten Tag {Vorname} {Name},', 'Liebes Mitglied,'],
  ['Guten Tag {Vorname},', 'Liebes Mitglied,'],
  ['Neues Mitglied: {Vorname} {Name}', 'Neues Mitglied: {Kontoinhaber}'],
  ['{Vorname} {Name} ist dem Verein beigetreten.', '{Kontoinhaber} ist dem Verein beigetreten.'],
];

function knownTemplate(id) {
  return templateDefaults.find((template) => template.id === id) ?? null;
}

function withGreeting(text) {
  let next = String(text ?? '');
  for (const [from, to] of greetingReplacements) next = next.split(from).join(to);
  return next;
}

export async function listMailTemplates() {
  const stored = new Map();
  try {
    const { rows } = await query(`SELECT id, subject, body FROM mail_templates`);
    for (const row of rows) {
      let subject = withGreeting(row.subject);
      let body = withGreeting(row.body);
      if (row.id === 'beitritt' && !body.includes('zahlungspflichtig bestellen')) {
        body = knownTemplate('beitritt').body;
      }
      if (row.id === 'austritt' && !String(subject).includes('{Kontoinhaber}')) {
        subject = knownTemplate('austritt').subject;
      }
      if (row.id === 'antrag-genehmigt' && !String(subject).includes('{Zweck}')) {
        subject = knownTemplate('antrag-genehmigt').subject;
      }
      if (subject !== row.subject || body !== row.body) {
        await query(`UPDATE mail_templates SET subject = $2, body = $3 WHERE id = $1`, [
          row.id,
          subject,
          body,
        ]);
      }
      stored.set(row.id, { ...row, subject, body });
    }
    for (const template of templateDefaults) {
      if (stored.has(template.id)) continue;
      await query(
        `INSERT INTO mail_templates (id, name, subject, body, sort_order)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING`,
        [template.id, template.name, template.subject, template.body, template.sortOrder]
      );
    }
  } catch (error) {
    await reportFailure('mailvorlagen', error);
  }
  return templateDefaults.map((template) => {
    const row = stored.get(template.id);
    if (!row) return { ...template };
    return { ...template, subject: row.subject, body: row.body };
  });
}

export async function getMailTemplate(id) {
  const templates = await listMailTemplates();
  return templates.find((template) => template.id === id) ?? null;
}

export async function updateMailTemplate(id, subject, body) {
  const template = knownTemplate(id);
  if (!template) return false;
  const result = await query(
    `INSERT INTO mail_templates (id, name, subject, body, sort_order)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (id) DO UPDATE SET subject = EXCLUDED.subject, body = EXCLUDED.body`,
    [template.id, template.name, subject, body, template.sortOrder]
  );
  return result.rowCount > 0;
}

/** Roles that vote on Förderanträge (Vorsitz, Stellvertretung, Beisitz). */
export function isApplicationVoterRole(roleLabel) {
  const role = String(roleLabel ?? '')
    .trim()
    .toLocaleLowerCase('de');
  if (!role) return false;
  return role.includes('beisitz') || role.includes('stellvertret') || role.includes('vorsitz');
}

/**
 * Emails of Benutzerverwaltung users who vote on applications (`can_write` plus
 * Vorsitz / Stellvertretung / Beisitz). Ordered by sort_order; duplicates dropped.
 */
export async function applicationVoterEmails() {
  if (!(await usersHaveEmailColumn())) return [];
  const { rows } = await query(
    `SELECT email, role_label
     FROM users
     WHERE join_link = FALSE
       AND can_write = TRUE
       AND email IS NOT NULL
       AND btrim(email) <> ''
     ORDER BY sort_order, id`
  );
  const seen = new Set();
  const addresses = [];
  for (const row of rows) {
    if (!isApplicationVoterRole(row.role_label)) continue;
    const address = String(row.email ?? '')
      .replace(/[\r\n]+/g, ' ')
      .trim();
    if (!validEmail(address)) continue;
    const key = address.toLocaleLowerCase('de');
    if (seen.has(key)) continue;
    seen.add(key);
    addresses.push(address);
  }
  return addresses;
}

function renderedTemplate(template, values) {
  const rendered = { Verein: clubName, ...values };
  const subject = renderMail(template.subject, rendered)
    .replace(/[\r\n]+/g, ' ')
    .trim();
  const text = renderMail(template.body, rendered);
  return { subject, text };
}

function addressList(value) {
  const list = Array.isArray(value) ? value : value == null || value === '' ? [] : [value];
  return list
    .map((entry) =>
      String(entry ?? '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
    )
    .filter((entry) => validEmail(entry));
}

/** One composed mail (To + optional CC list) from a stored template. */
export async function sendComposedTemplateMail({ templateId, to, cc = [], values }) {
  const template = await getMailTemplate(templateId);
  if (!template) return false;
  const { subject, text } = renderedTemplate(template, values);
  if (!subject || !text.trim()) return false;
  const toList = addressList(to);
  if (toList.length === 0) return false;
  return sendComposedMail({
    to: toList,
    cc: addressList(cc),
    subject,
    text,
    purpose: templateId,
  });
}

export async function sendTemplateMail({ templateId, addresses, cc, values }) {
  const template = await getMailTemplate(templateId);
  if (!template) return false;
  const { subject, text } = renderedTemplate(template, values);
  if (!subject || !text.trim()) return false;
  const html = plainTextToHtml(text);
  const list = Array.isArray(addresses) ? addresses : [];
  if (list.length === 0) return false;
  const copies = (Array.isArray(cc) ? cc : cc ? [cc] : [])
    .map((entry) =>
      String(entry ?? '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
    )
    .filter(Boolean);
  let failed = 0;
  for (const address of list) {
    const copy = copies.find(
      (entry) => entry.toLocaleLowerCase('de') !== address.toLocaleLowerCase('de')
    );
    const sent = await sendPlainMail({
      to: address,
      cc: copy || undefined,
      subject,
      text,
      html,
      purpose: templateId,
    });
    if (!sent) failed += 1;
  }
  if (failed === list.length) return false;
  if (failed > 0) return 'partial';
  return true;
}
