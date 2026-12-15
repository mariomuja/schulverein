import { query } from './db';
import { reportFailure } from './failure';
import { JOIN_FAILURE_MAIL_SUBJECT } from './join-failure-notice.mjs';

export async function noteAppUse(userId) {
  try {
    const previous = await query(`SELECT last_used_at FROM users WHERE id = $1`, [userId]);
    const lastUsed = previous.rows[0]?.last_used_at ?? null;
    let mailCount = 0;
    if (lastUsed) {
      const mails = await query(
        `SELECT COUNT(*)::int AS count
         FROM sent_mails
         WHERE stored_at > $1
           AND NOT hidden
           AND NOT (
             trim(coalesce(subject, '')) = $2
             OR trim(coalesce(subject, '')) LIKE $2 || ';%'
           )`,
        [lastUsed, JOIN_FAILURE_MAIL_SUBJECT]
      );
      mailCount = Number(mails.rows[0]?.count ?? 0);
    }
    await query(`UPDATE users SET last_used_at = NOW() WHERE id = $1`, [userId]);
    return Number.isInteger(mailCount) && mailCount > 0 ? mailCount : 0;
  } catch (error) {
    await reportFailure('letzte nutzung', error);
    return 0;
  }
}
