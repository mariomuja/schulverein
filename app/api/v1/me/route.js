import {
  apiJson,
  apiUnauthorized,
  publicMe,
  requireBoardApiUser,
} from '../../../../lib/api-v1.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await requireBoardApiUser(request);
  if (!user) return apiUnauthorized();
  return apiJson({ ok: true, me: publicMe(user) });
}
