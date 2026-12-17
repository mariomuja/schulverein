import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { BoardFlashKey } from '../types/schulverein';

export const BOARD_FLASH_COOKIE = 'sv_flash';
export const BOARD_FLASH_HEADER = 'x-board-flash';

function flashCookieOptions(maxAge = 60) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  };
}

export async function setBoardFlash(key: BoardFlashKey) {
  const jar = await cookies();
  jar.set(BOARD_FLASH_COOKIE, String(key || '').slice(0, 80), flashCookieOptions());
}

/**
 * Read the one-shot board flash for the current request.
 * Must not mutate cookies: Next.js forbids cookie writes during RSC render
 * (phase !== 'action'), which crashed pages after Speichern redirects.
 * The proxy promotes `sv_flash` to `x-board-flash` and clears the cookie.
 */
export async function takeBoardFlash(): Promise<string> {
  const hdrs = await headers();
  const fromHeader = String(hdrs.get(BOARD_FLASH_HEADER) || '').slice(0, 80);
  if (fromHeader) return fromHeader;
  const jar = await cookies();
  return String(jar.get(BOARD_FLASH_COOKIE)?.value || '').slice(0, 80);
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
