'use server';

import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { joinAccessAllowed } from '../../lib/join-sepa-access.mjs';
import { redirect } from 'next/navigation';
import { joinRecorder } from '../../lib/auth';
import { reportFailure } from '../../lib/failure';
import {
  confirmJoinRequest,
  notifyBoardNewMember,
  readWelcomeMember,
  recordJoinFailure,
  resendJoinByHandle,
  sendJoinFeedback,
  sendWelcomeMail,
  submitJoinRequest,
} from '../../lib/join';
import { validEmail } from '../../lib/patterns.mjs';
import { splitEmails } from '../../lib/members';
import { findBankByBlz } from '../../lib/banks.mjs';
import { cookieOptions, sentReturnPath } from './_shared';

async function joinCountryBlocked() {
  return !joinAccessAllowed(await headers());
}

export async function lookupBank(blz) {
  return findBankByBlz(blz);
}

export async function submitJoinFeedback(formData) {
  // Public Beitritt must not depend on Benutzerverwaltung / join_link rights.
  if (await joinCountryBlocked()) return { error: 'land' };
  const user = await joinRecorder();
  try {
    return await sendJoinFeedback(user, formData.get('feedback'), formData.get('email'));
  } catch (error) {
    await reportFailure('beitritt feedback', error);
    return { error: 'mail' };
  }
}

export async function reportJoinFailure(formData) {
  if (await joinCountryBlocked()) return { ok: false };
  const user = await joinRecorder();
  await recordJoinFailure(user, formData, formData.get('failureCode'));
  return { ok: true };
}

export async function submitJoin(formData) {
  // Optional audit actor only — never block public submit on user-admin setup.
  if (await joinCountryBlocked()) return { error: 'land' };
  const user = await joinRecorder();
  const result = await submitJoinRequest(user, formData);
  if (result?.ok) {
    const handle = String(result.handle ?? '').trim();
    if (/^[A-Za-z0-9_-]{20,128}$/.test(handle)) {
      const jar = await cookies();
      jar.set('sv_join_handle', handle, cookieOptions(60 * 60 * 48));
      jar.set('sv_join_mail', '', cookieOptions(0));
    }
    return { ok: true };
  }
  return result;
}

export async function resendJoinMail(formData) {
  if (await joinCountryBlocked()) redirect('/beitritt');
  const jar = await cookies();
  const handle = String(jar.get('sv_join_handle')?.value ?? '').trim();
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(handle)) redirect(sentReturnPath(formData, 'nein'));
  const result = await resendJoinByHandle(handle);
  const notice = result?.ok
    ? 'ja'
    : result?.error === 'keine'
      ? 'keine'
      : result?.error === 'rate'
        ? 'rate'
        : 'nein';
  redirect(sentReturnPath(formData, notice));
}

export async function confirmJoin(formData) {
  if (await joinCountryBlocked()) redirect('/beitritt');
  const token = String(formData.get('token') ?? '');
  const result = await confirmJoinRequest(token, String(formData.get('mandateHash') ?? ''));
  if (result?.ok) {
    const email = splitEmails(result.welcome?.email).find((item) => validEmail(item)) ?? '';
    const memberId = Number(result.welcome?.memberId);
    const accountHolder = result.welcome?.accountHolder;
    if (Number.isInteger(memberId) && memberId > 0) {
      try {
        await notifyBoardNewMember({ accountHolder, memberId });
      } catch (error) {
        await reportFailure('vereinsmail', error);
      }
    }
    const sent = email
      ? await sendWelcomeMail({
          addresses: [email],
          accountHolder,
          memberId,
          notifyClub: false,
        })
      : true;
    const jar = await cookies();
    jar.set('sv_join_done', '1', cookieOptions(600));
    if (email) jar.set('sv_welcome_mail', email, cookieOptions(60 * 60));
    if (Number.isInteger(memberId) && memberId > 0) {
      jar.set('sv_welcome_member', String(memberId), cookieOptions(60 * 60));
    }
    revalidatePath('/mitglieder');
    revalidatePath('/statistik');
    if (email && sent !== true && sent !== 'partial') {
      await reportFailure(
        'willkommen mail',
        Object.assign(new Error('nicht zugestellt'), { code: 'mail' })
      );
      redirect('/beitritt/bestaetigt?hinweis=mail');
    }
    redirect('/beitritt/bestaetigt');
  }
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) redirect('/beitritt/bestaetigt');
  const notice =
    result?.error === 'neu' ? 'neu' : result?.error === 'belegt' ? 'belegt' : 'ungueltig';
  redirect(`/beitritt/bestaetigen/${token}?hinweis=${notice}`);
}

export async function resendWelcomeMail() {
  if (await joinCountryBlocked()) redirect('/beitritt');
  const jar = await cookies();
  const email = String(jar.get('sv_welcome_mail')?.value ?? '').trim();
  const memberId = Number(jar.get('sv_welcome_member')?.value);
  if (!validEmail(email)) redirect('/beitritt/bestaetigt');
  const member = await readWelcomeMember(memberId);
  if (!member) redirect('/beitritt/bestaetigt?hinweis=weg');
  // Never re-notify the board on welcome retry — confirmJoin already did once.
  const sent = await sendWelcomeMail({
    addresses: [email],
    accountHolder: member.accountHolder,
    memberId,
    notifyClub: false,
  });
  redirect(
    sent === true || sent === 'partial'
      ? '/beitritt/bestaetigt?hinweis=erneut'
      : '/beitritt/bestaetigt?hinweis=mail'
  );
}
