import { isApproved } from './decision';
import { getJoinUser } from './auth';
import { query } from './db';
import { closedLimit } from './list-query';
import { maskIban } from './iban.mjs';
import { decryptIban } from './member-secret';
import { isLegacyExternalProof } from './legacy-application.mjs';
import { proofMatches } from './seal';
import { usersHaveBackupAccessColumn, usersHaveEmailColumn } from './user-columns.mjs';

function openIban(value) {
  try {
    return decryptIban(value);
  } catch {
    return '';
  }
}

async function rejectJoinSession() {
  if (await getJoinUser()) throw new Error('forbidden');
}

const applicationColumns = `id,
                application_date::text AS application_date,
                applicant,
                purpose,
                amount_cents,
                voting_closed,
                payment_target,
                payment_holder,
                payment_iban,
                (payment_snippet IS NOT NULL) AS has_payment_snippet`;

async function relatedRows(ids) {
  if (ids.length === 0) {
    return [{ rows: [] }, { rows: [] }, { rows: [] }, { rows: [] }];
  }
  return Promise.all([
    query(
      `SELECT application_id, user_id, decision
         FROM votes
         WHERE application_id = ANY($1::int[])`,
      [ids]
    ),
    query(
      `SELECT application_id,
                closed_at,
                closed_by_name,
                closed_by_role,
                application_date::text AS application_date,
                applicant,
                purpose,
                amount_cents,
                eligible_count,
                yes_count,
                no_count,
                approved,
                proof,
                adopted
         FROM vote_records
         WHERE application_id = ANY($1::int[])`,
      [ids]
    ),
    query(
      `SELECT r.application_id, b.user_id, b.voter_name, b.voter_role, b.decision
         FROM vote_record_ballots b
         JOIN vote_records r ON r.id = b.record_id
         LEFT JOIN users u ON u.id = b.user_id
         WHERE r.application_id = ANY($1::int[])
         ORDER BY u.sort_order NULLS LAST, b.user_id`,
      [ids]
    ),
    query(
      `SELECT id, application_id, file_name
         FROM application_files
         WHERE application_id = ANY($1::int[])
         ORDER BY id`,
      [ids]
    ),
  ]);
}

export async function loadBoard(sort = 'desc', options = {}) {
  const revealPayment = options.revealPayment === true;
  await rejectJoinSession();
  const cap = options.closedCount == null ? null : closedLimit(options.closedCount);
  let writersResult;
  let applicationsResult;
  let votesResult;
  let recordsResult;
  let ballotsResult;
  let filesResult;
  let closedTotal;
  if (cap == null) {
    [writersResult, applicationsResult, votesResult, recordsResult, ballotsResult, filesResult] =
      await Promise.all([
        query(
          `SELECT id, name, role_label
         FROM users
         WHERE can_write
         ORDER BY sort_order, id`
        ),
        query(
          `SELECT id,
                application_date::text AS application_date,
                applicant,
                purpose,
                amount_cents,
                voting_closed,
                payment_target,
                payment_holder,
                payment_iban,
                (payment_snippet IS NOT NULL) AS has_payment_snippet
         FROM applications`
        ),
        query(
          `SELECT application_id, user_id, decision
         FROM votes`
        ),
        query(
          `SELECT application_id,
                closed_at,
                closed_by_name,
                closed_by_role,
                application_date::text AS application_date,
                applicant,
                purpose,
                amount_cents,
                eligible_count,
                yes_count,
                no_count,
                approved,
                proof,
                adopted
         FROM vote_records`
        ),
        query(
          `SELECT r.application_id, b.user_id, b.voter_name, b.voter_role, b.decision
         FROM vote_record_ballots b
         JOIN vote_records r ON r.id = b.record_id
         LEFT JOIN users u ON u.id = b.user_id
         ORDER BY u.sort_order NULLS LAST, b.user_id`
        ),
        query(
          `SELECT id, application_id, file_name
         FROM application_files
         ORDER BY id`
        ),
      ]);
  } else {
    writersResult = await query(
      `SELECT id, name, role_label
         FROM users
         WHERE can_write
         ORDER BY sort_order, id`
    );
    const openResult = await query(
      `SELECT ${applicationColumns}
         FROM applications
         WHERE voting_closed = FALSE
           AND NOT EXISTS (
             SELECT 1 FROM vote_records r WHERE r.application_id = applications.id
           )`
    );
    const closedResult = await query(
      `SELECT ${applicationColumns}
         FROM applications
         WHERE voting_closed = TRUE
            OR EXISTS (
              SELECT 1 FROM vote_records r WHERE r.application_id = applications.id
            )
         ORDER BY application_date DESC, id DESC
         LIMIT $1`,
      [cap]
    );
    const countResult = await query(
      `SELECT COUNT(*)::int AS closed_count
         FROM applications a
         WHERE a.voting_closed
            OR EXISTS (SELECT 1 FROM vote_records r WHERE r.application_id = a.id)`
    );
    closedTotal = Number(countResult.rows[0]?.closed_count ?? 0);
    const ids = [...openResult.rows, ...closedResult.rows].map((row) => row.id);
    applicationsResult = { rows: [...openResult.rows, ...closedResult.rows] };
    [votesResult, recordsResult, ballotsResult, filesResult] = await relatedRows(ids);
  }

  const writers = writersResult.rows;
  const writerIds = new Set(writers.map((writer) => writer.id));
  const votesByApplication = new Map();
  for (const vote of votesResult.rows) {
    if (!writerIds.has(vote.user_id)) continue;
    if (!votesByApplication.has(vote.application_id)) {
      votesByApplication.set(vote.application_id, {});
    }
    votesByApplication.get(vote.application_id)[vote.user_id] = vote.decision;
  }

  const applicationsWithVotes = new Set(votesResult.rows.map((vote) => vote.application_id));
  const records = new Map(recordsResult.rows.map((record) => [record.application_id, record]));
  const sealedBallots = new Map();
  for (const ballot of ballotsResult.rows) {
    if (!sealedBallots.has(ballot.application_id)) sealedBallots.set(ballot.application_id, []);
    sealedBallots.get(ballot.application_id).push(ballot);
  }
  const filesByApplication = new Map();
  for (const file of filesResult.rows) {
    if (!filesByApplication.has(file.application_id)) {
      filesByApplication.set(file.application_id, []);
    }
    filesByApplication.get(file.application_id).push({ id: file.id, name: file.file_name });
  }
  const applications = applicationsResult.rows.map((row) => {
    const opened = openIban(row.payment_iban);
    const application = {
      ...row,
      payment_iban: revealPayment ? opened : maskIban(opened),
    };
    const record = records.get(application.id);
    if (record) {
      const ballots = sealedBallots.get(application.id) ?? [];
      const proofOk = proofMatches(record, ballots);
      const shown = proofOk ? ballots : [];
      const votes = {};
      for (const ballot of shown) {
        if (ballot.decision === 'yes' || ballot.decision === 'no') {
          votes[ballot.user_id] = ballot.decision;
        }
      }
      return {
        ...application,
        application_date: record.application_date,
        applicant: record.applicant,
        purpose: record.purpose,
        amount_cents: record.amount_cents,
        voting_closed: true,
        files: filesByApplication.get(application.id) ?? [],
        voters: shown.map((ballot) => ({
          id: ballot.user_id,
          name: ballot.voter_name,
          role_label: ballot.voter_role,
        })),
        votes,
        proofOk,
        hasVotes: true,
        approved: record.approved,
        sealed: true,
        sealedAt: record.adopted ? null : record.closed_at,
        sealedByName: record.closed_by_name,
        proof: record.proof,
        adopted: record.adopted,
        legacyExternal: isLegacyExternalProof(record.proof),
      };
    }
    const votes = votesByApplication.get(application.id) ?? {};
    const yesCount = writers.filter((writer) => votes[writer.id] === 'yes').length;
    return {
      ...application,
      voters: writers,
      files: filesByApplication.get(application.id) ?? [],
      votes,
      hasVotes: applicationsWithVotes.has(application.id),
      approved: isApproved(yesCount, writers.length),
      proofOk: true,
      sealed: false,
      sealedAt: null,
      sealedByName: null,
      proof: null,
      adopted: false,
      legacyExternal: false,
    };
  });

  applications.sort((left, right) => compareApplications(left, right, sort));

  return { writers, applications, closedTotal };
}

