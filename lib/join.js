import { randomBytes } from 'crypto';
import { headers } from 'next/headers';
import { requestOrigin } from './account-links';
import { query, withConnection, withTransaction } from './db';
import {
  confirmationJob,
  enqueueMail,
  markMailAttempt,
  markMailSent,
  pendingMails,
} from './mail-outbox';
import { reportFailure } from './failure';
import { cleanIban, hideIbans, maskIban, sepaIbanParts, validSepaIban } from './iban.mjs';
import { findBankByIban } from './banks.mjs';
import { cleanBic, maskEmail, validBic, validEmail } from './patterns.mjs';
import { assessJoinSeal, issueJoinSeal } from './join-seal.mjs';
import { sendComposedMail, sendPlainMail } from './mail.mjs';
import { joinFailureMailSubject } from './join-failure-notice.mjs';
import { getMailTemplate, sendTemplateMail } from './outgoing-mail';
import { clubName, renderMail } from './mail-templates.mjs';
import { mandateText } from './mandate.mjs';
import { decryptMember, encryptMember } from './member-secret';
import {
  countMembers,
  claimMemberNumber,
  ensureMemberNumber,
  replaceMemberLookup,
  insertMember,
  memberEmailExists,
  memberHolderExists,
  memberIbanExists,
  replaceDraftConfirmation,
  sealMember,
} from './members';
import { usersHaveEmailColumn } from './user-columns.mjs';
import { formatEuro, parseEuroToCents } from './money';
import { accountHolderIsBank, readAccountHolder } from './names';
import { isDisposableEmail } from './disposable-mail.mjs';
import { verifyAltcha } from './altcha';
import { joinDuplicateCheckEnabled } from './join-check';
import { joinCopy } from './join-i18n.mjs';
import { logMemberEvent, memberCreatedText, memberName, membershipConfirmedText } from './changes';
import { hashSecret, rateHash } from './secret';
import { checkRateLimit } from './rate-limit.mjs';

function todayInBerlin() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

async function requestIpHash() {
  const store = await headers();
  const forwarded = store.get('x-forwarded-for') ?? '';
  const ip = forwarded.split(',')[0].trim() || store.get('x-real-ip') || 'unbekannt';
  return rateHash(`join-ip:${ip}`);
}

export function mandateHash(text) {
  return hashSecret(text).slice(0, 20);
}

export function joinMandate(data) {
  const holder =
    String(data.accountHolder ?? '').trim() ||
    `${data.givenName ?? ''} ${data.familyName ?? ''}`.trim();
  return mandateText({
    amount: `${formatEuro(data.contributionCents)} €`,
    accountHolder: holder,
    memberNumber: data.memberNumber,
  });
}

async function rememberMandateNumber(data, save) {
  const number = Number(String(data.memberNumber ?? '').trim());
  if (Number.isInteger(number) && number > 0) return data;
  return withTransaction(async (q) => {
    await q(`SELECT pg_advisory_xact_lock(840221)`);
    const numbered = await ensureMemberNumber(data, q);
    await save(q, numbered);
    return numbered;
  });
}

export function readJoinFields(formData, { board = false } = {}) {
  const rawHolder = String(formData.get('accountHolder') || formData.get('fullName') || '').trim();
  if (!board && rawHolder.length > 0 && rawHolder.length < 5) {
    return { error: 'nameform' };
  }
  const accountHolder = readAccountHolder(rawHolder);
  if (!accountHolder) return { error: board ? 'angaben' : 'nameform' };
  const email = String(formData.get('email') ?? '').trim();
  if (isDisposableEmail(email)) return { error: 'wegwerf' };
  const iban = cleanIban(formData.get('iban'));
  const ibanParts = sepaIbanParts(iban);
  const contributionCents = parseEuroToCents(formData.get('contribution'));
  if (!validEmail(email)) return { error: 'email' };
  if (!ibanParts) return { error: 'iban' };
  const bic = cleanBic(formData.get('bic'));
  // Public Beitritt does not collect BIC; board member form still requires it for non-EEA.
  if (board && !ibanParts.eea && !validBic(bic)) return { error: 'bic' };
  if (contributionCents == null || contributionCents < 2500 || contributionCents > 100000)
    return { error: 'angaben' };
  const joinedOn = board
    ? String(formData.get('joinedOn') ?? '')
        .trim()
        .slice(0, 10)
    : '';
  if (joinedOn && !/^\d{4}-\d{2}-\d{2}$/.test(joinedOn)) return { error: 'angaben' };
  const memberNumber = board
    ? String(formData.get('memberNumber') ?? '')
        .trim()
        .slice(0, 20)
    : '';
  return {
    data: {
      familyName: '',
      givenName: '',
      email,
      contributionCents,
      joinedOn,
      bic: ibanParts.eea ? '' : board ? bic : '',
      bankName: '',
      iban,
      accountHolder,
      memberNumber,
    },
    ibanParts,
  };
}

