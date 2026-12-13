'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getJoinUser } from '../../lib/auth';
import { query } from '../../lib/db';
import { isJoinAccount } from '../../lib/access';
import { createLoginSession } from '../../lib/login';
import { hashSecret, sessionDays } from '../../lib/secret';
import { normalizeBoardLanguage } from '../../lib/board-i18n';
import { setBoardLanguageCookie } from '../../lib/board-language';
import { cookieOptions } from './_shared';

export async function setBoardLanguage(lang) {
  await setBoardLanguageCookie(normalizeBoardLanguage(lang));
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  for (const name of ['sv_session', 'sv_join']) {
    const sessionId = jar.get(name)?.value;
    if (sessionId) await query(`DELETE FROM sessions WHERE id = $1`, [hashSecret(sessionId)]);
    jar.set(name, '', cookieOptions(0));
  }
  redirect('/');
}

export async function establishSession(token) {
  const opened = await createLoginSession(token);
  if (!opened) return { ok: false };
  const jar = await cookies();
  const maxAge = 60 * 60 * 24 * opened.sessionDays;
  if (opened.join) {
    jar.set('sv_join', opened.sessionId, cookieOptions(maxAge));
    jar.set('sv_session', '', cookieOptions(0));
  } else {
    jar.set('sv_session', opened.sessionId, cookieOptions(maxAge));
    jar.set('sv_join', '', cookieOptions(0));
  }
  if (!opened.join && opened.showTokenHint) {
    jar.set('sv_token_hint', '1', {
      httpOnly: false,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 120,
    });
  }
  return { ok: true };
}

export async function lockJoinSession() {
  const jar = await cookies();
  const current = jar.get('sv_join')?.value;
  if (current && isJoinAccount(await getJoinUser())) return { ok: true };
  const legacy = jar.get('sv_session')?.value;
  if (!legacy) return { ok: false };
  const user = await getJoinUser();
  if (!isJoinAccount(user)) return { ok: false };
  jar.set('sv_join', legacy, cookieOptions(60 * 60 * 24 * sessionDays));
  jar.set('sv_session', '', cookieOptions(0));
  return { ok: true, moved: true };
}
