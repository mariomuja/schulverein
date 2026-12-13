'use server';

import { randomBytes } from 'crypto';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { requestOrigin } from '../lib/account-links';
import { getJoinUser, getUser, joinRecorder } from '../lib/auth';
import { isApproved } from '../lib/decision';
import { query, withTransaction } from '../lib/db';
import { reportFailure } from '../lib/failure';
import { formatEuro, formatGermanDate, parseEuroToCents } from '../lib/money';
import { boardHref, documentDay, documentsHref } from '../lib/list-query';
import { consistentName, givenName, readAccountHolder } from '../lib/names';
import {
  applicationCreatedText,
  applicationFieldChanges,
  applicationRemovedText,
  logMemberEvent,
  logMemberFields,
  memberDeletedText,
  memberFieldChanges,
  memberName,
} from '../lib/changes';
import { appendLog, sealApplication } from '../lib/seal';
import { acceptReceipt, maxProtocols, maxReceipts, maxStatementFiles } from '../lib/receipts';
import {
  boardAreas,
  boardAreasForRole,
  boardRoles,
  canAdministerUsers,
  canCloseVoting,
  canEditMembers,
  canInviteAssembly,
  canManageApplications,
  canReadLedger,
  canReadMembers,
  canReadSentMails,
  canWriteMails,
  canWriteProtocols,
  chosenArea,
  isJoinAccount,
  openBoardPath,
  roleLabelFromIds,
} from '../lib/access';
import {
  composeTextGap,
  parseMailAddresses,
  readComposeAttachments,
} from '../lib/mail-compose.mjs';
import { sendComposedMail } from '../lib/mail.mjs';
import {
  confirmJoinRequest,
  readRecentJoinAddress,
  readWelcomeMember,
  recordJoinFailure,
  resendJoinConfirmation,
  resendJoinConfirmationById,
  sendConfirmationMail,
  sendJoinFeedback,
  sendWelcomeMail,
  submitBoardMember,
  submitJoinRequest,
} from '../lib/join';
import { joinLanguage } from '../lib/join-i18n.mjs';
import { validEmail } from '../lib/patterns.mjs';
import {
  ensureMemberNumber,
  getMember,
  markMemberDeleted,
  memberDuty,
  memberFromFields,
  preserveBankData,
  replaceDraftConfirmation,
  restoreMember as restoreMemberRecord,
  splitEmails,
  updateMember as replaceMember,
} from '../lib/members';
import { decryptMember, encryptIban } from '../lib/member-secret';
import { findBankByBlz } from '../lib/banks.mjs';
import { cleanIban, ibanEntryState } from '../lib/iban.mjs';
import { clipInvoiceFiles } from '../lib/payment-snippet';
import { createLoginSession } from '../lib/login';
import { hashSecret, sessionDays } from '../lib/secret';
import { saveParsedLedger } from '../lib/ledger-import.mjs';
import { assignStatementAccount, readStatementPdf } from '../lib/statement.mjs';
import { sendTemplateMail, updateMailTemplate } from '../lib/outgoing-mail';
import { deliverDebitNotice } from '../lib/debit-notice';
import { deliverInvitation, readAgenda } from '../lib/invitation';

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  };
}

async function boardActor() {
  const jar = await cookies();
  if (jar.get('sv_join')?.value) return null;
  const user = await getUser();
  if (isJoinAccount(user)) return null;
  return user;
}

function applicationId(formData) {
  const id = Number(formData.get('applicationId'));
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

export async function saveAuditDate(formData) {
  const user = await boardActor();
  if (!user?.can_write) redirect('/?hinweis=recht');

  const date = String(formData.get('lastAuditDate') ?? '').trim();
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) redirect('/?hinweis=datum');

  const result = await withTransaction(async (q) => {
    const current = await q(
      `SELECT last_audit_date::text AS last_audit_date FROM settings WHERE id = 1`
    );
    const previous = current.rows[0]?.last_audit_date ?? '';
    if (date === previous) return { ok: true };
    if (previous && (!date || date < previous)) return { error: 'zeitraum' };
    await q(`UPDATE settings SET last_audit_date = $1 WHERE id = 1`, [date || null]);
    await appendLog(q, {
      user,
      action: 'kassenpruefung',
      detail: `Datum der letzten Kassenprüfung von ${previous || 'leer'} auf ${date || 'leer'}.`,
    });
    return { ok: true };
  });
  if (result.error) redirect(`/?hinweis=${result.error}`);
  revalidatePath('/');
}