export function compareApplications(left, right, sort) {
  const direction = sort === 'asc' ? 1 : -1;
  if (left.application_date !== right.application_date) {
    return left.application_date < right.application_date ? -direction : direction;
  }
  return (left.id - right.id) * direction;
}

export async function loadAccounts() {
  await rejectJoinSession();
  const withBackup = await usersHaveBackupAccessColumn();
  const withEmail = await usersHaveEmailColumn();
  const backupColumn = withBackup ? ', u.backup_access' : '';
  const emailColumn = withEmail ? ', u.email' : '';
  const { rows } = await query(
    `SELECT u.id, u.name${emailColumn}, u.role_label, u.can_write, u.members_access,
            u.documents_access, u.changes_access, u.mails_access, u.stats_access, u.emails_access,
            u.applications_access, u.ledger_access${backupColumn},
            (u.login_token IS NOT NULL) AS token_active,
            u.join_link,
            (
              EXISTS (SELECT 1 FROM votes v WHERE v.user_id = u.id)
              OR EXISTS (SELECT 1 FROM vote_record_ballots b WHERE b.user_id = u.id)
            ) AS has_voted
     FROM users u
     ORDER BY u.sort_order, u.id`
  );
  return rows;
}

const hiddenPurpose = /bewirt|pr(?:ä|ae)sent/i;

export async function listRecentApprovedApplications(limit = 10) {
  const cap = Math.min(10, Math.max(1, Number(limit) || 10));
  const { rows } = await query(
    `SELECT a.id,
            a.application_date::text AS application_date,
            a.purpose,
            (vr.application_id IS NOT NULL) AS sealed,
            vr.approved AS sealed_approved,
            w.writers,
            (SELECT COUNT(*)::int
               FROM votes v
               JOIN users u ON u.id = v.user_id
              WHERE v.application_id = a.id
                AND v.decision = 'yes'
                AND u.can_write) AS yes_count
     FROM applications a
     CROSS JOIN (SELECT COUNT(*)::int AS writers FROM users WHERE can_write) w
     LEFT JOIN vote_records vr ON vr.application_id = a.id
     WHERE COALESCE(a.purpose, '') !~* 'bewirt|pr(ä|ae)sent'
       AND (
         (vr.application_id IS NOT NULL AND vr.approved IS TRUE)
         OR (
           vr.application_id IS NULL
           AND w.writers > 0
           AND (
             SELECT COUNT(*)::int
               FROM votes v
               JOIN users u ON u.id = v.user_id
              WHERE v.application_id = a.id
                AND v.decision = 'yes'
                AND u.can_write
           ) * 2 > w.writers
         )
       )
     ORDER BY a.application_date DESC, a.id DESC
     LIMIT $1`,
    [cap]
  );
  return rows
    .filter((row) => {
      if (hiddenPurpose.test(row.purpose ?? '')) return false;
      if (row.sealed) return row.sealed_approved === true;
      return isApproved(Number(row.yes_count), Number(row.writers));
    })
    .slice(0, cap)
    .map((row) => ({
      id: row.id,
      application_date: row.application_date,
      purpose: row.purpose,
    }));
}
