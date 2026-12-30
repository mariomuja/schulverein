'use server';

import { revalidatePath } from 'next/cache';
import { isApproved } from '../../lib/decision';
import { query, withTransaction } from '../../lib/db';
import { reportFailure } from '../../lib/failure';
import { formatEuro, formatGermanDate, parseEuroToCents } from '../../lib/money';
import { boardHref } from '../../lib/list-query';
import {
  applicationCreatedText,
  applicationFieldChanges,
  applicationRemovedText,
} from '../../lib/changes';
import { appendLog, sealApplication } from '../../lib/seal';
import { maxReceipts } from '../../lib/receipts';
import { canCloseVoting, canManageApplications } from '../../lib/access';
import { validEmail } from '../../lib/patterns.mjs';
import { encryptIban } from '../../lib/member-secret';
import { clipInvoiceFiles } from '../../lib/payment-snippet';
import { cleanIban, ibanEntryState } from '../../lib/iban.mjs';
import { applicationVoterEmails, sendComposedTemplateMail } from '../../lib/outgoing-mail';
import { redirectWithFlash } from '../../lib/board-flash';
import { boardActor, applicationId, acceptedUploads, cleanName } from './_shared';

async function storeClippedPayment(id, user, files, options = {}) {
  const found = await clipInvoiceFiles(files, undefined, options);
  if (!found?.iban) return null;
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
      detail: 'Bankverbindung aus dem Beleg gelesen.',
    });
    return found;
  });
  return stored;
}

