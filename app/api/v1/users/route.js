import { canAdministerUsers } from '../../../../lib/access.js';
import {
  apiForbidden,
  apiJson,
  apiUnauthorized,
  publicAccount,
  requireBoardApiUser,
} from '../../../../lib/api-v1.mjs';
import { loadAccounts } from '../../../../lib/board.js';
import { reportFailure } from '../../../../lib/failure.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await requireBoardApiUser(request);
  if (!user) return apiUnauthorized();
  if (!canAdministerUsers(user)) return apiForbidden();
  try {
    const accounts = await loadAccounts();
    return apiJson({
      ok: true,
      users: accounts.map((account) => publicAccount(account)),
    });
  } catch (error) {
    await reportFailure('api/v1/users', error);
    return apiJson({ ok: false, error: 'users' }, 500);
  }
}
