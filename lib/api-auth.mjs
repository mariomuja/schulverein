import { query } from './db.js';
import { isJoinAccount } from './access.js';
import { readBearerToken } from './mail-api-auth.mjs';
import { hashSecret } from './secret.js';
import { tokenPattern } from './login.js';
import { usersHaveBackupAccessColumn, usersHaveEmailColumn } from './user-columns.mjs';

export { readBearerToken };

const boardUserSelectBase = `
  SELECT id, name, role_label, can_write, is_treasurer, members_access,
         documents_access, changes_access, mails_access, stats_access, emails_access,
         applications_access, ledger_access, join_link
`;

/**
 * Resolve a board user from `Authorization: Bearer <login_token>`.
 * Join-link tokens are rejected. Returns null when missing/invalid.
 * @param {string | null | undefined} authorization
 */
export async function boardUserFromBearer(authorization) {
  const presented = readBearerToken(authorization);
  if (!tokenPattern.test(presented)) return null;

  const withBackup = await usersHaveBackupAccessColumn();
  const withEmail = await usersHaveEmailColumn();
  const backupColumn = withBackup ? ', backup_access' : '';
  const emailColumn = withEmail ? ', email' : '';
  const { rows } = await query(
    `${boardUserSelectBase}${emailColumn}${backupColumn}
     FROM users
     WHERE login_token = $1
     LIMIT 1`,
    [hashSecret(presented)]
  );
  const user = rows[0] ?? null;
  if (!user || isJoinAccount(user)) return null;
  return user;
}
