'use server';

import { randomBytes } from 'crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { query, withTransaction } from '../../lib/db';
import { reportFailure } from '../../lib/failure';
import { consistentName } from '../../lib/names';
import {
  logMemberEvent,
  logMemberFields,
  memberDeletedText,
  memberFieldChanges,
  memberName,
} from '../../lib/changes';
import { canEditMembers } from '../../lib/access';
import {
  acceptMandatePhoto,
  hasDigitalMandate,
  saveMandatePhoto,
} from '../../lib/member-mandate.mjs';
import { deliverConfirmation, resendJoinConfirmationById } from '../../lib/join';
import { confirmationJob, enqueueMail } from '../../lib/mail-outbox';
import { validEmail } from '../../lib/patterns.mjs';
import {
  ensureMemberNumber,
  getMember,
  markMemberDeleted,
  memberDuty,
  preserveBankData,
  purgeUnconfirmedMember,
  replaceDraftConfirmation,
  restoreMember as restoreMemberRecord,
  splitEmails,
  updateMember as replaceMember,
} from '../../lib/members';
import { decryptMember } from '../../lib/member-secret';
import { hashSecret } from '../../lib/secret';
import { sendTemplateMail } from '../../lib/outgoing-mail';
import { redirectWithFlash } from '../../lib/board-flash';
import { boardActor, memberRedirect, memberFields } from './_shared';

async function storeThenSendConfirmation({ id, data, addresses, accountHolder }) {
  const token = randomBytes(32).toString('base64url');
  const confirmHash = hashSecret(token);
  const job = confirmationJob({ token, addresses, accountHolder, confirmHash });
  const saved = await withTransaction(async (q) => {
    const locked = await q(
      `SELECT confirm_hash FROM members
       WHERE id = $1 AND confirmed_at IS NULL AND deleted_at IS NULL
       FOR UPDATE`,
      [id]
    );
    if (!locked.rows[0]) return false;
    const previous = String(locked.rows[0].confirm_hash ?? '');
    if (previous) {
      await q(
        `UPDATE mail_outbox SET attempts = 5
         WHERE idempotency_key = $1 AND sent_at IS NULL`,
        [`beitritt:${previous}`]
      );
    }
    const ok = await replaceDraftConfirmation(id, data, confirmHash, null, q);
    if (!ok) return false;
    await enqueueMail(q, job);
    return true;
  });
  if (!saved) return { saved: false, mailing: { note: '' } };
  const mailing = await deliverConfirmation(job);
  if (mailing.note) {
    await query(
      `UPDATE members SET confirmation_note = $2
       WHERE id = $1 AND confirmed_at IS NULL AND deleted_at IS NULL`,
      [id, mailing.note]
    );
  }
  return { saved: true, mailing };
}

export async function resendMandateLink(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  if (!canEditMembers(user)) redirect('/mitglieder');
  const raw = String(formData.get('memberId') ?? '');
  const requestId = raw.startsWith('antrag-') ? Number(raw.slice('antrag-'.length)) : 0;
  if (requestId > 0) {
    const result = await resendJoinConfirmationById(requestId);
    revalidatePath('/mitglieder');
    const notice = result?.ok ? 'link' : result?.error === 'rate' ? 'rate' : 'bestaetigung';
    await redirectWithFlash(memberRedirect(letter, null), notice);
  }
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0)
    await redirectWithFlash(memberRedirect(letter, null), 'bestaetigung');
  const existing = await getMember(id);
  if (!existing?.draft) await redirectWithFlash(memberRedirect(letter, null), 'bestaetigung');
  const addresses = splitEmails(existing.email);
  if (addresses.length === 0 || addresses.some((part) => !validEmail(part))) {
    await redirectWithFlash(memberRedirect(letter, null), 'bestaetigung');
  }
  const data = { ...existing };
  delete data.id;
  delete data.draft;
  delete data.confirmationNote;
  const sent = await storeThenSendConfirmation({
    id,
    data,
    addresses,
    accountHolder:
      data.accountHolder || [data.givenName, data.familyName].filter(Boolean).join(' '),
  });
  if (!sent.saved) await redirectWithFlash(memberRedirect(letter, null), 'bestaetigung');
  revalidatePath('/mitglieder');
  await redirectWithFlash(memberRedirect(letter, null), sent.mailing.note ? 'zustellung' : 'link');
}