export async function addApplication(formData) {
  const user = await boardActor();
  if (!canManageApplications(user)) redirect('/?hinweis=recht');

  const applicationDate = String(formData.get('applicationDate') ?? '').trim();
  const applicant = cleanName(formData.get('applicant'));
  const purpose = String(formData.get('purpose') ?? '').trim();
  const amountCents = parseEuroToCents(formData.get('amount'));

  if (applicant.length > 0 && applicant.length <= 120 && !validEmail(applicant)) {
    redirect(
      boardHref({
        sort: String(formData.get('sort') ?? ''),
        filter: String(formData.get('filter') ?? ''),
        hinweis: 'adresse',
      })
    );
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(applicationDate) ||
    applicant.length < 1 ||
    applicant.length > 120 ||
    purpose.length < 1 ||
    purpose.length > 500 ||
    amountCents == null
  ) {
    redirect(
      boardHref({
        sort: String(formData.get('sort') ?? ''),
        filter: String(formData.get('filter') ?? ''),
        hinweis: 'antrag',
      })
    );
  }

  await withTransaction(async (q) => {
    const inserted = await q(
      `INSERT INTO applications (application_date, applicant, purpose, amount_cents)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [applicationDate, applicant, purpose, amountCents]
    );
    await appendLog(q, {
      user,
      action: 'antrag_angelegt',
      applicationId: inserted.rows[0].id,
      detail: applicationCreatedText({ applicationDate, applicant, purpose, amountCents }),
    });
    return { ok: true };
  });

  try {
    await sendTemplateMail({
      templateId: 'neuer-antrag',
      addresses: ['schulverein@gymnasium-heidberg.de'],
      values: {
        Datum: formatGermanDate(applicationDate),
        Antragsteller: applicant,
        Zweck: purpose,
        Betrag: `${formatEuro(amountCents)} €`,
      },
    });
  } catch (error) {
    await reportFailure('antrag mail', error);
  }

  revalidatePath('/');
}

export async function removeApplication(formData) {
  const user = await boardActor();
  if (!user?.can_write) redirect('/?hinweis=recht');

  const id = applicationId(formData);
  if (!id) redirect('/?hinweis=antrag');

  const removed = await withTransaction(async (q) => {
    const found = await q(`SELECT applicant FROM applications WHERE id = $1`, [id]);
    const result = await q(
      `DELETE FROM applications
       WHERE id = $1
         AND NOT EXISTS (SELECT 1 FROM votes WHERE application_id = $1)
         AND NOT EXISTS (SELECT 1 FROM vote_records WHERE application_id = $1)`,
      [id]
    );
    if (result.rowCount > 0) {
      await appendLog(q, {
        user,
        action: 'antrag_entfernt',
        applicationId: id,
        detail: applicationRemovedText(found.rows[0]),
      });
    }
    return result;
  });
  if (removed.rowCount === 0) redirect('/?hinweis=stimmen');
  revalidatePath('/');
}

export async function updateApplication(formData) {
  const user = await boardActor();
  if (!user?.can_write) redirect(boardHref({ hinweis: 'recht' }));

  const id = applicationId(formData);
  const applicationDate = String(formData.get('applicationDate') ?? '').trim();
  const applicant = cleanName(formData.get('applicant'));
  const purpose = String(formData.get('purpose') ?? '').trim();
  const amountCents = parseEuroToCents(formData.get('amount'));
  const path = (hinweis) =>
    boardHref({
      sort: String(formData.get('sort') ?? ''),
      filter: String(formData.get('filter') ?? ''),
      hinweis,
      edit: id || '',
    });

  if (applicant.length > 0 && applicant.length <= 120 && !validEmail(applicant)) {
    redirect(path('adresse'));
  }

  if (
    !id ||
    !/^\d{4}-\d{2}-\d{2}$/.test(applicationDate) ||
    applicant.length < 1 ||
    applicant.length > 120 ||
    purpose.length < 1 ||
    purpose.length > 500 ||
    amountCents == null
  ) {
    redirect(path('antrag'));
  }

  const updated = await withTransaction(async (q) => {
    const current = await q(
      `SELECT a.application_date::text AS application_date,
              a.applicant,
              a.purpose,
              a.amount_cents AS current_amount,
              (SELECT COUNT(*)::int FROM users WHERE can_write) AS eligible_count,
              (SELECT COUNT(*)::int
                 FROM votes v
                 JOIN users u ON u.id = v.user_id AND u.can_write
                WHERE v.application_id = a.id AND v.decision = 'yes') AS yes_count
       FROM applications a
       WHERE a.id = $1
         AND a.voting_closed = FALSE
         AND NOT EXISTS (SELECT 1 FROM vote_records r WHERE r.application_id = a.id)
       FOR UPDATE OF a`,
      [id]
    );
    if (current.rowCount === 0) return { rowCount: 0 };
    const row = current.rows[0];
    if (
      isApproved(Number(row.yes_count), Number(row.eligible_count)) &&
      amountCents > row.current_amount
    ) {
      return { error: 'betrag' };
    }
    const result = await q(
      `UPDATE applications
       SET application_date = $2, applicant = $3, purpose = $4, amount_cents = $5
       WHERE id = $1
         AND voting_closed = FALSE
         AND NOT EXISTS (SELECT 1 FROM vote_records WHERE application_id = $1)`,
      [id, applicationDate, applicant, purpose, amountCents]
    );
    if (result.rowCount > 0) {
      const lines = applicationFieldChanges(
        {
          applicationDate: row.application_date,
          applicant: row.applicant,
          purpose: row.purpose,
          amountCents: row.current_amount,
        },
        { applicationDate, applicant, purpose, amountCents }
      );
      for (const line of lines) {
        await appendLog(q, {
          user,
          action: 'antrag_geaendert',
          applicationId: id,
          detail: line,
        });
      }
    }
    return result;
  });
  if (updated?.error) redirect(path(updated.error));
  if (updated.rowCount === 0) redirect(path('geaendert'));
  revalidatePath('/');
}

async function acceptedUploads(formData) {
  const incoming = formData
    .getAll('files')
    .filter((file) => file && typeof file.arrayBuffer === 'function' && file.size > 0);
  if (incoming.length === 0) return null;
  const prepared = [];
  for (const file of incoming) {
    const accepted = acceptReceipt(file);
    if (!accepted) return null;
    prepared.push({ ...accepted, bytes: Buffer.from(await file.arrayBuffer()) });
  }
  return prepared;
}

export async function addReceipts(formData) {
  const user = await boardActor();
  if (!user?.can_write) redirect('/?hinweis=recht');

  const id = applicationId(formData);
  const prepared = await acceptedUploads(formData);
  if (!id || !prepared) redirect('/?hinweis=beleg');

  await withTransaction(async (q) => {
    const open = await q(
      `SELECT 1
       FROM applications a
       WHERE a.id = $1
         AND a.voting_closed = FALSE
         AND NOT EXISTS (SELECT 1 FROM vote_records r WHERE r.application_id = a.id)
       FOR UPDATE`,
      [id]
    );
    if (open.rowCount === 0) redirect('/?hinweis=geaendert');
    const count = await q(
      `SELECT count(*)::int AS n FROM application_files WHERE application_id = $1`,
      [id]
    );
    if (count.rows[0].n + prepared.length > maxReceipts) redirect('/?hinweis=beleg');
    for (const file of prepared) {
      await q(
        `INSERT INTO application_files (application_id, file_name, content_type, content, uploaded_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, file.name, file.type, file.bytes, user.id]
      );
      await appendLog(q, {
        user,
        action: 'beleg_hinzugefuegt',
        applicationId: id,
        detail: file.name,
      });
    }
  });
  let paymentUnread = false;
  try {
    await storeClippedPayment(
      id,
      user,
      prepared.map((file) => ({
        name: file.name,
        type: file.type,
        content: file.bytes,
      }))
    );
  } catch {
    await reportFailure('rechnungsocr', new Error('ocr'));
    paymentUnread = true;
  }
  revalidatePath('/');
  if (paymentUnread) redirect('/?hinweis=ocr');
}

export async function removeReceipt(formData) {
  const user = await boardActor();
  if (!user?.can_write) redirect('/?hinweis=recht');

  const id = Number(formData.get('fileId'));
  if (!Number.isInteger(id) || id <= 0) redirect('/?hinweis=beleg');

  const removed = await withTransaction(async (q) => {
    const result = await q(
      `DELETE FROM application_files f
       USING applications a
       WHERE f.id = $1
         AND f.application_id = a.id
         AND a.voting_closed = FALSE
         AND NOT EXISTS (SELECT 1 FROM vote_records r WHERE r.application_id = a.id)
       RETURNING f.application_id, f.file_name`,
      [id]
    );
    if (result.rowCount === 0) return result;
    await appendLog(q, {
      user,
      action: 'beleg_entfernt',
      applicationId: result.rows[0].application_id,
      detail: result.rows[0].file_name,
    });
    return result;
  });
  if (removed.rowCount === 0) redirect('/?hinweis=geaendert');
  revalidatePath('/');
}

