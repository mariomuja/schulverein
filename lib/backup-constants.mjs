export const BACKUP_FORMAT = 1;
export const RESTORE_CONFIRM_WORD = 'WIEDERHERSTELLEN';
export const BACKUP_BLOB_PREFIX = 'schulverein-backups/';
export const BACKUP_RETENTION = 10;
/** Never dump/restore migration bookkeeping (often owner-only; not app data). */
export const BACKUP_EXCLUDED_TABLES = ['schema_migrations'];
