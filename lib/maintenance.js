import { query } from './db';
import { cleanupJoin, retryPendingJoinMails } from './join';
import { reportFailure } from './failure';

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

/** Periodic ops: outbox retries, session cleanup, join/rate housekeeping. */
export async function runMaintenance() {
  const summary = {
    joinMails: 0,
    sessions: 0,
    rateLimits: 0,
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
  return summary;
}
