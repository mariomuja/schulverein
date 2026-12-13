'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { joinRecorder } from '../../lib/auth';
import { reportFailure } from '../../lib/failure';
import {
  confirmJoinRequest,
  readRecentJoinAddress,
  readWelcomeMember,
  recordJoinFailure,
  resendJoinConfirmation,
  sendJoinFeedback,
  sendWelcomeMail,
  submitJoinRequest,
} from '../../lib/join';
import { validEmail } from '../../lib/patterns.mjs';
import { splitEmails } from '../../lib/members';
import { findBankByBlz } from '../../lib/banks.mjs';
import { cookieOptions, sentReturnPath } from './_shared';

export async function lookupBank(blz) {
  return findBankByBlz(blz);
}

export async function submitJoinFeedback(formData) {
  const user = await joinRecorder();
  if (!user) return { error: 'recht' };
  try {
    return await sendJoinFeedback(user, formData.get('feedback'), formData.get('email'));
  } catch (error) {
    await reportFailure('beitritt feedback', error);
    return { error: 'mail' };
  }
}

export async function reportJoinFailure(formData) {
  const user = await joinRecorder();
  if (!user) return { error: 'angaben' };
  await recordJoinFailure(user, formData, formData.get('failureCode'));
  return { ok: true };
}

export async function submitJoin(formData) {
  const user = await joinRecorder();
  if (!user) {
    await recordJoinFailure(null, formData, 'angaben');
    return { error: 'angaben' };
  }
  const result = await submitJoinRequest(user, formData);
  if (result?.ok) {
    const email = String(formData.get('email') ?? '').trim();
    if (validEmail(email)) {
      const jar = await cookies();
      jar.set('sv_join_mail', email, cookieOptions(60 * 60 * 48));
    }
    return { ok: true };
  }
  return result;
}

export async function resendJoinMail(formData) {
  const jar = await cookies();
  const typed = String(formData?.get?.('email') ?? '').trim();
  const stored = String(jar.get('sv_join_mail')?.value ?? '').trim();
  let email = validEmail(typed) ? typed : stored;
  if (!validEmail(email)) email = await readRecentJoinAddress();
  if (!validEmail(email)) redirect(sentReturnPath(formData, 'nein'));
  jar.set('sv_join_mail', email, cookieOptions(60 * 60 * 48));
  const result = await resendJoinConfirmation(email);
  const notice = result?.ok
    ? 'ja'
    : result?.error === 'keine'
      ? 'keine'
      : result?.error === 'rate'
        ? 'rate'
        : 'nein';
  redirect(sentReturnPath(formData, notice, email));
}

export async function confirmJoin(formData) {
  const token = String(formData.get('token') ?? '');
  const result = await confirmJoinRequest(token, String(formData.get('mandateHash') ?? ''));
  if (result?.ok) {
    const email = splitEmails(result.welcome?.email).find((item) => validEmail(item)) ?? '';
    const sent = email
      ? await sendWelcomeMail({
          addresses: [email],
          accountHolder: result.welcome?.accountHolder,
        })
      : true;
    const jar = await cookies();
    jar.set('sv_join_done', '1', cookieOptions(600));
    if (email) jar.set('sv_welcome_mail', email, cookieOptions(60 * 60));
    const memberId = Number(result.welcome?.memberId);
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

export async function resendWelcomeMail(formData) {
  const jar = await cookies();
  const email = String(jar.get('sv_welcome_mail')?.value ?? '').trim();
  const memberId = Number(jar.get('sv_welcome_member')?.value);
  if (!validEmail(email)) redirect('/beitritt/bestaetigt');
  const member = await readWelcomeMember(memberId);
  if (!member) redirect('/beitritt/bestaetigt?hinweis=weg');
  const sent = await sendWelcomeMail({
    addresses: [email],
    accountHolder: member.accountHolder,
    notifyClub: String(formData?.get?.('notify') ?? '') === '1',
  });
  redirect(
    sent === true || sent === 'partial'
      ? '/beitritt/bestaetigt?hinweis=erneut'
      : '/beitritt/bestaetigt?hinweis=mail'
  );
}