export async function resolveJoinBank(data, ibanParts) {
  if (ibanParts.country !== 'DE') return { data };
  const bank = await findBankByIban(data.iban);
  if (!bank || !validBic(bank.bic)) return { error: 'bank' };
  return {
    data: {
      ...data,
      bic: bank.bic,
      bankName: bank.name,
    },
  };
}

export async function alreadyRecorded(
  { accountHolder, email, iban },
  { confirmedOnly = false, q = null } = {}
) {
  if (!(await joinDuplicateCheckEnabled())) return false;
  const scope = { confirmedOnly, q };
  if (accountHolder && (await memberHolderExists(accountHolder, scope))) return true;
  if (validEmail(email) && (await memberEmailExists(email, scope))) return true;
  if (validSepaIban(iban) && (await memberIbanExists(iban, scope))) return true;
  return false;
}

async function storePendingJoin(user, data, { kind }) {
  const token = randomBytes(32).toString('base64url');
  const confirmHash = hashSecret(token);
  if (kind === 'request') {
    const ipHash = await requestIpHash();
    const emailHash = rateHash(`join-mail:${data.email.toLocaleLowerCase('de')}`);
    const handle = randomBytes(32).toString('base64url');
    const handleHash = hashSecret(handle);
    const limited = await checkRateLimit(`join-store:${ipHash}`, {
      max: 40,
      windowMs: 60 * 60 * 1000,
    });
    if (!limited.allowed || (await overLimit(ipHash, emailHash))) return { error: 'rate' };
    const job = confirmationJob({
      token,
      addresses: [data.email],
      accountHolder: data.accountHolder,
      confirmHash,
    });
    try {
      await withTransaction(async (q) => {
        await q(`SELECT pg_advisory_xact_lock(840221)`);
        const numbered = await ensureMemberNumber(data, q);
        data.memberNumber = numbered.memberNumber;
        const inserted = await q(
          `INSERT INTO join_requests (payload, confirm_hash, email_hash, ip_hash, resend_handle_hash, user_id, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW() + INTERVAL '48 hours')
           RETURNING id`,
          [encryptMember(data), confirmHash, emailHash, ipHash, handleHash, user?.id ?? null]
        );
        await claimMemberNumber(q, data.memberNumber, { requestId: inserted.rows[0]?.id });
        await enqueueMail(q, job);
      });
    } catch (error) {
      await reportFailure('beitritt speichern', error);
      return { error: 'angaben' };
    }
    const mailing = await deliverNewConfirmation(job);
    if (mailing.note) return { error: 'mail', reload: true };
    return { ok: true, handle };
  }

  try {
    const stored = await withTransaction(async (q) => {
      const id = await insertMember(user?.id ?? null, data, {
        draft: true,
        confirmHash,
        q,
      });
      if (!id) return null;
      const job = confirmationJob({
        token,
        addresses: [data.email],
        accountHolder: data.accountHolder,
        confirmHash,
      });
      await enqueueMail(q, job);
      return { id, numbered: { ...data }, job };
    });
    if (!stored) return { error: 'angaben' };
    try {
      await logMemberEvent(query, {
        user,
        id: stored.id,
        action: 'mitglied_angelegt',
        detail: memberCreatedText(stored.numbered),
      });
    } catch (error) {
      await reportFailure('mitglied protokoll', error);
    }
    const mailing = await deliverConfirmation(stored.job);
    if (mailing.note) {
      await replaceDraftConfirmation(stored.id, stored.numbered, confirmHash, mailing.note);
      return { ok: true, notice: 'zustellung' };
    }
    return { ok: true, notice: '' };
  } catch (error) {
    await reportFailure('mitglied anlegen', error);
    if (error?.code === 'nummer') return { error: 'angaben' };
    return { error: 'schluessel' };
  }
}

async function countOf(sql, params = []) {
  const { rows } = await query(sql, params);
  return rows[0]?.count ?? 0;
}

export async function cleanupJoin() {
  await query(`DELETE FROM join_requests WHERE expires_at < NOW()`);
  await query(`DELETE FROM join_nonces WHERE created_at < NOW() - INTERVAL '3 hours'`);
}

export async function issueJoinForm() {
  await cleanupJoin();
  const ipHash = await requestIpHash();
  const limited = await checkRateLimit(`join-form:${ipHash}`, {
    max: 80,
    windowMs: 60 * 60 * 1000,
  });
  if (!limited.allowed) return { limited: true };
  const ownLoads = await countOf(
    `SELECT COUNT(*)::int AS count FROM join_nonces WHERE ip_hash = $1 AND created_at > NOW() - INTERVAL '1 hour'`,
    [ipHash]
  );
  const allLoads = await countOf(
    `SELECT COUNT(*)::int AS count FROM join_nonces WHERE created_at > NOW() - INTERVAL '1 hour'`
  );
  if (ownLoads >= 80 || allLoads >= 500) return { limited: true };
  const ticket = issueJoinSeal();
  await query(`INSERT INTO join_nonces (nonce_hash, ip_hash) VALUES ($1, $2)`, [
    hashSecret(ticket.nonce),
    ipHash,
  ]);
  return { limited: false, ...ticket };
}