function documentPage(formData, hinweis) {
  return documentsHref({
    sort: String(formData.get('sort') ?? ''),
    column: String(formData.get('spalte') ?? ''),
    hinweis,
  });
}

export async function addProtocols(formData) {
  try {
    const user = await boardActor();
    if (!canWriteProtocols(user)) redirect(documentPage(formData, 'recht'));

    const prepared = await acceptedUploads(formData);
    if (!prepared) redirect(documentPage(formData, 'datei'));

    const stored = await withTransaction(async (q) => {
      const count = await q(`SELECT count(*)::int AS n FROM meeting_protocols`);
      if (count.rows[0].n + prepared.length > maxProtocols) return false;
      for (const file of prepared) {
        await q(
          `INSERT INTO meeting_protocols (file_name, content_type, content, uploaded_by, document_date)
           VALUES ($1, $2, $3, $4, (NOW() AT TIME ZONE 'Europe/Berlin')::date)`,
          [file.name, file.type, file.bytes, user.id]
        );
        await appendLog(q, {
          user,
          action: 'protokoll_hinzugefuegt',
          detail: file.name,
        });
      }
      return true;
    });
    if (!stored) redirect(documentPage(formData, 'datei'));
    revalidatePath('/dokumente');
  } catch (error) {
    await reportFailure('protokoll hinzufuegen', error);
    redirect(documentPage(formData, 'datei'));
  }
}

export async function saveProtocolDate(formData) {
  try {
    const user = await boardActor();
    if (!canWriteProtocols(user)) redirect(documentPage(formData, 'recht'));
    const id = Number(formData.get('fileId'));
    if (!Number.isInteger(id) || id <= 0) redirect(documentPage(formData, 'datei'));
    const day = documentDay(formData.get('documentDate'));
    if (day === null) redirect(documentPage(formData, 'datum'));
    const result = await query(`UPDATE meeting_protocols SET document_date = $2 WHERE id = $1`, [
      id,
      day || null,
    ]);
    if (result.rowCount === 0) redirect(documentPage(formData, 'datei'));
    revalidatePath('/dokumente');
  } catch (error) {
    await reportFailure('protokoll datum', error);
    redirect(documentPage(formData, 'datum'));
  }
}

export async function removeProtocol(formData) {
  const user = await boardActor();
  if (!canWriteProtocols(user)) redirect(documentPage(formData, 'recht'));

  const id = Number(formData.get('fileId'));
  if (!Number.isInteger(id) || id <= 0) redirect(documentPage(formData, 'datei'));

  const removed = await withTransaction(async (q) => {
    const result = await q(`DELETE FROM meeting_protocols WHERE id = $1 RETURNING file_name`, [id]);
    if (result.rowCount === 0) return result;
    await appendLog(q, {
      user,
      action: 'protokoll_entfernt',
      detail: result.rows[0].file_name,
    });
    return result;
  });
  if (removed.rowCount === 0) redirect(documentPage(formData, 'datei'));
  revalidatePath('/dokumente');
}

function statementRedirect(user) {
  return openBoardPath(user) || '/';
}

export async function addStatementFiles(formData) {
  const user = await boardActor();
  if (!canReadLedger(user)) redirect(statementRedirect(user));
  const prepared = await acceptedUploads(formData);
  if (!prepared) redirect('/einnahmen');

  const stored = await withTransaction(async (q) => {
    const count = await q(`SELECT count(*)::int AS n FROM statement_files`);
    if (count.rows[0].n + prepared.length > maxStatementFiles) return false;
    let notice = null;
    for (const file of prepared) {
      await q(
        `INSERT INTO statement_files (file_name, content_type, content, uploaded_by)
         VALUES ($1, $2, $3, $4)`,
        [file.name, file.type, file.bytes, user.id]
      );
      if (file.type === 'application/pdf') {
        const read = await readStatementPdf(file.bytes);
        const parsed = assignStatementAccount(read, file.name);
        const saved = await saveParsedLedger(q, parsed);
        if (!notice && saved?.notice) notice = saved;
      }
      await appendLog(q, {
        user,
        action: 'kontoauszug_hinzugefuegt',
        detail: file.name,
      });
    }
    return notice ?? true;
  });
  if (!stored) redirect('/einnahmen');
  revalidatePath('/einnahmen');
  if (stored?.notice) {
    redirect(
      `/einnahmen?saldoApp=${stored.appBalanceCents}&saldoAuszug=${stored.statementBalanceCents}`
    );
  }
}

export async function removeStatementFile(formData) {
  const user = await boardActor();
  if (!canReadLedger(user)) redirect(statementRedirect(user));
  const id = Number(formData.get('fileId'));
  if (!Number.isInteger(id) || id <= 0) redirect('/einnahmen');
  const removed = await withTransaction(async (q) => {
    const result = await q(`DELETE FROM statement_files WHERE id = $1 RETURNING file_name`, [id]);
    if (result.rowCount === 0) return result;
    await appendLog(q, {
      user,
      action: 'kontoauszug_entfernt',
      detail: result.rows[0].file_name,
    });
    return result;
  });
  if (removed.rowCount === 0) redirect('/einnahmen');
  revalidatePath('/einnahmen');
}

export async function saveApplicationPayment(formData) {
  const user = await boardActor();
  if (!canCloseVoting(user)) return { error: 'recht' };

  const id = applicationId(formData);
  const target = String(formData.get('paymentTarget') ?? '');
  if (!id) return { error: 'antrag' };
  if (target !== 'account') return { error: 'zahlung' };

  const holder = String(formData.get('accountHolder') ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 170);
  const rawIban = String(formData.get('iban') ?? '');
  if (rawIban.trim() !== '' && ibanEntryState(rawIban) !== 'valid') return { error: 'iban' };
  const iban = rawIban.trim() === '' ? '' : cleanIban(rawIban);
  const tail = iban.slice(-4);

  try {
    const updated = await withTransaction(async (q) => {
      const result = await q(
        `UPDATE applications
         SET payment_target = $2, payment_holder = $3, payment_iban = $4
         WHERE id = $1`,
        [id, target, holder, encryptIban(iban)]
      );
      if (result.rowCount === 0) return result;
      await appendLog(q, {
        user,
        action: 'zahlung',
        applicationId: id,
        detail: `Zahlung auf angegebenes Konto${tail ? `, endet auf ${tail}` : ''}.`,
      });
      return result;
    });
    if (updated.rowCount === 0) return { error: 'antrag' };
  } catch (error) {
    await reportFailure('antragszahlung', error);
    return { error: 'zahlung' };
  }
  revalidatePath('/');
  return { ok: true };
}

