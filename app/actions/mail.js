'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { reportFailure } from '../../lib/failure';
import {
  canInviteAssembly,
  canReadSentMails,
  canSendMemberMail,
  canWriteMails,
} from '../../lib/access';
import {
  composeTextGap,
  parseMailAddresses,
  readComposeAttachments,
} from '../../lib/mail-compose.mjs';
import { sendComposedMail } from '../../lib/mail.mjs';
import { updateMailTemplate } from '../../lib/outgoing-mail';
import { deliverDebitNotice } from '../../lib/debit-notice';
import { deliverInvitation, readAgenda } from '../../lib/invitation';
import { redirectWithFlash } from '../../lib/board-flash';
import { boardActor } from './_shared';

export async function saveMailTemplate(formData) {
  const user = await boardActor();
  const id = String(formData.get('templateId') ?? '');
  if (!user) redirect('/');
  if (!canWriteMails(user)) redirect(`/vorlagen?vorlage=${encodeURIComponent(id)}`);
  const subject = String(formData.get('subject') ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 200);
  const body = String(formData.get('body') ?? '')
    .replace(/\r\n/g, '\n')
    .slice(0, 8000);
  if (!subject || !body.trim() || !(await updateMailTemplate(id, subject, body))) {
    await redirectWithFlash(`/vorlagen?vorlage=${encodeURIComponent(id)}`, 'vorlage');
  }
  revalidatePath('/vorlagen');
  await redirectWithFlash(`/vorlagen?vorlage=${encodeURIComponent(id)}`, 'gespeichert');
}

export async function sendDebitNotice() {
  const user = await boardActor();
  if (!canSendMemberMail(user)) return { error: 'Dafür fehlt die Berechtigung.' };
  try {
    return await deliverDebitNotice({ user });
  } catch (error) {
    await reportFailure('vorankuendigung', error);
    return { error: 'Die Vorankündigung konnte nicht gesendet werden.' };
  }
}

export async function sendBoardMail(_previous, formData) {
  const user = await boardActor();
  if (!canReadSentMails(user)) return { error: 'recht' };
  const to = parseMailAddresses(formData.get('to'));
  const cc = parseMailAddresses(formData.get('cc'));
  const bcc = parseMailAddresses(formData.get('bcc'));
  const rawSubject = formData.get('subject');
  const rawBody = formData.get('body');
  const subject = String(rawSubject ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 200);
  const body = String(rawBody ?? '').trim();
  if (!to.length) return { error: 'angaben' };
  if (composeTextGap(rawSubject, rawBody)) return { error: 'text' };
  const files = await readComposeAttachments(formData);
  if (files.error) return { error: files.error };
  try {
    const sent = await sendComposedMail({
      to,
      cc,
      bcc,
      subject,
      text: body,
      attachments: files.attachments,
      purpose: 'board',
    });
    if (!sent) return { error: 'versand' };
    revalidatePath('/emails');
    return { ok: true, message: 'Die Mail wurde gesendet.' };
  } catch (error) {
    await reportFailure('boardmail', error);
    return { error: 'versand' };
  }
}

export async function sendAssemblyInvitation(_previous, formData) {
  const user = await boardActor();
  if (!canInviteAssembly(user)) redirect('/mitglieder');
  const mode =
    formData.get('mode') === 'all' ? 'all' : formData.get('mode') === 'test' ? 'test' : '';
  if (!mode) return { error: 'Der Versand konnte nicht gestartet werden.' };
  const batchRaw = Number.parseInt(String(formData.get('batchIndex') ?? '0'), 10);
  const batchIndex = Number.isFinite(batchRaw) && batchRaw > 0 ? batchRaw : 0;
  try {
    return await deliverInvitation({
      user,
      mode,
      subject: formData.get('subject'),
      body: formData.get('body'),
      agenda: readAgenda(formData.get('agenda')),
      testAddress: formData.get('testAddress'),
      extraBcc: formData.get('bcc'),
      batchIndex,
      purgeSent: formData.get('purgeSent') === '1',
    });
  } catch (error) {
    await reportFailure('einladung', error);
    return { error: 'Die Einladung konnte nicht gesendet werden.', done: true };
  }
}