async function consumeNonce(nonce) {
  const updated = await query(
    `UPDATE join_nonces
     SET used_at = NOW()
     WHERE nonce_hash = $1 AND used_at IS NULL AND created_at > NOW() - INTERVAL '2 hours'
     RETURNING nonce_hash`,
    [hashSecret(nonce)]
  );
  return updated.rowCount > 0;
}

async function overLimit(ipHash, emailHash) {
  const own = await countOf(
    `SELECT COUNT(*)::int AS count FROM join_requests WHERE ip_hash = $1 AND created_at > NOW() - INTERVAL '1 hour'`,
    [ipHash]
  );
  if (own >= 40) return true;
  const all = await countOf(
    `SELECT COUNT(*)::int AS count FROM join_requests WHERE created_at > NOW() - INTERVAL '1 hour'`
  );
  if (all >= 150) return true;
  const sameEmail = await countOf(
    `SELECT COUNT(*)::int AS count FROM join_requests WHERE email_hash = $1 AND created_at > NOW() - INTERVAL '1 day'`,
    [emailHash]
  );
  return sameEmail >= 5;
}

const deliveryFailed = 'Die Bestätigungsmail konnte nicht zugestellt werden.';

async function retireUnsentConfirmation(q, confirmHash) {
  const hash = String(confirmHash ?? '').trim();
  if (!hash) return;
  await q(
    `UPDATE mail_outbox SET attempts = 5
     WHERE idempotency_key = $1 AND sent_at IS NULL`,
    [`beitritt:${hash}`]
  );
}

export async function deliverConfirmation(job) {
  return withConnection(async (q) => {
    await q(`SELECT pg_advisory_lock(hashtext($1)::bigint)`, [job.idempotencyKey]);
    try {
      const { rows } = await q(
        `SELECT sent_at, attempts FROM mail_outbox WHERE idempotency_key = $1`,
        [job.idempotencyKey]
      );
      const row = rows[0];
      if (!row || row.sent_at || Number(row.attempts) >= 5) {
        return { note: row?.sent_at ? '' : deliveryFailed };
      }
      const mailing = await sendConfirmationMail(job.payload);
      if (mailing.note) await markMailAttempt(q, job.idempotencyKey);
      else await markMailSent(q, job.idempotencyKey);
      return mailing;
    } finally {
      try {
        await q(`SELECT pg_advisory_unlock(hashtext($1)::bigint)`, [job.idempotencyKey]);
      } catch (error) {
        await reportFailure('beitritt outbox', error);
      }
    }
  });
}

async function retryPendingConfirmations(currentKey = '') {
  const pending = await pendingMails();
  let current = null;
  let seen = false;
  let retried = 0;
  for (const job of pending) {
    if (job.purpose !== 'beitritt' || !job.payload?.token) continue;
    const mailing = await deliverConfirmation(job);
    retried += 1;
    if (currentKey && job.idempotencyKey === currentKey) {
      seen = true;
      current = mailing;
    }
  }
  if (currentKey) return seen ? current : null;
  return { retried };
}

/** Drain pending Beitritt confirmation mails (cron / maintenance). */
export async function retryPendingJoinMails() {
  return retryPendingConfirmations();
}

async function deliverNewConfirmation(job) {
  const retried = await retryPendingConfirmations(job.idempotencyKey);
  if (retried) return retried;
  return deliverConfirmation(job);
}

export async function sendConfirmationMail({ token, addresses, accountHolder = '' }) {
  const url = `${await requestOrigin()}/beitritt/bestaetigen/${token}`;
  if (!/^https?:\/\/[^\s]+\/beitritt\/bestaetigen\/[A-Za-z0-9_-]{20,128}$/.test(url)) {
    return { note: 'Die Bestätigungsmail konnte nicht zugestellt werden.' };
  }
  // Playwright / local E2E: skip SMTP; confirmation link stays in mail_outbox.
  if (process.env.SCHULVEREIN_E2E === '1') return { note: '' };
  const sent = await sendTemplateMail({
    templateId: 'beitritt',
    addresses,
    values: { Kontoinhaber: accountHolder, Link: url },
  });
  let note = '';
  if (sent === false) note = 'Die Bestätigungsmail konnte nicht zugestellt werden.';
  else if (sent === 'partial')
    note = 'Die Bestätigungsmail konnte nicht an alle angegebenen Adressen zugestellt werden.';
  return { note };
}