async function storeClippedPayment(id, user, files, options = {}) {
  const found = await clipInvoiceFiles(files, undefined, options);
  if (!found?.iban) return null;
  const tail = found.iban.slice(-4);
  const stored = await withTransaction(async (q) => {
    const result = await q(
      `UPDATE applications
       SET payment_target = 'account',
           payment_holder = $2,
           payment_iban = $3,
           payment_snippet = COALESCE($4, payment_snippet)
       WHERE id = $1`,
      [id, found.holder ?? '', encryptIban(found.iban), found.png ?? null]
    );
    if (result.rowCount === 0) return null;
    await appendLog(q, {
      user,
      action: 'zahlung',
      applicationId: id,
      detail: `Bankverbindung aus dem Beleg gelesen, endet auf ${tail}.`,
    });
    return found;
  });
  return stored;
}

export async function readInvoicePayment(applicationId) {
  const user = await boardActor();
  if (!canCloseVoting(user)) return { error: 'recht' };
  const id = Number(applicationId);
  if (!Number.isInteger(id) || id <= 0) return { error: 'antrag' };

  try {
    const files = await query(
      `SELECT file_name, content_type, content
       FROM application_files
       WHERE application_id = $1
       ORDER BY id`,
      [id]
    );
    if (!files.rows.length) return { error: 'beleg' };
    const found = await storeClippedPayment(
      id,
      user,
      files.rows.map((row) => ({
        name: row.file_name,
        type: row.content_type,
        content: row.content,
      })),
      { seekProvider: true }
    );
    if (!found?.iban) return { error: 'keine' };
    return {
      ok: true,
      iban: found.iban,
      holder: found.holder,
      several: found.several === true,
      snippet: Boolean(found.png),
    };
  } catch {
    await reportFailure('rechnungsocr', new Error('ocr'));
    return { error: 'ocr' };
  }
}

export async function castVote(formData) {
  const user = await boardActor();
  if (!user?.can_write) redirect('/?hinweis=recht');

  const id = applicationId(formData);
  const decision = String(formData.get('decision') ?? '');
  if (!id || (decision !== 'yes' && decision !== 'no')) redirect('/?hinweis=antrag');

  const approvalMail = await withTransaction(async (q) => {
    const existing = await q(`SELECT voting_closed FROM applications WHERE id = $1 FOR UPDATE`, [
      id,
    ]);
    if (!existing.rows[0]) redirect('/?hinweis=antrag');
    const sealed = await q(`SELECT 1 FROM vote_records WHERE application_id = $1`, [id]);
    if (existing.rows[0].voting_closed || sealed.rowCount > 0) {
      redirect('/?hinweis=geschlossen');
    }
    const tally = await q(
      `SELECT
         COUNT(*) FILTER (WHERE v.decision = 'yes')::int AS vote_yes_count,
         COUNT(*)::int AS vote_eligible_count
       FROM users u
       LEFT JOIN votes v ON v.user_id = u.id AND v.application_id = $1
       WHERE u.can_write`,
      [id]
    );
    const yesCount = Number(tally.rows[0]?.vote_yes_count ?? 0);
    const eligibleCount = Number(tally.rows[0]?.vote_eligible_count ?? 0);
    if (isApproved(yesCount, eligibleCount)) redirect('/?hinweis=beschlossen');
    const previousVote = await q(
      `SELECT decision FROM votes WHERE application_id = $1 AND user_id = $2`,
      [id, user.id]
    );
    await q(
      `INSERT INTO votes (application_id, user_id, decision)
       VALUES ($1, $2, $3)
       ON CONFLICT (application_id, user_id)
       DO UPDATE SET decision = EXCLUDED.decision, updated_at = NOW()`,
      [id, user.id, decision]
    );
    const previous = previousVote.rows[0]?.decision;
    const label = decision === 'yes' ? 'Ja' : 'Nein';
    const detail = previous ? `Von ${previous === 'yes' ? 'Ja' : 'Nein'} auf ${label}.` : label;
    await appendLog(q, {
      user,
      action: 'stimme',
      applicationId: id,
      detail,
    });
    if (decision !== 'yes' || previous === 'yes' || !isApproved(yesCount + 1, eligibleCount))
      return null;
    const application = await q(
      `SELECT applicant AS application_applicant, purpose AS application_purpose, amount_cents AS application_amount
       FROM applications WHERE id = $1`,
      [id]
    );
    const row = application.rows[0] ?? {};
    return {
      applicant: String(row.application_applicant ?? ''),
      purpose: String(row.application_purpose ?? ''),
      amountCents: Number(row.application_amount ?? 0),
    };
  });
  if (approvalMail && validEmail(approvalMail.applicant)) {
    const clubCopy = 'schulverein@gymnasium-heidberg.de';
    const addresses = [approvalMail.applicant];
    if (approvalMail.applicant.toLocaleLowerCase('de') !== clubCopy) addresses.push(clubCopy);
    try {
      await sendTemplateMail({
        templateId: 'antrag-genehmigt',
        addresses,
        values: {
          Zweck: approvalMail.purpose,
          Betrag: `${formatEuro(approvalMail.amountCents)} €`,
        },
      });
    } catch (error) {
      await reportFailure('antrag genehmigt', error);
    }
  }
  revalidatePath('/');
}

