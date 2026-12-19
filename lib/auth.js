import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { isJoinAccount } from './access';
import { query } from './db';
import { tokenMatchesSession } from './login';
import { hashSecret } from './secret';
import { usersHaveBackupAccessColumn } from './user-columns.mjs';

const sessionSelectWithoutBackup = `
  SELECT u.id, u.name, u.role_label, u.can_write, u.is_treasurer, u.members_access,
         u.documents_access, u.changes_access, u.mails_access, u.stats_access, u.emails_access,
         u.applications_access, u.ledger_access, u.join_link
  FROM sessions s
  JOIN users u ON u.id = s.user_id
  WHERE s.id = $1 AND s.expires_at > NOW() AND u.login_token IS NOT NULL
`;

const sessionSelectWithBackup = `
  SELECT u.id, u.name, u.role_label, u.can_write, u.is_treasurer, u.members_access,
         u.documents_access, u.changes_access, u.mails_access, u.stats_access, u.emails_access,
         u.applications_access, u.ledger_access, u.backup_access, u.join_link
  FROM sessions s
  JOIN users u ON u.id = s.user_id
  WHERE s.id = $1 AND s.expires_at > NOW() AND u.login_token IS NOT NULL
`;

const userForSession = cache(async function userForSession(sessionId) {
  if (!sessionId) return null;
  const sql = (await usersHaveBackupAccessColumn())
    ? sessionSelectWithBackup
    : sessionSelectWithoutBackup;
  const { rows } = await query(sql, [hashSecret(sessionId)]);
  return rows[0] ?? null;
});

export const getJoinUser = cache(async function getJoinUser() {
  const jar = await cookies();
  const current = await userForSession(jar.get('sv_join')?.value);
  if (isJoinAccount(current)) return current;
  const legacy = await userForSession(jar.get('sv_session')?.value);
  if (isJoinAccount(legacy)) return legacy;
  return null;
});

export const getUser = cache(async function getUser() {
  const jar = await cookies();
  if (jar.get('sv_join')?.value) return null;
  const user = await userForSession(jar.get('sv_session')?.value);
  if (!user || isJoinAccount(user)) return null;
  return user;
});

export async function boardUser() {
  return getUser();
}

/** Signed-in board user for tabs and Benutzerverwaltung. A login URL must match the session. */
export const getBoardChromeUser = cache(async function getBoardChromeUser() {
  const user = await getUser();
  if (!user) return null;
  const token = (await headers()).get('x-login-token');
  if (!token) return user;
  return (await tokenMatchesSession(user, token)) ? user : null;
});

export async function joinRecorder() {
  const current = await getJoinUser();
  if (isJoinAccount(current)) return current;
  try {
    const { rows } = await query(
      `SELECT id, name, role_label, can_write, is_treasurer, members_access, join_link
       FROM users
       WHERE join_link = TRUE
       ORDER BY id
       LIMIT 1`
    );
    const user = rows[0] ?? null;
    return isJoinAccount(user) ? user : null;
  } catch {
    // Optional audit actor only — never block the public Beitritt on schema gaps.
    return null;
  }
}