export async function readJoinResume(handle) {
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(handle ?? '')) return '';
  try {
    const { rows } = await query(
      `SELECT payload FROM join_requests
       WHERE resend_handle_hash = $1 AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 1`,
      [hashSecret(handle)]
    );
    if (!rows[0]) return '';
    const email = String(decryptMember(rows[0].payload).email ?? '').trim();
    return maskEmail(email);
  } catch (error) {
    await reportFailure('beitritt erneut', error);
    return '';
  }
}

export async function resendJoinConfirmationById(id) {
  const requestId = Number(id);
  if (!Number.isInteger(requestId) || requestId <= 0) return { error: 'keine' };
  const { rows } = await query(
    `SELECT payload FROM join_requests WHERE id = $1 AND expires_at > NOW()`,
    [requestId]
  );
  if (!rows[0]) return { error: 'keine' };
  try {
    const email = String(decryptMember(rows[0].payload).email ?? '').trim();
    return await resendJoinConfirmation(email);
  } catch (error) {
    await reportFailure('beitritt erneut', error);
    return { error: 'mail' };
  }
}

export async function resendJoinConfirmation(email) {
  const address = String(email ?? '').trim();
  if (!validEmail(address)) return { error: 'email' };
  const folded = address.toLocaleLowerCase('de');
  const emailHash = rateHash(`join-mail:${folded}`);
  const legacyHash = hashSecret(`join-mail:${folded}`);
  const token = randomBytes(32).toString('base64url');
  const confirmHash = hashSecret(token);
  let job = null;
  try {
    const found = await withTransaction(async (q) => {
      const { rows } = await q(
        `SELECT id, payload, confirm_hash, resend_count, expires_at
         FROM join_requests
         WHERE email_hash IN ($1, $2) AND expires_at > NOW()
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [emailHash, legacyHash]
      );
      const row = rows[0];
      if (!row) return null;
      if (Number(row.resend_count) >= 5) return 'rate';
      const data = decryptMember(row.payload);
      job = confirmationJob({
        token,
        addresses: [address],
        accountHolder: String(data.accountHolder ?? ''),
        confirmHash,
      });
      await retireUnsentConfirmation(q, row.confirm_hash);
      await q(
        `UPDATE join_requests
         SET confirm_hash = $2, resend_count = resend_count + 1, expires_at = NOW() + INTERVAL '48 hours'
         WHERE id = $1`,
        [row.id, confirmHash]
      );
      await enqueueMail(q, job);
      return 'ok';
    });
    if (found === 'rate') return { error: 'rate' };
    if (!found) return { error: 'keine' };
  } catch (error) {
    await reportFailure('beitritt erneut', error);
    return { error: 'mail' };
  }
  const mailing = await deliverNewConfirmation(job);
  if (mailing.note) return { error: 'mail' };
  return { ok: true };
}

export async function resendJoinByHandle(handle) {
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(handle ?? '')) return { error: 'keine' };
  const token = randomBytes(32).toString('base64url');
  const confirmHash = hashSecret(token);
  let job = null;
  try {
    const found = await withTransaction(async (q) => {
      const { rows } = await q(
        `SELECT id, payload, confirm_hash, resend_count, expires_at
         FROM join_requests
         WHERE resend_handle_hash = $1 AND expires_at > NOW()
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [hashSecret(handle)]
      );
      const row = rows[0];
      if (!row) return null;
      if (Number(row.resend_count) >= 5) return 'rate';
      const data = decryptMember(row.payload);
      const address = String(data.email ?? '').trim();
      if (!validEmail(address)) return 'email';
      job = confirmationJob({
        token,
        addresses: [address],
        accountHolder: String(data.accountHolder ?? ''),
        confirmHash,
      });
      await retireUnsentConfirmation(q, row.confirm_hash);
      await q(
        `UPDATE join_requests
         SET confirm_hash = $2, resend_count = resend_count + 1, expires_at = NOW() + INTERVAL '48 hours'
         WHERE id = $1`,
        [row.id, confirmHash]
      );
      await enqueueMail(q, job);
      return 'ok';
    });
    if (found === 'rate') return { error: 'rate' };
    if (found === 'email') return { error: 'email' };
    if (!found) return { error: 'keine' };
  } catch (error) {
    await reportFailure('beitritt erneut', error);
    return { error: 'mail' };
  }
  const mailing = await deliverNewConfirmation(job);
  if (mailing.note) return { error: 'mail' };
  return { ok: true };
}

/** Board/app user addresses for „Hinweis: neues Mitglied“ (CC list). */
export async function boardNotifyEmails() {
  if (!(await usersHaveEmailColumn())) return [];
  const { rows } = await query(
    `SELECT email
     FROM users
     WHERE join_link = FALSE
       AND email IS NOT NULL
       AND btrim(email) <> ''
     ORDER BY sort_order, id`
  );
  const seen = new Set();
  const addresses = [];
  for (const row of rows) {
    const address = String(row.email ?? '')
      .replace(/[\r\n]+/g, ' ')
      .trim();
    if (!validEmail(address)) continue;
    const key = address.toLocaleLowerCase('de');
    if (seen.has(key)) continue;
    seen.add(key);
    addresses.push(address);
  }
  return addresses;
}