function cleanName(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

const readOrNone = new Set(['changesAccess', 'statsAccess', 'emailsAccess', 'ledgerAccess']);

function limitArea(name, value) {
  if (readOrNone.has(name)) return value === 'none' ? 'none' : 'read';
  if (value === 'none' || value === 'read' || value === 'write') return value;
  return 'read';
}

function postedAreas(formData, fallback = null) {
  const values = {};
  for (const [name] of boardAreas) {
    if (!formData.has(name)) {
      values[name] = limitArea(name, fallback ? fallback[name] : 'read');
      continue;
    }
    const chosen = chosenArea(formData.get(name));
    if (!chosen) return null;
    values[name] = limitArea(name, chosen);
  }
  return values;
}

function applicationsChoice(formData) {
  const posted = String(formData.get('applicationsAccess') ?? '');
  if (posted === 'none' || posted === 'read' || posted === 'write') return posted;
  if (formData.get('canWrite') === 'on') return 'write';
  return 'read';
}

function applicationLabel(level) {
  if (level === 'none') return 'kein Zugang';
  if (level === 'write') return 'Schreibrecht';
  return 'Leserecht';
}

function areaSentence(values) {
  return boardAreas
    .map(([name, , label]) => `${label} ${applicationLabel(values[name])}`)
    .join(', ');
}

export async function addUser(formData) {
  const user = await boardActor();
  if (!canAdministerUsers(user)) redirect('/?hinweis=recht');

  const name = givenName(cleanName(formData.get('name')));
  const roleIds = [...new Set(formData.getAll('roles').map(String))].filter((id) =>
    boardRoles.some(([roleId]) => roleId === id)
  );
  const roleLabel = roleLabelFromIds(roleIds);
  const applicationsAccess = applicationsChoice(formData);
  const canWrite = applicationsAccess === 'write';
  const membersAccess = ['read', 'write'].includes(String(formData.get('membersAccess')))
    ? String(formData.get('membersAccess'))
    : 'none';
  const areas = postedAreas(formData, boardAreasForRole(roleLabel));
  if (name.length < 1 || name.length > 120 || roleIds.length === 0 || !areas) {
    redirect('/?hinweis=benutzer');
  }
  const isTreasurer = roleIds.includes('schatzmeister');

  const token = randomBytes(32).toString('base64url');
  let created;
  try {
    await ensureAccess();
    created = await withTransaction(async (q) => {
      const inserted = await q(
        `INSERT INTO users (
           name, role_label, can_write, members_access,
           documents_access, changes_access, mails_access, stats_access, emails_access,
           is_treasurer, sort_order, login_token, applications_access, ledger_access
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
           (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM users),
           $11, $12, $13
         )
         RETURNING id`,
        [
          name,
          roleLabel,
          canWrite,
          membersAccess,
          areas.documentsAccess,
          areas.changesAccess,
          areas.mailsAccess,
          areas.statsAccess,
          areas.emailsAccess,
          isTreasurer,
          hashSecret(token),
          applicationsAccess,
          areas.ledgerAccess,
        ]
      );
      await appendLog(q, {
        user,
        action: 'benutzer_angelegt',
        detail: `${name}, ${roleLabel}, Förderanträge ${applicationLabel(applicationsAccess)}, Mitglieder ${membersAccess}, ${areaSentence(areas)}.`,
      });
      return inserted.rows[0];
    });
  } catch (error) {
    await reportFailure('benutzer anlegen', error);
    redirect('/?hinweis=benutzer');
  }
  revalidatePath('/');
  return { id: created.id, name, loginUrl: `${await requestOrigin()}/${token}` };
}

function userId(formData) {
  const id = Number(formData.get('userId'));
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

export async function deactivateUserToken(formData) {
  const user = await boardActor();
  if (!canAdministerUsers(user)) redirect('/?hinweis=recht');

  const id = userId(formData);
  if (!id) redirect('/?hinweis=benutzer');
  const target = await query(`SELECT join_link FROM users WHERE id = $1`, [id]);
  if (!target.rows[0]) redirect('/?hinweis=benutzer');
  if (target.rows[0].join_link) redirect('/?hinweis=recht');

  const updated = await withTransaction(async (q) => {
    const result = await q(
      `UPDATE users
       SET login_token = NULL
       WHERE id = $1 AND login_token IS NOT NULL
       RETURNING name`,
      [id]
    );
    if (result.rowCount === 0) return result;
    await q(`DELETE FROM sessions WHERE user_id = $1`, [id]);
    await appendLog(q, {
      user,
      action: 'token_deaktiviert',
      detail: `Anmeldetoken für ${result.rows[0].name} deaktiviert.`,
    });
    return result;
  });
  if (updated.rowCount === 0) {
    const exists = await query(`SELECT id FROM users WHERE id = $1`, [id]);
    redirect(exists.rows[0] ? '/?hinweis=recht' : '/?hinweis=benutzer');
  }
  revalidatePath('/');
}

export async function renewUserToken(formData) {
  const actor = await boardActor();
  if (!actor) redirect('/');
  const id = userId(formData);
  if (!id) redirect('/?hinweis=benutzer');
  if (!canAdministerUsers(actor) && id !== actor.id) redirect('/?hinweis=recht');
  const target = await query(`SELECT join_link FROM users WHERE id = $1`, [id]);
  if (!target.rows[0]) redirect('/?hinweis=benutzer');
  if (target.rows[0].join_link) redirect('/?hinweis=recht');
  const user = actor;

  const token = randomBytes(32).toString('base64url');
  const sessionId = hashSecret((await cookies()).get('sv_session')?.value ?? '');
  const updated = await withTransaction(async (q) => {
    const result = await q(
      `UPDATE users
       SET login_token = $2
       WHERE id = $1
       RETURNING name, join_link`,
      [id, hashSecret(token)]
    );
    if (result.rowCount === 0) return result;
    await q(`DELETE FROM sessions WHERE user_id = $1 AND id IS DISTINCT FROM $2`, [id, sessionId]);
    await appendLog(q, {
      user,
      action: 'token_erneuert',
      detail: `Neues Anmeldetoken für ${result.rows[0].name} erstellt.`,
    });
    return result;
  });
  if (updated.rowCount === 0) {
    const exists = await query(`SELECT id FROM users WHERE id = $1`, [id]);
    redirect(exists.rows[0] ? '/?hinweis=recht' : '/?hinweis=benutzer');
  }
  revalidatePath('/');
  return {
    id,
    name: updated.rows[0].name,
    joinLink: updated.rows[0].join_link === true,
    loginUrl: `${await requestOrigin()}/${token}`,
  };
}

export async function removeUser(formData) {
  const user = await boardActor();
  if (!canAdministerUsers(user)) redirect('/?hinweis=recht');

  const id = Number(formData.get('userId'));
  if (!Number.isInteger(id) || id <= 0) redirect('/?hinweis=benutzer');

  const found = await query(
    `SELECT join_link, (
        EXISTS (SELECT 1 FROM votes WHERE user_id = $1)
        OR EXISTS (SELECT 1 FROM vote_record_ballots WHERE user_id = $1)
      ) AS has_voted
     FROM users
     WHERE id = $1`,
    [id]
  );
  if (!found.rows[0]) redirect('/?hinweis=benutzer');
  if (found.rows[0].join_link) redirect('/?hinweis=recht');
  if (found.rows[0].has_voted) redirect('/?hinweis=stimme');

  try {
    await withTransaction(async (q) => {
      await q(`DELETE FROM sessions WHERE user_id = $1`, [id]);
      const result = await q(
        `DELETE FROM users
         WHERE id = $1
           AND join_link = FALSE
           AND NOT EXISTS (SELECT 1 FROM votes WHERE user_id = $1)
           AND NOT EXISTS (SELECT 1 FROM vote_record_ballots WHERE user_id = $1)
           AND NOT EXISTS (SELECT 1 FROM vote_records WHERE closed_by_user_id = $1)
         RETURNING name`,
        [id]
      );
      if (result.rowCount === 0) throw new Error('KEEP');
      await appendLog(q, {
        user,
        action: 'benutzer_entfernt',
        detail: `${result.rows[0].name} entfernt.`,
      });
      return result;
    });
  } catch (error) {
    if (error?.message === 'KEEP') redirect('/?hinweis=stimme');
    await reportFailure('benutzer entfernen', error);
    redirect('/?hinweis=benutzer');
  }
  revalidatePath('/');
}

export async function updateUserAccess(formData) {
  const user = await boardActor();
  if (!canAdministerUsers(user)) redirect('/?hinweis=recht');
  const id = userId(formData);
  const applicationsAccess = applicationsChoice(formData);
  const applicationsWrite = applicationsAccess === 'write';
  const membersAccess = String(formData.get('membersAccess') ?? 'none');
  const areas = postedAreas(formData);
  if (!id || !['none', 'read', 'write'].includes(membersAccess) || !areas)
    redirect('/?hinweis=benutzer');
  const target = await query(`SELECT join_link FROM users WHERE id = $1`, [id]);
  if (!target.rows[0] || target.rows[0].join_link) redirect('/?hinweis=recht');
  await ensureAccess();
  const updated = await query(
    `UPDATE users
     SET can_write = $2, members_access = $3,
         documents_access = $4, changes_access = $5, mails_access = $6, stats_access = $7,
         emails_access = $8, applications_access = $9, ledger_access = $10
     WHERE id = $1
     RETURNING name`,
    [
      id,
      applicationsWrite,
      membersAccess,
      areas.documentsAccess,
      areas.changesAccess,
      areas.mailsAccess,
      areas.statsAccess,
      areas.emailsAccess,
      applicationsAccess,
      areas.ledgerAccess,
    ]
  );
  if (!updated.rows[0]) redirect('/?hinweis=benutzer');
  await query(
    `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
     VALUES ($1, $2, 'rechte', $3)`,
    [
      user.id,
      user.name,
      `${updated.rows[0].name}: Förderanträge ${applicationLabel(applicationsAccess)}, Mitglieder ${membersAccess}, ${areaSentence(areas)}.`,
    ]
  );
  revalidatePath('/', 'layout');
}

function memberRedirect(letter, notice, editId) {
  const params = new URLSearchParams();
  if (letter) params.set('buchstabe', letter);
  if (notice) params.set('hinweis', notice);
  if (editId) params.set('bearbeiten', String(editId));
  const query = params.toString();
  return query ? `/mitglieder?${query}` : '/mitglieder';
}

function memberFields(formData, minimumCents = 2500) {
  const accountHolder = readAccountHolder(formData.get('accountHolder'));
  if (!accountHolder) return null;
  return memberFromFields({
    memberNumber: formData.get('memberNumber'),
    familyName: '',
    givenName: '',
    email: formData.get('email'),
    contribution: formData.get('contribution'),
    joinedOn: formData.get('joinedOn'),
    bic: formData.get('bic'),
    bankName: formData.get('bankName'),
    iban: formData.get('iban'),
    accountHolder,
    minimumCents,
    ibanRequired: false,
  });
}

export async function saveMember(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  if (!canEditMembers(user)) redirect('/mitglieder');
  const result = await submitBoardMember(user, formData);
  if (!result?.ok) {
    redirect(memberRedirect(letter, result?.error === 'schluessel' ? 'schluessel' : 'mitglied'));
  }
  revalidatePath('/mitglieder');
  revalidatePath('/statistik');
  redirect(memberRedirect(letter, result.notice || ''));
}

export async function resendMandateLink(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  if (!canEditMembers(user)) redirect('/mitglieder');
  const raw = String(formData.get('memberId') ?? '');
  const requestId = raw.startsWith('antrag-') ? Number(raw.slice('antrag-'.length)) : 0;
  if (requestId > 0) {
    const result = await resendJoinConfirmationById(requestId);
    revalidatePath('/mitglieder');
    const notice = result?.ok ? 'link' : result?.error === 'rate' ? 'rate' : 'bestaetigung';
    redirect(memberRedirect(letter, notice));
  }
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) redirect(memberRedirect(letter, 'bestaetigung'));
  const existing = await getMember(id);
  if (!existing?.draft) redirect(memberRedirect(letter, 'bestaetigung'));
  const addresses = splitEmails(existing.email);
  if (addresses.length === 0 || addresses.some((part) => !validEmail(part))) {
    redirect(memberRedirect(letter, 'bestaetigung'));
  }
  const data = { ...existing };
  delete data.id;
  delete data.draft;
  delete data.confirmationNote;
  const token = randomBytes(32).toString('base64url');
  const mailing = await sendConfirmationMail({
    token,
    addresses,
    accountHolder:
      data.accountHolder || [data.givenName, data.familyName].filter(Boolean).join(' '),
  });
  const saved = await replaceDraftConfirmation(id, data, hashSecret(token), mailing.note);
  if (!saved) redirect(memberRedirect(letter, 'bestaetigung'));
  revalidatePath('/mitglieder');
  redirect(memberRedirect(letter, mailing.note ? 'zustellung' : 'link'));
}

export async function resendMemberConfirmation(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  const id = Number(formData.get('memberId'));
  if (!canEditMembers(user) || !Number.isInteger(id) || id <= 0) redirect('/mitglieder');
  const existing = await getMember(id);
  if (!existing?.draft) redirect(memberRedirect(letter, 'mitglied', id));
  const email = String(formData.get('email') ?? '').trim();
  const addresses = splitEmails(email);
  if (
    addresses.length === 0 ||
    addresses.some((part) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part))
  ) {
    redirect(memberRedirect(letter, 'mitglied', id));
  }
  const data = { ...existing, email };
  delete data.id;
  delete data.draft;
  delete data.confirmationNote;
  const lines = memberFieldChanges(existing, data);
  const token = randomBytes(32).toString('base64url');
  const mailing = await sendConfirmationMail({
    token,
    addresses,
    accountHolder:
      data.accountHolder || [data.givenName, data.familyName].filter(Boolean).join(' '),
  });
  const saved = await replaceDraftConfirmation(id, data, hashSecret(token), mailing.note);
  if (!saved) redirect(memberRedirect(letter, 'mitglied'));
  await logMemberFields(user, id, lines);
  revalidatePath('/mitglieder');
  redirect(memberRedirect(letter, mailing.note ? 'zustellung' : '', id));
}

