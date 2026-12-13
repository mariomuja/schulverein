import { query } from '../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  let dbOk = false;
  try {
    await query(`SELECT 1`);
    dbOk = true;
  } catch {
    // DB unreachable — reported below.
  }

  return Response.json(
    {
      status: dbOk ? 'ok' : 'degraded',
      database: dbOk ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    },
    {
      status: dbOk ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
