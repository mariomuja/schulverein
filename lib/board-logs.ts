import { query } from './db';
import type { ErrorLogRow, MailLogRow } from '../types/schulverein';

export async function listErrorLogs(limit = 100): Promise<ErrorLogRow[]> {
  const capped = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const result = await query(
    `SELECT id, occurred_at, scope, code, message, stack
     FROM error_log
     ORDER BY occurred_at DESC, id DESC
     LIMIT $1`,
    [capped]
  );
  return result.rows as ErrorLogRow[];
}

export async function listMailLogs(limit = 100): Promise<MailLogRow[]> {
  const capped = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const result = await query(
    `SELECT id, occurred_at, purpose, outcome, stage, smtp_code, detail, recipient_mask
     FROM mail_log
     ORDER BY occurred_at DESC, id DESC
     LIMIT $1`,
    [capped]
  );
  return result.rows as MailLogRow[];
}