function newMemberNoticeKey(memberId) {
  const id = Number(memberId);
  return Number.isInteger(id) && id > 0 ? `neues-mitglied:${id}` : '';
}

/**
 * Notify Benutzerverwaltung users about a new member (once per member id).
 * First address is To; the rest are CC. Never goes to the new member or schulverein@.
 */
export async function notifyBoardNewMember({ accountHolder = '', memberId } = {}) {
  const board = await boardNotifyEmails();
  if (board.length === 0) return false;
  const template = await getMailTemplate('neues-mitglied');
  if (!template) return false;
  const count = await countMembers();
  const values = {
    Verein: clubName,
    Kontoinhaber: String(accountHolder ?? '').trim(),
    Anzahl: String(count),
  };
  const subject = renderMail(template.subject, values)
    .replace(/[\r\n]+/g, ' ')
    .trim();
  const text = renderMail(template.body, values);
  if (!subject || !text.trim()) return false;

  const key = newMemberNoticeKey(memberId);
  const send = () =>
    sendComposedMail({
      to: [board[0]],
      cc: board.slice(1),
      subject,
      text,
      purpose: 'neues-mitglied',
    });

  if (!key) return send();

  return withConnection(async (q) => {
    await q(`SELECT pg_advisory_lock(hashtext($1)::bigint)`, [key]);
    try {
      await enqueueMail(q, {
        idempotencyKey: key,
        purpose: 'neues-mitglied',
        payload: {
          memberId: Number(memberId),
          accountHolder: String(accountHolder ?? '').trim(),
        },
      });
      const { rows } = await q(`SELECT sent_at FROM mail_outbox WHERE idempotency_key = $1`, [key]);
      if (rows[0]?.sent_at) return false;
      const sent = await send();
      if (sent) await markMailSent(q, key);
      else await markMailAttempt(q, key);
      return sent;
    } finally {
      await q(`SELECT pg_advisory_unlock(hashtext($1)::bigint)`, [key]);
    }
  });
}

export async function sendJoinFeedback(user, text, email) {
  const feedback = String(text ?? '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (!feedback) return { error: 'leer' };
  if (feedback.length > 2000) return { error: 'lang' };
  const address = String(email ?? '').trim();
  if (!validEmail(address)) return { error: 'adresse' };
  const recent = await query(
    `SELECT COUNT(*)::int AS count
     FROM audit_log
     WHERE action = 'beitritt_feedback' AND occurred_at > NOW() - INTERVAL '1 hour'`
  );
  const limited = await checkRateLimit('join-feedback', { max: 20, windowMs: 60 * 60 * 1000 });
  if (!limited.allowed || (recent.rows[0]?.count ?? 0) >= 20) return { error: 'rate' };
  await query(
    `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
     VALUES ($1, $2, 'beitritt_feedback', $3)`,
    [
      user?.id ?? null,
      user?.name ?? 'Neues Mitglied',
      hideIbans(`Feedback aus dem Beitrittsformular. Antwort an: ${address}\n${feedback}`),
    ]
  );
  return { ok: true };
}

export async function sendWelcomeMail({
  addresses,
  accountHolder = '',
  memberId,
  notifyClub = false,
} = {}) {
  const list = Array.isArray(addresses) ? addresses.filter(Boolean) : [];
  if (list.length === 0) return false;
  const values = { Kontoinhaber: accountHolder };
  let sent = false;
  try {
    sent = await sendTemplateMail({
      templateId: 'willkommen',
      addresses: list,
      values,
    });
  } catch (error) {
    await reportFailure('willkommen mail', error);
    return false;
  }
  // Board notify is idempotent per memberId; prefer calling notifyBoardNewMember
  // from confirmJoin so welcome retries never spam the Vorstand.
  if (notifyClub && (sent === true || sent === 'partial')) {
    try {
      await notifyBoardNewMember({ accountHolder, memberId });
    } catch (error) {
      await reportFailure('vereinsmail', error);
    }
  }
  return sent;
}

export async function readWelcomeMember(id) {
  const memberId = Number(id);
  if (!Number.isInteger(memberId) || memberId <= 0) return null;
  const { rows } = await query(
    `SELECT payload FROM members WHERE id = $1 AND deleted_at IS NULL AND confirmed_at IS NOT NULL`,
    [memberId]
  );
  if (!rows[0]) return null;
  try {
    const data = decryptMember(rows[0].payload);
    return {
      accountHolder: String(data.accountHolder ?? ''),
      email: String(data.email ?? ''),
    };
  } catch (error) {
    await reportFailure('willkommen lesen', error);
    return null;
  }
}

const joinFailureNotice = 'noreply.schulverein.heidberg@gmail.com';
const germanJoin = joinCopy('de');
const failureText = {
  angaben: germanJoin.angaben,
  nameform: germanJoin.nameform,
  email: germanJoin.emailInvalid,
  iban: germanJoin.ibanInvalid,
  bank: germanJoin.bankMissing,
  bic: germanJoin.bicInvalid,
  mail: germanJoin.mailFail,
  rate: germanJoin.rate,
  wegwerf: germanJoin.disposable,
  mindest: germanJoin.minimum,
  mensch: germanJoin.human,
  abgelehnt: germanJoin.rejected,
  pruefung: germanJoin.checking,
};

function clipField(value, max) {
  return String(value ?? '')
    .replace(/\u0000/g, '') // eslint-disable-line no-control-regex
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, max);
}

