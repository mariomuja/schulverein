import { canReadApplications } from '../../../../../lib/access.js';
import {
  apiBadRequest,
  apiForbidden,
  apiJson,
  apiNotFound,
  apiUnauthorized,
  canRevealApplicationPayment,
  publicApplication,
  requireBoardApiUser,
} from '../../../../../lib/api-v1.mjs';
import { query } from '../../../../../lib/db.js';
import { reportFailure } from '../../../../../lib/failure.js';

export const dynamic = 'force-dynamic';

function applicationId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : 0;
}

export async function GET(request, context) {
  const user = await requireBoardApiUser(request);
  if (!user) return apiUnauthorized();
  if (!canReadApplications(user)) return apiForbidden();
  const { id: rawId } = await context.params;
  const id = applicationId(rawId);
  if (!id) return apiBadRequest('id');
  try {
    const payment = canRevealApplicationPayment(user);
    const { rows } = await query(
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
       FROM applications
       WHERE id = $1`,
      [id]
    );
    const row = rows[0];
    if (!row) return apiNotFound('application');
    const votes = await query(
      `SELECT user_id, decision FROM votes WHERE application_id = $1 ORDER BY user_id`,
      [id]
    );
    return apiJson({
      ok: true,
      application: publicApplication(row, { payment }),
      votes: votes.rows.map((vote) => ({
        userId: vote.user_id,
        decision: vote.decision,
      })),
    });
  } catch (error) {
    await reportFailure(`api/v1/applications/${id}`, error);
    return apiJson({ ok: false, error: 'application' }, 500);
  }
}
