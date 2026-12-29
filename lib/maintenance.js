import { query } from './db';
import { purgeExpiredChatMessages } from './chat.js';
import { cleanupJoin, retryPendingJoinMails } from './join';
import { purgeOldJoinUsage } from './join-usage.mjs';
import { reportFailure } from './failure';

const auditLogRetentionDays = 730;
const errorLogRetentionDays = 180;
const mailLogRetentionDays = 180;

export async function purgeExpiredSessions() {
  const result = await query(`DELETE FROM sessions WHERE expires_at < NOW()`);
  return Number(result.rowCount ?? 0);
}

export async function purgeOldRateLimits() {
  const result = await query(
    `DELETE FROM rate_limits WHERE created_at < NOW() - INTERVAL '2 days'`
  );
  return Number(result.rowCount ?? 0);
}

export async function purgeOldAuditLogs() {
  const result = await query(
    `DELETE FROM audit_log WHERE occurred_at < NOW() - INTERVAL '${auditLogRetentionDays} days'`
  );
  return Number(result.rowCount ?? 0);
}

export async function purgeOldErrorLogs() {
  const result = await query(
    `DELETE FROM error_log WHERE occurred_at < NOW() - INTERVAL '${errorLogRetentionDays} days'`
  );
  return Number(result.rowCount ?? 0);
}

export async function purgeOldMailLogs() {
  const result = await query(
    `DELETE FROM mail_log WHERE occurred_at < NOW() - INTERVAL '${mailLogRetentionDays} days'`
  );
  return Number(result.rowCount ?? 0);
}

export async function countStuckOutboxMails() {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS n FROM mail_outbox WHERE sent_at IS NULL AND attempts >= 5`
  );
  return Number(rows[0]?.n ?? 0);
}

/** Periodic ops: outbox retries, session/log/rate housekeeping. */
export async function runMaintenance() {
  const summary = {
    joinMails: 0,
    stuckMails: 0,
    sessions: 0,
    rateLimits: 0,
    auditLogs: 0,
    errorLogs: 0,
    mailLogs: 0,
    joinUsage: 0,
    chatMessages: 0,
    joinCleanup: true,
  };

  try {
    const mailed = await retryPendingJoinMails();
    summary.joinMails = Number(mailed?.retried ?? 0);
  } catch (error) {
    await reportFailure('wartung outbox', error);
    summary.joinMails = -1;
  }

  try {
    const stuck = await countStuckOutboxMails();
    summary.stuckMails = stuck;
    if (stuck > 0) {
      await reportFailure(
        'wartung outbox steckengeblieben',
        new Error(`${stuck} Bestätigungsmail(s) konnten nicht zugestellt werden.`)
      );
    }
  } catch (error) {
    await reportFailure('wartung outbox zaehler', error);
    summary.stuckMails = -1;
  }

  try {
    summary.sessions = await purgeExpiredSessions();
  } catch (error) {
    await reportFailure('wartung sessions', error);
    summary.sessions = -1;
  }

  try {
    await cleanupJoin();
  } catch (error) {
    await reportFailure('wartung join', error);
    summary.joinCleanup = false;
  }

  try {
    summary.rateLimits = await purgeOldRateLimits();
  } catch (error) {
    await reportFailure('wartung rate', error);
    summary.rateLimits = -1;
  }

  try {
    summary.auditLogs = await purgeOldAuditLogs();
  } catch (error) {
    await reportFailure('wartung audit', error);
    summary.auditLogs = -1;
  }

  try {
    summary.errorLogs = await purgeOldErrorLogs();
  } catch (error) {
    await reportFailure('wartung errorlog', error);
    summary.errorLogs = -1;
  }

  try {
    summary.mailLogs = await purgeOldMailLogs();
  } catch (error) {
    await reportFailure('wartung maillog', error);
    summary.mailLogs = -1;
  }

  try {
    summary.joinUsage = await purgeOldJoinUsage();
  } catch (error) {
    await reportFailure('wartung beitritt nutzung', error);
    summary.joinUsage = -1;
  }

  try {
    summary.chatMessages = await purgeExpiredChatMessages();
  } catch (error) {
    await reportFailure('wartung chat', error);
    summary.chatMessages = -1;
  }

  return summary;
}