export function joinAttemptFields(formData) {
  const read = (name, max) => clipField(formData?.get?.(name), max);
  return {
    accountHolder: read('accountHolder', 170) || read('fullName', 170),
    email: read('email', 240),
    iban: read('iban', 42),
    bic: read('bic', 11),
    contribution: read('contribution', 20),
    contributionChoice: read('contributionChoice', 20),
    bankName: read('bankName', 120),
    feedback: read('feedback', 2000),
    feedbackEmail: read('feedbackEmail', 240),
    fax: read('fax', 80),
  };
}

function failureParts(code) {
  const raw = String(code ?? '').trim();
  const errorCode = /^[a-z]{3,20}$/.test(raw) ? raw : 'angaben';
  return { errorCode, message: failureText[errorCode] || germanJoin.angaben };
}

function protocolText(errorCode, message, fields, { forMail = false } = {}) {
  const line = (label, value) => `${label}: ${value || '—'}`;
  const lines = ['Ein Beitritt konnte nicht abgeschlossen werden.', ''];
  if (!forMail) {
    lines.push(`Prüfung: ${errorCode}`);
    lines.push(`Hinweis: ${message}`);
    lines.push('');
  }
  lines.push(line('Kontoinhaber', fields.accountHolder), line('E-Mail-Adresse', fields.email));
  if (!forMail) lines.push(line('BIC', fields.bic));
  lines.push(
    line('Beitrag', fields.contribution),
    line('Beitragsauswahl', fields.contributionChoice),
    line('Bank', fields.bankName)
  );
  if (!forMail) {
    lines.push(line('Feedback', fields.feedback));
    lines.push(line('eMail-Adresse', fields.feedbackEmail));
  }
  if (fields.fax) lines.push(line('Fax', fields.fax));
  return hideIbans(lines.join('\n'));
}

/** Client/field validation — audit only; do not email (noise / abuse). */
const joinFailureMailSkipped = new Set([
  'email',
  'iban',
  'bic',
  'bank',
  'nameform',
  'mindest',
  'pruefung',
  'wegwerf',
  'mensch',
]);

export async function joinFailureReportAllowed() {
  const limited = await checkRateLimit(`join-failure-report:${await requestIpHash()}`, {
    max: 15,
    windowMs: 60 * 60 * 1000,
  });
  return limited.allowed;
}

export async function recordJoinFailure(user, formData, code) {
  const { errorCode, message } = failureParts(code);
  const fields = joinAttemptFields(formData);
  const detail = protocolText(errorCode, message, fields);
  const mailText = protocolText(errorCode, message, fields, { forMail: true });
  try {
    await query(
      `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
       VALUES ($1, $2, 'beitritt_fehler', $3)`,
      [user?.id ?? null, user?.name || 'Beitrittsformular', detail]
    );
  } catch (error) {
    await reportFailure('beitritt protokoll', error);
  }
  if (joinFailureMailSkipped.has(errorCode)) return;
  if (!(await joinFailureReportAllowed())) return;
  try {
    const sent = await sendPlainMail({
      to: joinFailureNotice,
      subject: joinFailureMailSubject(fields.accountHolder),
      text: mailText,
    });
    if (!sent) {
      await reportFailure(
        'beitritt fehlermail',
        Object.assign(new Error('nicht zugestellt'), { code: 'mail' })
      );
    }
  } catch (error) {
    await reportFailure('beitritt fehlermail', error);
  }
}