export async function updateMember(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  const id = Number(formData.get('memberId'));
  if (!canEditMembers(user) || !Number.isInteger(id) || id <= 0) redirect('/mitglieder');
  const parsed = memberFields(formData, 1);
  if (!parsed) redirect(memberRedirect(letter, 'mitglied', id));
  const existing = await getMember(id);
  if (!existing) redirect(memberRedirect(letter, 'mitglied'));
  const kept = preserveBankData(parsed, existing);
  kept.familyName = consistentName(existing.familyName);
  kept.givenName = consistentName(existing.givenName);
  kept.accountHolder = parsed.accountHolder;
  if (!memberDuty(kept)) redirect(memberRedirect(letter, 'mitglied', id));
  const data = await ensureMemberNumber(kept, undefined, id);
  try {
    const saved = await replaceMember(id, data);
    if (!saved) redirect(memberRedirect(letter, 'mitglied'));
  } catch (error) {
    await reportFailure('mitglied speichern', error);
    redirect(memberRedirect(letter, 'schluessel'));
  }
  await logMemberFields(user, id, memberFieldChanges(existing, data));
  revalidatePath('/mitglieder');
  revalidatePath('/statistik');
  redirect(memberRedirect(letter));
}

export async function deleteMember(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  const id = Number(formData.get('memberId'));
  if (!canEditMembers(user) || !Number.isInteger(id) || id <= 0) redirect('/mitglieder');
  const member = await getMember(id);
  const removed = await markMemberDeleted(id);
  if (!removed) redirect(memberRedirect(letter));
  await logMemberEvent(query, {
    user,
    id,
    action: 'mitglied_entfernt',
    detail: memberDeletedText(member),
  });
  let notice = '';
  if (formData.get('sendExitMail') === '1') {
    const addresses = splitEmails(member?.email);
    if (addresses.length === 0) {
      notice = 'keine-mail';
    } else {
      let sent = false;
      try {
        sent = await sendTemplateMail({
          templateId: 'austritt',
          addresses,
          values: {
            Kontoinhaber:
              member?.accountHolder ||
              [member?.givenName, member?.familyName].filter(Boolean).join(' '),
          },
        });
      } catch (error) {
        await reportFailure('austritt mail', error);
        sent = false;
      }
      if (sent !== true) notice = 'austritt-mail';
    }
  }
  revalidatePath('/mitglieder');
  revalidatePath('/statistik');
  redirect(memberRedirect(letter, notice));
}

