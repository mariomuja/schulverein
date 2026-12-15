export const BACKUP_FORMAT = 1;
export const BACKUP_BLOB_PREFIX = 'schulverein-backups/';
export const BACKUP_RETENTION = 10;
/**
 * Never dump/restore these tables:
 * - schema_migrations: owner-only bookkeeping
 * - ephemeral runtime state that is rebuilt in production
 */
export const BACKUP_EXCLUDED_TABLES = [
  'schema_migrations',
  'error_log',
  'mail_log',
  'rate_limits',
  'presence',
  'sessions',
  'join_nonces',
];

/** Rows per INSERT during merge restore (keeps serverless work under maxDuration). */
export const BACKUP_RESTORE_BATCH = 80;