async function evaluateJoinRequest(user, formData) {
  const sealError = assessJoinSeal({
    issued: formData.get('issued'),
    nonce: formData.get('nonce'),
    seal: formData.get('seal'),
  });
  if (sealError) return { error: sealError };
  if (String(formData.get('fax') ?? '').trim() || formData.get('client') !== '1') {
    return { error: 'angaben' };
  }
  const rawHolder = String(formData.get('accountHolder') || formData.get('fullName') || '').trim();
  if (rawHolder.length > 0 && rawHolder.length < 5) return { error: 'nameform' };
  const accountHolder = readAccountHolder(rawHolder);
  if (!accountHolder) return { error: 'nameform' };
  const email = String(formData.get('email') ?? '').trim();
  if (validEmail(email) && isDisposableEmail(email)) return { error: 'wegwerf' };
  const iban = cleanIban(formData.get('iban'));
  if (await alreadyRecorded({ accountHolder, email, iban })) return { error: 'abgelehnt' };
  const human = await verifyAltcha(formData.get('altcha'), formData.get('nonce'));
  if (!human.ok) return { error: 'mensch', reload: true };
  const nonce = String(formData.get('nonce'));
  const parsed = readJoinFields(formData);
  if (parsed.error) return parsed;
  const banked = await resolveJoinBank(parsed.data, parsed.ibanParts);
  if (banked.error) return { error: 'bank', reload: true };
  if (accountHolderIsBank(banked.data.accountHolder, banked.data.bankName))
    return { error: 'nameform' };
  if (!(await consumeNonce(nonce))) return { error: 'angaben' };
  return storePendingJoin(user, banked.data, { kind: 'request' });
}

export async function submitJoinRequest(user, formData) {
  try {
    const result = await evaluateJoinRequest(user, formData);
    if (result?.error) await recordJoinFailure(user, formData, result.error);
    return result;
  } catch (error) {
    await reportFailure('beitritt', error);
    await recordJoinFailure(user, formData, 'angaben');
    return { error: 'angaben' };
  }
}

export async function submitBoardMember(user, formData) {
  const parsed = readJoinFields(formData, { board: true });
  if (parsed.error) return { error: parsed.error };
  const banked = await resolveJoinBank(parsed.data, parsed.ibanParts);
  if (banked.error) return { error: 'bank' };
  if (accountHolderIsBank(banked.data.accountHolder, banked.data.bankName))
    return { error: 'angaben' };
  if (await alreadyRecorded(banked.data)) return { error: 'abgelehnt' };
  return storePendingJoin(user, banked.data, { kind: 'draft' });
}

function publicView(data) {
  const accountHolder =
    String(data.accountHolder ?? '').trim() ||
    `${data.givenName ?? ''} ${data.familyName ?? ''}`.trim();
  return {
    givenName: data.givenName ?? '',
    familyName: data.familyName ?? '',
    email: data.email ?? '',
    contributionCents: data.contributionCents ?? null,
    accountHolder,
    ibanMasked: maskIban(data.iban),
    mandate: joinMandate({ ...data, accountHolder }),
  };
}

export async function readJoinRequest(token) {
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token ?? '')) return null;
  await cleanupJoin();
  const hash = hashSecret(token);
  const pending = await query(
    `SELECT id, payload, confirm_expires_at
     FROM members
     WHERE confirm_hash = $1 AND confirmed_at IS NULL AND deleted_at IS NULL`,
    [hash]
  );
  const draft = pending.rows[0];
  if (draft) {
    if (new Date(draft.confirm_expires_at).getTime() <= Date.now()) {
      await query(
        `UPDATE members
         SET confirmation_note = $2
         WHERE id = $1 AND confirmed_at IS NULL`,
        [draft.id, 'Der Bestätigungslink ist abgelaufen. Die Mail kann erneut gesendet werden.']
      );
      return null;
    }
    try {
      const data = decryptMember(draft.payload);
      const numbered = await rememberMandateNumber(data, (q, next) => {
        const sealed = sealMember(next);
        if (!sealed) {
          return q(`UPDATE members SET payload = $2 WHERE id = $1 AND confirmed_at IS NULL`, [
            draft.id,
            encryptMember(next),
          ]);
        }
        return q(
          `UPDATE members
           SET payload = $2, joined_on = $3, account_holder = $4, iban = $5
           WHERE id = $1 AND confirmed_at IS NULL`,
          [draft.id, sealed.payload, sealed.joinedOn, sealed.accountHolder, sealed.iban]
        );
      });
      return publicView(numbered);
    } catch (error) {
      await reportFailure('beitritt lesen', error);
      return null;
    }
  }
  const { rows } = await query(
    `SELECT payload, expires_at FROM join_requests WHERE confirm_hash = $1`,
    [hash]
  );
  const row = rows[0];
  if (!row || new Date(row.expires_at).getTime() <= Date.now()) return null;
  try {
    const data = decryptMember(row.payload);
    const numbered = await rememberMandateNumber(data, (q, next) =>
      q(`UPDATE join_requests SET payload = $2 WHERE confirm_hash = $1`, [
        hash,
        encryptMember(next),
      ])
    );
    return publicView(numbered);
  } catch (error) {
    await reportFailure('beitritt lesen', error);
    return null;
  }
}