export async function resendMemberConfirmation(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  const id = Number(formData.get('memberId'));
  if (!canEditMembers(user) || !Number.isInteger(id) || id <= 0) redirect('/mitglieder');
  const existing = await getMember(id);
  if (!existing?.draft) await redirectWithFlash(memberRedirect(letter, null, id), 'mitglied');
  const email = String(formData.get('email') ?? '').trim();
  const addresses = splitEmails(email);
  if (
    addresses.length === 0 ||
    addresses.some((part) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part))
  ) {
    await redirectWithFlash(memberRedirect(letter, null, id), 'mitglied');
  }
  const data = { ...existing, email };
  delete data.id;
  delete data.draft;
  delete data.confirmationNote;
  const lines = memberFieldChanges(existing, data);
  const sent = await storeThenSendConfirmation({
    id,
    data,
    addresses,
    accountHolder:
      data.accountHolder || [data.givenName, data.familyName].filter(Boolean).join(' '),
  });
  if (!sent.saved) await redirectWithFlash(memberRedirect(letter, null), 'mitglied');
  await logMemberFields(user, id, lines);
  revalidatePath('/mitglieder');
  if (sent.mailing.note) await redirectWithFlash(memberRedirect(letter, null, id), 'zustellung');
  redirect(memberRedirect(letter, null, id));
}

export async function updateMember(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  const id = Number(formData.get('memberId'));
  if (!canEditMembers(user) || !Number.isInteger(id) || id <= 0) redirect('/mitglieder');
  const parsed = memberFields(formData, 1);
  if (!parsed) await redirectWithFlash(memberRedirect(letter, null, id), 'mitglied');
  const existing = await getMember(id);
  if (!existing) await redirectWithFlash(memberRedirect(letter, null), 'mitglied');
  const kept = preserveBankData(parsed, existing);
  kept.familyName = consistentName(existing.familyName);
  kept.givenName = consistentName(existing.givenName);
  kept.accountHolder = parsed.accountHolder;
  if (!memberDuty(kept)) await redirectWithFlash(memberRedirect(letter, null, id), 'mitglied');
  let data = kept;
  try {
    data = await ensureMemberNumber(kept, undefined, id);
    const saved = await replaceMember(id, data);
    if (!saved) await redirectWithFlash(memberRedirect(letter, null), 'mitglied');
  } catch (error) {
    await reportFailure('mitglied speichern', error);
    await redirectWithFlash(memberRedirect(letter, null), 'schluessel');
  }
  await logMemberFields(user, id, memberFieldChanges(existing, data));
  revalidatePath('/mitglieder');
  revalidatePath('/statistik');
  redirect(memberRedirect(letter));
}

