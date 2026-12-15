import { createHash, timingSafeEqual } from 'node:crypto';
import { runMaintenance } from '../../../../lib/maintenance';
import { reportFailure } from '../../../../lib/failure';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function secretMatches(presented, secret) {
  const left = createHash('sha256').update(presented).digest();
  const right = createHash('sha256').update(secret).digest();
  return left.length === right.length && timingSafeEqual(left, right);
}

function cronAuthorized(request) {
  const secret = String(process.env.CRON_SECRET ?? '').trim();
  if (!secret) return process.env.NODE_ENV !== 'production';
  const presented = String(request.headers.get('authorization') ?? '')
    .replace(/^Bearer\s+/i, '')
    .trim();
  return secretMatches(presented, secret);
}

async function handle(request) {
  if (!cronAuthorized(request)) {
    return Response.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }
  try {
    const summary = await runMaintenance();
    return Response.json({ ok: true, ...summary }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    await reportFailure('wartung', error);
    return Response.json({ ok: false }, { status: 500 });
  }
}

export async function GET(request) {
  return handle(request);
}

export async function POST(request) {
  return handle(request);
}