export async function confirmJoinRequest(token, mandateHashValue) {
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token ?? '')) return { error: 'ungueltig' };
  try {
    return await withTransaction(async (q) => {
      await q(`SELECT pg_advisory_xact_lock(840221)`);
      const hash = hashSecret(token);
      const draft = await q(
        `SELECT id, payload, confirm_expires_at
         FROM members
         WHERE confirm_hash = $1 AND confirmed_at IS NULL AND deleted_at IS NULL
         FOR UPDATE`,
        [hash]
      );
      const pendingMember = draft.rows[0];
      if (pendingMember) {
        if (new Date(pendingMember.confirm_expires_at).getTime() <= Date.now()) {
          await q(
            `UPDATE members SET confirmation_note = $2 WHERE id = $1 AND confirmed_at IS NULL`,
            [
              pendingMember.id,
              'Der Bestätigungslink ist abgelaufen. Die Mail kann erneut gesendet werden.',
            ]
          );
          return { error: 'ungueltig' };
        }
        const data = decryptMember(pendingMember.payload);
        const numbered = await ensureMemberNumber(data, q, pendingMember.id);
        const text = joinMandate(numbered);
        if (mandateHashValue !== mandateHash(text)) return { error: 'neu' };
        const record = {
          ...numbered,
          joinedOn: todayInBerlin(),
          mandateText: text,
          mandateAcceptedAt: new Date().toISOString(),
        };
        const sealed = sealMember(record);
        if (!sealed) return { error: 'ungueltig' };
        await q(
          `UPDATE members
           SET payload = $2, confirmed_at = NOW(), confirm_hash = NULL,
               confirm_expires_at = NULL, confirmation_note = NULL,
               joined_on = $3, account_holder = $4, iban = $5
           WHERE id = $1`,
          [pendingMember.id, sealed.payload, sealed.joinedOn, sealed.accountHolder, sealed.iban]
        );
        await replaceMemberLookup(q, pendingMember.id, record);
        await logMemberEvent(q, {
          user: { name: memberName(record) || 'Mitglied' },
          id: pendingMember.id,
          action: 'beitritt',
          detail: membershipConfirmedText(record),
        });
        return {
          ok: true,
          welcome: {
            email: record.email ?? '',
            accountHolder: record.accountHolder ?? '',
            memberId: pendingMember.id,
          },
        };
      }
      const found = await q(
        `SELECT j.id, j.payload, j.expires_at, j.user_id, u.name AS user_name
         FROM join_requests j
         LEFT JOIN users u ON u.id = j.user_id
         WHERE j.confirm_hash = $1
         FOR UPDATE OF j`,
        [hashSecret(token)]
      );
      const row = found.rows[0];
      if (!row || new Date(row.expires_at).getTime() <= Date.now()) {
        if (row) await q(`DELETE FROM join_requests WHERE id = $1`, [row.id]);
        return { error: 'ungueltig' };
      }
      const data = decryptMember(row.payload);
      const numbered = await ensureMemberNumber(data, q, null, row.id);
      const text = joinMandate(numbered);
      if (mandateHashValue !== mandateHash(text)) return { error: 'neu' };
      if (await alreadyRecorded(numbered, { confirmedOnly: true, q })) return { error: 'belegt' };
      const record = {
        ...numbered,
        joinedOn: todayInBerlin(),
        mandateText: text,
        mandateAcceptedAt: new Date().toISOString(),
      };
      const sealed = sealMember(record);
      if (!sealed) return { error: 'ungueltig' };
      const inserted = await q(
        `INSERT INTO members (payload, created_by, confirmed_at, joined_on, account_holder, iban)
         VALUES ($1, $2, NOW(), $3, $4, $5) RETURNING id`,
        [sealed.payload, row.user_id, sealed.joinedOn, sealed.accountHolder, sealed.iban]
      );
      const memberId = inserted.rows[0]?.id;
      await q(`UPDATE member_numbers SET member_id = $2, request_id = NULL WHERE request_id = $1`, [
        row.id,
        memberId,
      ]);
      await claimMemberNumber(q, record.memberNumber, { memberId });
      await replaceMemberLookup(q, memberId, record);
      await q(`DELETE FROM join_requests WHERE id = $1`, [row.id]);
      await logMemberEvent(q, {
        user: { name: memberName(record) || 'Mitglied' },
        id: inserted.rows[0]?.id,
        action: 'beitritt',
        detail: membershipConfirmedText(record),
      });
      await logMemberEvent(q, {
        user: { id: row.user_id, name: row.user_name },
        id: inserted.rows[0]?.id,
        action: 'mitglied_angelegt',
        detail: memberCreatedText(record),
      });
      return {
        ok: true,
        welcome: {
          email: record.email ?? '',
          accountHolder: record.accountHolder ?? '',
          memberId: inserted.rows[0]?.id ?? null,
        },
      };
    });
  } catch (error) {
    await reportFailure('beitritt bestaetigen', error);
    return { error: 'ungueltig' };
  }
}
