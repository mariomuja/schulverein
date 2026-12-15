import { query } from './db.js';

/** @type {boolean | null} */
let backupAccessReady = null;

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

/** Test helper — reset the process cache. */
export function resetBackupAccessColumnCache() {
  backupAccessReady = null;
}
