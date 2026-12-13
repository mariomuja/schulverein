import { boardUser } from '../../../lib/auth';
import { reportFailure } from '../../../lib/failure';
import { checkRateLimit } from '../../../lib/rate-limit.mjs';
import { isSameOrigin } from '../../../lib/same-origin';

export const dynamic = 'force-dynamic';

const scopes = new Set(['datei auswahl']);

export async function POST(request) {
  const user = await boardUser();
  if (!user) return new Response(null, { status: 401 });
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  const limited = await checkRateLimit(`fehler:${user.id}`, { max: 30, windowMs: 60 * 60 * 1000 });
  if (!limited.allowed) return new Response(null, { status: 429 });

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }

  const scope = typeof body?.scope === 'string' ? body.scope : '';
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!scopes.has(scope) || message === '') return new Response(null, { status: 400 });

  const error = new Error(message.slice(0, 180));
  if (typeof body.stack === 'string') error.stack = body.stack.slice(0, 1200);
  await reportFailure(scope, error);
  return new Response(null, { status: 204 });
}
