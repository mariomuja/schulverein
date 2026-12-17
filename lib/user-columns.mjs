import { query } from './db.js';

/** @type {boolean | null} */
let backupAccessReady = null;
/** @type {boolean | null} */
let emailReady = null;

/**
 * True when users.backup_access exists (migration 006 / setup-db).
 * Cached for the process lifetime; a missing column fails open as false.
 */
export async function usersHaveBackupAccessColumn(run = query) {
  if (backupAccessReady != null) return backupAccessReady;
  try {
    const result = await run(
      `SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'users'
         AND column_name = 'backup_access'
       LIMIT 1`
    );
    backupAccessReady = result.rowCount > 0;
  } catch {
    backupAccessReady = false;
  }
  return backupAccessReady;
}

/**
 * True when users.email exists (migration 009 / setup-db).
 * Cached for the process lifetime; a missing column fails open as false
 * so the board still loads before Deploy & migrate runs.
 */
export async function usersHaveEmailColumn(run = query) {
  if (emailReady != null) return emailReady;
  try {
    const result = await run(
      `SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'users'
         AND column_name = 'email'
       LIMIT 1`
    );
    emailReady = result.rowCount > 0;
  } catch {
    emailReady = false;
  }
  return emailReady;
}

/** Test helper — reset the process cache. */
export function resetBackupAccessColumnCache() {
  backupAccessReady = null;
}

/** Test helper — reset the process cache. */
export function resetEmailColumnCache() {
  emailReady = null;
}
