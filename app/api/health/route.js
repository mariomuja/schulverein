import { query } from '../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  let dbOk = false;
  let stuckMails = 0;
  try {
    await query(`SELECT 1`);
    dbOk = true;
  } catch {
    // DB unreachable — reported below.
  }

  if (dbOk) {
    try {
      const result = await query(
        `SELECT COUNT(*)::int AS n FROM mail_outbox WHERE sent_at IS NULL AND attempts >= 5`
      );
      stuckMails = Number(result.rows?.[0]?.n ?? 0);
    } catch {
      // Auswertung der Outbox ist optional; DB-Gesundheit bleibt die Hauptaussage.
    }
  }

  return Response.json(
    {
      status: dbOk ? (stuckMails > 0 ? 'degraded' : 'ok') : 'degraded',
      database: dbOk ? 'connected' : 'disconnected',
      mailOutboxStuck: stuckMails,
      timestamp: new Date().toISOString(),
    },
    {
      status: dbOk ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