export async function addApplication(formData) {
  const user = await boardActor();
  if (!canManageApplications(user)) await redirectWithFlash('/', 'recht');

  const applicationDate = String(formData.get('applicationDate') ?? '').trim();
  const applicant = cleanName(formData.get('applicant'));
  const purpose = String(formData.get('purpose') ?? '').trim();
  const amountCents = parseEuroToCents(formData.get('amount'));

  if (applicant.length > 0 && applicant.length <= 120 && !validEmail(applicant)) {
    await redirectWithFlash(
      boardHref({
        sort: String(formData.get('sort') ?? ''),
        filter: String(formData.get('filter') ?? ''),
      }),
      'adresse'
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
    await redirectWithFlash(
      boardHref({
        sort: String(formData.get('sort') ?? ''),
        filter: String(formData.get('filter') ?? ''),
      }),
      'antrag'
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

  if (process.env.SKIP_APPLICATION_MAIL !== '1') {
    try {
      const voters = await applicationVoterEmails();
      if (voters.length > 0) {
        await sendComposedTemplateMail({
          templateId: 'neuer-antrag',
          to: [voters[0]],
          cc: voters.slice(1),
          values: {
            Datum: formatGermanDate(applicationDate),
            Antragsteller: applicant,
            Zweck: purpose,
            Betrag: `${formatEuro(amountCents)} €`,
          },
        });
      }
    } catch (error) {
      await reportFailure('antrag mail', error);
    }
  }

  revalidatePath('/');
}

export async function removeApplication(formData) {
  const user = await boardActor();
  if (!canManageApplications(user)) await redirectWithFlash('/', 'recht');

  const id = applicationId(formData);
  if (!id) await redirectWithFlash('/', 'antrag');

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
  if (removed.rowCount === 0) await redirectWithFlash('/', 'stimmen');
  revalidatePath('/');
}

export async function updateApplication(formData) {
  const user = await boardActor();
  if (!canManageApplications(user)) await redirectWithFlash(boardHref({}), 'recht');

  const id = applicationId(formData);
  const applicationDate = String(formData.get('applicationDate') ?? '').trim();
  const applicant = cleanName(formData.get('applicant'));
  const purpose = String(formData.get('purpose') ?? '').trim();
  const amountCents = parseEuroToCents(formData.get('amount'));
  const pathBase = boardHref({
    sort: String(formData.get('sort') ?? ''),
    filter: String(formData.get('filter') ?? ''),
    edit: id || '',
  });
  const path = async (hinweis) => {
    await redirectWithFlash(pathBase, hinweis);
  };

  if (applicant.length > 0 && applicant.length <= 120 && !validEmail(applicant)) {
    await path('adresse');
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
    await path('antrag');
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
  if (updated?.error) await path(updated.error);
  if (updated.rowCount === 0) await path('geaendert');
  revalidatePath('/');
}

export async function addReceipts(formData) {
  const user = await boardActor();
  if (!canManageApplications(user)) await redirectWithFlash('/', 'recht');

  const id = applicationId(formData);
  const prepared = await acceptedUploads(formData);
  if (!id || !prepared) await redirectWithFlash('/', 'beleg');

  const saved = await withTransaction(async (q) => {
    const open = await q(
      `SELECT voting_closed AS closed FROM applications WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (open.rowCount === 0) await redirectWithFlash('/', 'geaendert');
    const count = await q(
      `SELECT count(*)::int AS n FROM application_files WHERE application_id = $1`,
      [id]
    );
    if (count.rows[0].n + prepared.length > maxReceipts) await redirectWithFlash('/', 'beleg');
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
    return { closed: Boolean(open.rows[0].closed) };
  });
  let paymentUnread = false;
  if (!saved.closed) {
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
  }
  revalidatePath('/');
  if (paymentUnread) await redirectWithFlash('/', 'ocr');
}

export async function removeReceipt(formData) {
  const user = await boardActor();
  if (!canManageApplications(user)) await redirectWithFlash('/', 'recht');

  const id = Number(formData.get('fileId'));
  if (!Number.isInteger(id) || id <= 0) await redirectWithFlash('/', 'beleg');

  const removed = await withTransaction(async (q) => {
    const result = await q(
      `DELETE FROM application_files f
       USING applications a
       WHERE f.id = $1
         AND f.application_id = a.id
         AND (
           a.voting_closed = TRUE
           OR NOT EXISTS (SELECT 1 FROM vote_records r WHERE r.application_id = a.id)
         )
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
  if (removed.rowCount === 0) await redirectWithFlash('/', 'geaendert');
  revalidatePath('/');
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
        detail: 'Zahlung auf angegebenes Konto.',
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
  if (!user?.can_write) await redirectWithFlash('/', 'recht');

  const id = applicationId(formData);
  const decision = String(formData.get('decision') ?? '');
  if (!id || (decision !== 'yes' && decision !== 'no')) await redirectWithFlash('/', 'antrag');

  const approvalMail = await withTransaction(async (q) => {
    const existing = await q(`SELECT voting_closed FROM applications WHERE id = $1 FOR UPDATE`, [
      id,
    ]);
    if (!existing.rows[0]) await redirectWithFlash('/', 'antrag');
    const sealed = await q(`SELECT 1 FROM vote_records WHERE application_id = $1`, [id]);
    if (existing.rows[0].voting_closed || sealed.rowCount > 0) {
      await redirectWithFlash('/', 'geschlossen');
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
    if (isApproved(yesCount, eligibleCount)) await redirectWithFlash('/', 'beschlossen');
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
    const voters = await applicationVoterEmails();
    const applicantKey = approvalMail.applicant.toLocaleLowerCase('de');
    const cc = voters.filter((address) => address.toLocaleLowerCase('de') !== applicantKey);
    try {
      await sendComposedTemplateMail({
        templateId: 'antrag-genehmigt',
        to: [approvalMail.applicant],
        cc,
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

export async function setVotingClosed(formData) {
  const user = await boardActor();
  if (!canCloseVoting(user)) await redirectWithFlash('/', 'schatzmeister');

  const id = applicationId(formData);
  if (!id) await redirectWithFlash('/', 'antrag');
  const closed = String(formData.get('closed') ?? '') === 'true';
  if (!closed) await redirectWithFlash('/', 'versiegelt');

  const result = await withTransaction((q) => sealApplication(q, id, user));
  if (result.error) await redirectWithFlash('/', result.error);
  revalidatePath('/');
}
