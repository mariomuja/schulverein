import { runMaintenance } from '../../../../lib/maintenance';
import { reportFailure } from '../../../../lib/failure';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function cronAuthorized(request) {
  const secret = String(process.env.CRON_SECRET ?? '').trim();
  if (!secret) return process.env.NODE_ENV !== 'production';
  const auth = String(request.headers.get('authorization') ?? '');
  return auth === `Bearer ${secret}`;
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
