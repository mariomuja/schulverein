import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { BoardFlashKey } from '../types/schulverein';

export const BOARD_FLASH_COOKIE = 'sv_flash';

function flashCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60,
  };
}

export async function setBoardFlash(key: BoardFlashKey) {
  const jar = await cookies();
  jar.set(BOARD_FLASH_COOKIE, String(key || '').slice(0, 80), flashCookieOptions());
}

export async function takeBoardFlash(): Promise<string> {
  const jar = await cookies();
  const value = jar.get(BOARD_FLASH_COOKIE)?.value || '';
  if (value) jar.delete(BOARD_FLASH_COOKIE);
  return value;
}

function stripHinweisParam(path: string): string {
  const raw = String(path || '/');
  const q = raw.indexOf('?');
  if (q < 0) return raw || '/';
  const base = raw.slice(0, q) || '/';
  const params = new URLSearchParams(raw.slice(q + 1));
  params.delete('hinweis');
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

/** Redirect after a board mutation and show a toast instead of ?hinweis=. */
export async function redirectWithFlash(path: string, key: BoardFlashKey): Promise<never> {
  await setBoardFlash(key);
  redirect(stripHinweisParam(path));
}
