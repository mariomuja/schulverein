import { canReadApplications } from '../../../../lib/access.js';
import {
  apiForbidden,
  apiJson,
  apiUnauthorized,
  canRevealApplicationPayment,
  publicApplication,
  requireBoardApiUser,
} from '../../../../lib/api-v1.mjs';
import { query } from '../../../../lib/db.js';
import { reportFailure } from '../../../../lib/failure.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await requireBoardApiUser(request);
  if (!user) return apiUnauthorized();
  if (!canReadApplications(user)) return apiForbidden();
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
       ORDER BY application_date DESC, id DESC`
    );
    return apiJson({
      ok: true,
      applications: rows.map((row) => publicApplication(row, { payment })),
    });
  } catch (error) {
    await reportFailure('api/v1/applications', error);
    return apiJson({ ok: false, error: 'applications' }, 500);
  }
}