export async function deleteMember(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  if (!canEditMembers(user)) redirect('/mitglieder');

  const raw = String(formData.get('memberId') ?? '');
  const requestId = raw.startsWith('antrag-') ? Number(raw.slice('antrag-'.length)) : 0;
  if (requestId > 0) {
    const found = await query(`SELECT payload FROM join_requests WHERE id = $1`, [requestId]);
    if (!found.rows[0]) await redirectWithFlash(memberRedirect(letter, null), '');
    let detail = 'Unbestätigten Beitritt entfernt.';
    try {
      const data = decryptMember(found.rows[0].payload);
      const name = memberName(data);
      if (name) detail = `Unbestätigten Beitritt entfernt: ${name}.`;
    } catch (error) {
      await reportFailure('beitritt lesen', error);
    }
    await query(`DELETE FROM member_numbers WHERE request_id = $1`, [requestId]);
    await query(`DELETE FROM join_requests WHERE id = $1`, [requestId]);
    await logMemberEvent(query, {
      user,
      id: null,
      action: 'mitglied_entfernt',
      detail,
    });
    revalidatePath('/mitglieder');
    revalidatePath('/statistik');
    await redirectWithFlash(memberRedirect(letter, null), '');
  }

  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) redirect('/mitglieder');
  const member = await getMember(id);
  if (!member) redirect(memberRedirect(letter));

  if (member.draft) {
    const purged = await purgeUnconfirmedMember(id);
    if (!purged) redirect(memberRedirect(letter));
    const name = memberName(member);
    await logMemberEvent(query, {
      user,
      id: null,
      action: 'mitglied_entfernt',
      detail: name
        ? `Unbestätigtes Mitglied entfernt: ${name}.`
        : 'Unbestätigtes Mitglied entfernt.',
    });
    revalidatePath('/mitglieder');
    revalidatePath('/statistik');
    await redirectWithFlash(memberRedirect(letter, null), '');
  }

  const removed = await markMemberDeleted(id);
  if (!removed) redirect(memberRedirect(letter));
  await logMemberEvent(query, {
    user,
    id,
    action: 'mitglied_entfernt',
    detail: memberDeletedText(member),
  });
  let notice = '';
  if (formData.get('sendExitMail') === '1') {
    const addresses = splitEmails(member?.email);
    if (addresses.length === 0) {
      notice = 'keine-mail';
    } else {
      let sent = false;
      try {
        sent = await sendTemplateMail({
          templateId: 'austritt',
          addresses,
          values: {
            Kontoinhaber:
              member?.accountHolder ||
              [member?.givenName, member?.familyName].filter(Boolean).join(' '),
          },
        });
      } catch (error) {
        await reportFailure('austritt mail', error);
        sent = false;
      }
      if (sent !== true) notice = 'austritt-mail';
    }
  }
  revalidatePath('/mitglieder');
  revalidatePath('/statistik');
  await redirectWithFlash(memberRedirect(letter, null), notice);
}

function mandateUpload(formData) {
  const files = formData.getAll('photo');
  for (let index = files.length - 1; index >= 0; index -= 1) {
    const file = files[index];
    if (file && typeof file.arrayBuffer === 'function' && file.size > 0) return file;
  }
  return files[0];
}

export async function attachMandatePhoto(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  const id = Number(formData.get('memberId'));
  if (!canEditMembers(user) || !Number.isInteger(id) || id <= 0) redirect('/mitglieder');
  const existing = await getMember(id);
  if (!existing || existing.unreadable || existing.draft || hasDigitalMandate(existing)) {
    await redirectWithFlash(memberRedirect(letter), 'mandat');
  }
  const upload = mandateUpload(formData);
  if (!upload || typeof upload.arrayBuffer !== 'function' || upload.size <= 0) {
    await redirectWithFlash(memberRedirect(letter), 'mandat');
  }
  const bytes = Buffer.from(await upload.arrayBuffer());
  const accepted = acceptMandatePhoto(upload, bytes);
  if (!accepted) await redirectWithFlash(memberRedirect(letter), 'mandat');
  const saved = await saveMandatePhoto(id, { ...accepted, bytes }, user.id);
  if (!saved) await redirectWithFlash(memberRedirect(letter), 'mandat');
  await logMemberEvent(query, {
    user,
    id,
    action: 'mitglied_geaendert',
    detail: 'Beitrittserklärung als Mandatsnachweis angefügt.',
  });
  revalidatePath('/mitglieder');
  redirect(memberRedirect(letter));
}

export async function restoreMember(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  const id = Number(formData.get('memberId'));
  if (!canEditMembers(user) || !Number.isInteger(id) || id <= 0) redirect('/mitglieder');
  const existing = await query(
    `SELECT payload FROM members WHERE id = $1 AND deleted_at IS NOT NULL`,
    [id]
  );
  let name = '';
  try {
    if (existing.rows[0]) name = memberName(decryptMember(existing.rows[0].payload));
  } catch (error) {
    await reportFailure('mitglied lesen', error);
    name = '';
  }
  const restored = await restoreMemberRecord(id);
  if (restored) {
    await logMemberEvent(query, {
      user,
      id,
      action: 'mitglied_wiederhergestellt',
      detail: name ? `Mitglied ${name} wiederhergestellt.` : 'Mitglied wiederhergestellt.',
    });
  }
  revalidatePath('/mitglieder');
  revalidatePath('/statistik');
  redirect(memberRedirect(letter));
}
