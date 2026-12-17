import { apiCatalog, apiJson, apiUnauthorized, requireBoardApiUser } from '../../../lib/api-v1.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = await requireBoardApiUser(request);
  if (!user) return apiUnauthorized();
  return apiJson({ ok: true, ...apiCatalog(user) });
}

export function HEAD() {
  return apiUnauthorized();
}

export function OPTIONS() {
  return apiUnauthorized();
}
