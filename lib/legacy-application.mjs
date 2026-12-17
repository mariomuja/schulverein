import { createHash } from 'crypto';

/** Prefix for vote_records.proof of Förderanträge sealed outside the app. */
export const LEGACY_EXTERNAL_PROOF_PREFIX = 'legacy-external-v1:';

export const LEGACY_EXTERNAL_VOTE_NOTE =
  'Dieser Antrag wurde außerhalb dieser App vom damaligen Vorstand genehmigt. Überweisungen wurden entsprechend dem genannten Höchstbetrag ausgeführt. Die Daten stammen aus Auftragsbestätigungen der Volksbank.';

export function isLegacyExternalProof(proof) {
  return String(proof ?? '').startsWith(LEGACY_EXTERNAL_PROOF_PREFIX);
}

/**
 * Strip FA abbreviation, calendar dates, and leftover separators from a
 * Verwendungszweck — the application_date already carries the Antrag date.
 */
export function cleanLegacyPurpose(purpose) {
  let text = String(purpose ?? '');
  text = text.replace(/\bFA[-_\s]?\d{8}\b/gi, ' ');
  text = text.replace(/\bFA\b/gi, ' ');
  text = text.replace(/\b\d{1,2}\.\d{1,2}\.\d{4}\b/g, ' ');
  text = text.replace(/\bvom\b/gi, ' ');
  text = text.replace(/\bv\./gi, ' ');
  text = text.replace(/\bEmail\b/gi, ' ');
  // Only separator dashes left by the removals above — keep hyphens inside tokens (FK-2185, 10-Finger).
  text = text.replace(/\s+[-–—]+\s+/g, ' ');
  text = text.replace(/(^|\s)[-–—]+(?=\S)/g, '$1');
  text = text.replace(/(?<=\S)[-–—]+(\s|$)/g, '$1');
  text = text.replace(/\s{2,}/g, ' ').trim();
  text = text.replace(/^[\s.,;:]+|[\s.,;:]+$/g, '').trim();
  return text;
}

function faYmd(match) {
  if (!match) return null;
  const year = Number(match[1]);
  if (year < 2000 || year > 2100) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** Prefer FAYYYYMMDD in purpose/filename, else DD.MM.YYYY in purpose. */
export function legacyApplicationDate(purpose, filename = '') {
  const faPurpose = faYmd(String(purpose ?? '').match(/\bFA[-_\s]?(\d{4})(\d{2})(\d{2})\b/i));
  if (faPurpose) return faPurpose;
  const faFile = faYmd(String(filename ?? '').match(/FA[-_]?(\d{4})(\d{2})(\d{2})/i));
  if (faFile) return faFile;
  const fromPurpose = String(purpose ?? '').match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/);
  if (fromPurpose) {
    return `${fromPurpose[3]}-${fromPurpose[2].padStart(2, '0')}-${fromPurpose[1].padStart(2, '0')}`;
  }
  return null;
}

export function legacyExternalProof(fields) {
  const text = [
    'legacy-external-v1',
    fields.applicationDate,
    fields.applicant,
    fields.purpose,
    fields.amountCents,
  ].join('\n');
  return `${LEGACY_EXTERNAL_PROOF_PREFIX}${createHash('sha256').update(text).digest('hex')}`;
}

function closedInstant(value) {
  return new Date(value).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Insert a closed, approved Förderantrag without ballots or current-user votes.
 * Caller supplies a transaction query function `q` (same shape as withTransaction).
 * Payment IBAN must already be encrypted when provided.
 */
export async function insertLegacyExternalApplication(q, entry) {
  const closedAt = closedInstant(entry.closedAt ?? new Date());
  const proof = legacyExternalProof({
    applicationDate: entry.applicationDate,
    applicant: entry.applicant,
    purpose: entry.purpose,
    amountCents: entry.amountCents,
  });

  const inserted = await q(
    `INSERT INTO applications (
       application_date, applicant, purpose, amount_cents,
       payment_target, payment_holder, payment_iban, voting_closed
     )
     VALUES ($1, $2, $3, $4, 'account', $5, $6, FALSE)
     RETURNING id`,
    [
      entry.applicationDate,
      entry.applicant,
      entry.purpose,
      entry.amountCents,
      entry.paymentHolder ?? entry.applicant,
      entry.paymentIban ?? '',
    ]
  );
  const applicationId = inserted.rows[0].id;

  for (const file of entry.files ?? []) {
    await q(
      `INSERT INTO application_files (application_id, file_name, content_type, content)
       VALUES ($1, $2, $3, $4)`,
      [applicationId, file.fileName, file.contentType || 'application/pdf', file.content]
    );
  }

  await q(
    `INSERT INTO vote_records (
       application_id, closed_at, closed_by_user_id, closed_by_name, closed_by_role,
       application_date, applicant, purpose, amount_cents,
       eligible_count, yes_count, no_count, approved, proof
     )
     VALUES ($1, $2::timestamptz, NULL, $3, NULL, $4, $5, $6, $7, 0, 0, 0, TRUE, $8)`,
    [
      applicationId,
      closedAt,
      entry.closedByName ?? 'Volksbank-Import',
      entry.applicationDate,
      entry.applicant,
      entry.purpose,
      entry.amountCents,
      proof,
    ]
  );

  await q(`UPDATE applications SET voting_closed = TRUE WHERE id = $1`, [applicationId]);

  await q(
    `INSERT INTO audit_log (actor_user_id, actor_name, action, application_id, detail)
     VALUES (NULL, $1, 'legacy_import', $2, $3)`,
    [
      entry.closedByName ?? 'Volksbank-Import',
      applicationId,
      `Außerhalb der App genehmigt. Prüfcode ${proof.slice(LEGACY_EXTERNAL_PROOF_PREFIX.length, LEGACY_EXTERNAL_PROOF_PREFIX.length + 12)}.`,
    ]
  );

  return { id: applicationId, proof };
}