export async function saveMailTemplate(formData) {
  const user = await boardActor();
  const id = String(formData.get('templateId') ?? '');
  if (!user) redirect('/');
  if (!canWriteMails(user)) redirect(`/vorlagen?vorlage=${encodeURIComponent(id)}`);
  const subject = String(formData.get('subject') ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 200);
  const body = String(formData.get('body') ?? '')
    .replace(/\r\n/g, '\n')
    .slice(0, 8000);
  if (!subject || !body.trim() || !(await updateMailTemplate(id, subject, body))) {
    redirect(`/vorlagen?vorlage=${encodeURIComponent(id)}&hinweis=vorlage`);
  }
  revalidatePath('/vorlagen');
  redirect(`/vorlagen?vorlage=${encodeURIComponent(id)}&hinweis=gespeichert`);
}

export async function sendDebitNotice() {
  const user = await boardActor();
  if (!canReadMembers(user)) return { error: 'Dafür fehlt die Berechtigung.' };
  try {
    return await deliverDebitNotice({ user });
  } catch (error) {
    await reportFailure('vorankuendigung', error);
    return { error: 'Die Vorankündigung konnte nicht gesendet werden.' };
  }
}

export async function sendBoardMail(_previous, formData) {
  const user = await boardActor();
  if (!canReadSentMails(user)) return { error: 'recht' };
  const to = parseMailAddresses(formData.get('to'));
  const cc = parseMailAddresses(formData.get('cc'));
  const bcc = parseMailAddresses(formData.get('bcc'));
  const rawSubject = formData.get('subject');
  const rawBody = formData.get('body');
  const subject = String(rawSubject ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 200);
  const body = String(rawBody ?? '').trim();
  if (!to.length) return { error: 'angaben' };
  if (composeTextGap(rawSubject, rawBody)) return { error: 'text' };
  const files = await readComposeAttachments(formData);
  if (files.error) return { error: files.error };
  try {
    const sent = await sendComposedMail({
      to,
      cc,
      bcc,
      subject,
      text: body,
      attachments: files.attachments,
      purpose: 'board',
    });
    if (!sent) return { error: 'versand' };
    revalidatePath('/emails');
    return { ok: true, message: 'Die Mail wurde gesendet.' };
  } catch (error) {
    await reportFailure('boardmail', error);
    return { error: 'versand' };
  }
}

export async function sendAssemblyInvitation(_previous, formData) {
  const user = await boardActor();
  if (!canInviteAssembly(user)) redirect('/mitglieder');
  const mode =
    formData.get('mode') === 'all' ? 'all' : formData.get('mode') === 'test' ? 'test' : '';
  if (!mode) return { error: 'Der Versand konnte nicht gestartet werden.' };
  try {
    return await deliverInvitation({
      user,
      mode,
      subject: formData.get('subject'),
      body: formData.get('body'),
      agenda: readAgenda(formData.get('agenda')),
      testAddress: formData.get('testAddress'),
    });
  } catch (error) {
    await reportFailure('einladung', error);
    return { error: 'Die Einladung konnte nicht gesendet werden.' };
  }
}

export async function restoreMember(formData) {
  const user = await boardActor();
  const letter = String(formData.get('letter') ?? '');
  const id = Number(formData.get('memberId'));
  if (!canEditMembers(user) || !Number.isInteger(id) || id <= 0) redirect('/mitglieder');
  const existing = await query(
    `SELECT payload FROM members WHERE id = $1 AND deleted_at IS NOT NULL`,
    [id]
  );
  let name = '';
  try {
    if (existing.rows[0]) name = memberName(decryptMember(existing.rows[0].payload));
  } catch (error) {
    await reportFailure('mitglied lesen', error);
    name = '';
  }
  const restored = await restoreMemberRecord(id);
  if (restored) {
    await logMemberEvent(query, {
      user,
      id,
      action: 'mitglied_wiederhergestellt',
      detail: name ? `Mitglied ${name} wiederhergestellt.` : 'Mitglied wiederhergestellt.',
    });
  }
  revalidatePath('/mitglieder');
  revalidatePath('/statistik');
  redirect(memberRedirect(letter));
}

