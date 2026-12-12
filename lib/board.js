import { isApproved } from "./decision"
import { ensureAccess } from "./access"
import { getJoinUser } from "./auth"
import { query } from "./db"
import { decryptIban } from "./member-secret"
import { proofMatches } from "./seal"

function openIban(value) {
  try {
    return decryptIban(value)
  } catch {
    return ""
  }
}

async function rejectJoinSession() {
  if (await getJoinUser()) throw new Error("forbidden")
}

export async function loadBoard(sort = "desc") {
  await rejectJoinSession()
  const [writersResult, applicationsResult, votesResult, recordsResult, ballotsResult, filesResult] =
    await Promise.all([
      query(
        `SELECT id, name, role_label
         FROM users
         WHERE can_write
         ORDER BY sort_order, id`,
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
         FROM applications`,
      ),
      query(
        `SELECT application_id, user_id, decision
         FROM votes`,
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
         FROM vote_records`,
      ),
      query(
        `SELECT r.application_id, b.user_id, b.voter_name, b.voter_role, b.decision
         FROM vote_record_ballots b
         JOIN vote_records r ON r.id = b.record_id
         LEFT JOIN users u ON u.id = b.user_id
         ORDER BY u.sort_order NULLS LAST, b.user_id`,
      ),
      query(
        `SELECT id, application_id, file_name
         FROM application_files
         ORDER BY id`,
      ),
    ])

  const writers = writersResult.rows
  const writerIds = new Set(writers.map((writer) => writer.id))
  const votesByApplication = new Map()
  for (const vote of votesResult.rows) {
    if (!writerIds.has(vote.user_id)) continue
    if (!votesByApplication.has(vote.application_id)) {
      votesByApplication.set(vote.application_id, {})
    }
    votesByApplication.get(vote.application_id)[vote.user_id] = vote.decision
  }

  const applicationsWithVotes = new Set(
    votesResult.rows.map((vote) => vote.application_id),
  )
  const records = new Map(
    recordsResult.rows.map((record) => [record.application_id, record]),
  )
  const sealedBallots = new Map()
  for (const ballot of ballotsResult.rows) {
    if (!sealedBallots.has(ballot.application_id)) sealedBallots.set(ballot.application_id, [])
    sealedBallots.get(ballot.application_id).push(ballot)
  }
  const filesByApplication = new Map()
  for (const file of filesResult.rows) {
    if (!filesByApplication.has(file.application_id)) {
      filesByApplication.set(file.application_id, [])
    }
    filesByApplication.get(file.application_id).push({ id: file.id, name: file.file_name })
  }
  const applications = applicationsResult.rows.map((row) => {
    const application = { ...row, payment_iban: openIban(row.payment_iban) }
    const record = records.get(application.id)
    if (record) {
      const ballots = sealedBallots.get(application.id) ?? []
      const proofOk = proofMatches(record, ballots)
      const shown = proofOk ? ballots : []
      const votes = {}
      for (const ballot of shown) {
        if (ballot.decision === "yes" || ballot.decision === "no") {
          votes[ballot.user_id] = ballot.decision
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
      }
    }
    const votes = votesByApplication.get(application.id) ?? {}
    const yesCount = writers.filter((writer) => votes[writer.id] === "yes").length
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
    }
  })

  applications.sort((left, right) => compareApplications(left, right, sort))

  return { writers, applications }
}

export function compareApplications(left, right, sort) {
  const direction = sort === "asc" ? 1 : -1
  if (left.application_date !== right.application_date) {
    return left.application_date < right.application_date ? -direction : direction
  }
  return (left.id - right.id) * direction
}

export async function loadAccounts() {
  await rejectJoinSession()
  await ensureAccess()
  const { rows } = await query(
    `SELECT u.id, u.name, u.role_label, u.can_write, u.members_access,
            u.documents_access, u.changes_access, u.mails_access, u.stats_access, u.emails_access,
            u.applications_access, u.ledger_access,
            (u.login_token IS NOT NULL) AS token_active,
            u.join_link,
            (
              EXISTS (SELECT 1 FROM votes v WHERE v.user_id = u.id)
              OR EXISTS (SELECT 1 FROM vote_record_ballots b WHERE b.user_id = u.id)
            ) AS has_voted
     FROM users u
     ORDER BY u.sort_order, u.id`,
  )
  return rows
}

const hiddenPurpose = /bewirt|pr(?:ä|ae)sent/i

export async function listRecentApprovedApplications(limit = 10) {
  const cap = Math.min(10, Math.max(1, Number(limit) || 10))
  const { rows } = await query(
    `SELECT a.id,
            a.application_date::text AS application_date,
            a.purpose,
            (vr.application_id IS NOT NULL) AS sealed,
            vr.approved AS sealed_approved,
            (SELECT COUNT(*)::int FROM users u WHERE u.can_write) AS writers,
            (SELECT COUNT(*)::int
               FROM votes v
               JOIN users u ON u.id = v.user_id
              WHERE v.application_id = a.id
                AND v.decision = 'yes'
                AND u.can_write) AS yes_count
     FROM applications a
     LEFT JOIN vote_records vr ON vr.application_id = a.id
     ORDER BY a.application_date DESC, a.id DESC`,
  )
  return rows
    .filter((row) => {
      if (hiddenPurpose.test(row.purpose ?? "")) return false
      if (row.sealed) return row.sealed_approved === true
      return isApproved(Number(row.yes_count), Number(row.writers))
    })
    .slice(0, cap)
    .map((row) => ({
      id: row.id,
      application_date: row.application_date,
      purpose: row.purpose,
    }))
}
