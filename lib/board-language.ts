import { cookies } from 'next/headers';
import { normalizeBoardLanguage } from './board-i18n';
import type { BoardLanguage } from '../types/schulverein';

export const BOARD_LANGUAGE_COOKIE = 'sv_board_lang';

export async function getBoardLanguage(): Promise<BoardLanguage> {
  const jar = await cookies();
  return normalizeBoardLanguage(jar.get(BOARD_LANGUAGE_COOKIE)?.value);
}

export async function setBoardLanguageCookie(lang: BoardLanguage) {
  const jar = await cookies();
  jar.set(BOARD_LANGUAGE_COOKIE, normalizeBoardLanguage(lang), {
    httpOnly: false,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
}