export async function logout() {
  const jar = await cookies();
  for (const name of ['sv_session', 'sv_join']) {
    const sessionId = jar.get(name)?.value;
    if (sessionId) await query(`DELETE FROM sessions WHERE id = $1`, [hashSecret(sessionId)]);
    jar.set(name, '', cookieOptions(0));
  }
  redirect('/');
}

export async function setVotingClosed(formData) {
  const user = await boardActor();
  if (!canCloseVoting(user)) redirect('/?hinweis=schatzmeister');

  const id = applicationId(formData);
  if (!id) redirect('/?hinweis=antrag');
  const closed = String(formData.get('closed') ?? '') === 'true';
  if (!closed) redirect('/?hinweis=versiegelt');

  const result = await withTransaction((q) => sealApplication(q, id, user));
  if (result.error) redirect(`/?hinweis=${result.error}`);
  revalidatePath('/');
}

export async function establishSession(token) {
  const opened = await createLoginSession(token);
  if (!opened) return { ok: false };
  const jar = await cookies();
  const maxAge = 60 * 60 * 24 * opened.sessionDays;
  if (opened.join) {
    jar.set('sv_join', opened.sessionId, cookieOptions(maxAge));
    jar.set('sv_session', '', cookieOptions(0));
  } else {
    jar.set('sv_session', opened.sessionId, cookieOptions(maxAge));
    jar.set('sv_join', '', cookieOptions(0));
  }
  if (!opened.join && opened.showTokenHint) {
    jar.set('sv_token_hint', '1', {
      httpOnly: false,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 120,
    });
  }
  return { ok: true };
}

export async function lockJoinSession() {
  const jar = await cookies();
  const current = jar.get('sv_join')?.value;
  if (current && isJoinAccount(await getJoinUser())) return { ok: true };
  const legacy = jar.get('sv_session')?.value;
  if (!legacy) return { ok: false };
  const user = await getJoinUser();
  if (!isJoinAccount(user)) return { ok: false };
  jar.set('sv_join', legacy, cookieOptions(60 * 60 * 24 * sessionDays));
  jar.set('sv_session', '', cookieOptions(0));
  return { ok: true, moved: true };
}

export async function lookupBank(blz) {
  return findBankByBlz(blz);
}

export async function submitJoinFeedback(formData) {
  const user = await joinRecorder();
  if (!user) return { error: 'recht' };
  try {
    return await sendJoinFeedback(user, formData.get('feedback'), formData.get('email'));
  } catch (error) {
    await reportFailure('beitritt feedback', error);
    return { error: 'mail' };
  }
}

function sentReturnPath(formData, notice, email = '') {
  const language = joinLanguage(formData?.get?.('sprache'));
  const languageQuery = language === 'de' ? '' : `&sprache=${language}`;
  const again = notice ? `&erneut=${notice}` : '';
  const address = validEmail(email) ? `&email=${encodeURIComponent(email)}` : '';
  return `/beitritt?hinweis=gesendet${again}${address}${languageQuery}`;
}

export async function reportJoinFailure(formData) {
  const user = await joinRecorder();
  if (!user) return { error: 'angaben' };
  await recordJoinFailure(user, formData, formData.get('failureCode'));
  return { ok: true };
}

export async function submitJoin(formData) {
  const user = await joinRecorder();
  if (!user) {
    await recordJoinFailure(null, formData, 'angaben');
    return { error: 'angaben' };
  }
  const result = await submitJoinRequest(user, formData);
  if (result?.ok) {
    const email = String(formData.get('email') ?? '').trim();
    if (validEmail(email)) {
      const jar = await cookies();
      jar.set('sv_join_mail', email, cookieOptions(60 * 60 * 48));
    }
    return { ok: true };
  }
  return result;
}

export async function resendJoinMail(formData) {
  const jar = await cookies();
  const typed = String(formData?.get?.('email') ?? '').trim();
  const stored = String(jar.get('sv_join_mail')?.value ?? '').trim();
  let email = validEmail(typed) ? typed : stored;
  if (!validEmail(email)) email = await readRecentJoinAddress();
  if (!validEmail(email)) redirect(sentReturnPath(formData, 'nein'));
  jar.set('sv_join_mail', email, cookieOptions(60 * 60 * 48));
  const result = await resendJoinConfirmation(email);
  const notice = result?.ok
    ? 'ja'
    : result?.error === 'keine'
      ? 'keine'
      : result?.error === 'rate'
        ? 'rate'
        : 'nein';
  redirect(sentReturnPath(formData, notice, email));
}

export async function confirmJoin(formData) {
  const token = String(formData.get('token') ?? '');
  const result = await confirmJoinRequest(token, String(formData.get('mandateHash') ?? ''));
  if (result?.ok) {
    const email = splitEmails(result.welcome?.email).find((item) => validEmail(item)) ?? '';
    const sent = email
      ? await sendWelcomeMail({
          addresses: [email],
          accountHolder: result.welcome?.accountHolder,
        })
      : true;
    const jar = await cookies();
    jar.set('sv_join_done', '1', cookieOptions(600));
    if (email) jar.set('sv_welcome_mail', email, cookieOptions(60 * 60));
    const memberId = Number(result.welcome?.memberId);
    if (Number.isInteger(memberId) && memberId > 0) {
      jar.set('sv_welcome_member', String(memberId), cookieOptions(60 * 60));
    }
    revalidatePath('/mitglieder');
    revalidatePath('/statistik');
    if (email && sent !== true && sent !== 'partial') {
      await reportFailure(
        'willkommen mail',
        Object.assign(new Error('nicht zugestellt'), { code: 'mail' })
      );
      redirect('/beitritt/bestaetigt?hinweis=mail');
    }
    redirect('/beitritt/bestaetigt');
  }
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) redirect('/beitritt/bestaetigt');
  const notice =
    result?.error === 'neu' ? 'neu' : result?.error === 'belegt' ? 'belegt' : 'ungueltig';
  redirect(`/beitritt/bestaetigen/${token}?hinweis=${notice}`);
}

export async function resendWelcomeMail(formData) {
  const jar = await cookies();
  const email = String(jar.get('sv_welcome_mail')?.value ?? '').trim();
  const memberId = Number(jar.get('sv_welcome_member')?.value);
  if (!validEmail(email)) redirect('/beitritt/bestaetigt');
  const member = await readWelcomeMember(memberId);
  if (!member) redirect('/beitritt/bestaetigt?hinweis=weg');
  const sent = await sendWelcomeMail({
    addresses: [email],
    accountHolder: member.accountHolder,
    notifyClub: String(formData?.get?.('notify') ?? '') === '1',
  });
  redirect(
    sent === true || sent === 'partial'
      ? '/beitritt/bestaetigt?hinweis=erneut'
      : '/beitritt/bestaetigt?hinweis=mail'
  );
}
