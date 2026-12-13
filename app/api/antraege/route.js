import { canReadApplications, canReadMembers } from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import { query } from '../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await boardUser();
  if (!user) {
    return Response.json(
      { ids: [], members: [] },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const applications = canReadApplications(user)
    ? await query(`SELECT id FROM applications ORDER BY id`)
    : { rows: [] };
  const members = canReadMembers(user)
    ? await query(
        `/* neu-mitglieder */ SELECT id FROM members WHERE deleted_at IS NULL ORDER BY id`
      )
    : { rows: [] };
  return Response.json(
    {
      ids: applications.rows.map((row) => row.id),
      members: members.rows.map((row) => row.id),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
