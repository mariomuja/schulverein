import { canReadMembers } from '../../../../lib/access.js';
import {
  apiForbidden,
  apiJson,
  apiUnauthorized,
  canRevealMemberBank,
  publicMember,
  requireBoardApiUser,
} from '../../../../lib/api-v1.mjs';
import { reportFailure } from '../../../../lib/failure.js';
import { listMembers } from '../../../../lib/members.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await requireBoardApiUser(request);
  if (!user) return apiUnauthorized();
  if (!canReadMembers(user)) return apiForbidden();
  try {
    const bank = canRevealMemberBank(user);
    const members = await listMembers();
    return apiJson({
      ok: true,
      members: members.map((member) => publicMember(member, { bank })),
    });
  } catch (error) {
    await reportFailure('api/v1/members', error);
    return apiJson({ ok: false, error: 'members' }, 500);
  }
}
