import { query } from './db';

const DEFAULT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const DEFAULT_MAX = 15;

function windowSql(windowMs) {
  const minutes = Math.round(windowMs / 60000);
  return `NOW() - INTERVAL '${minutes} minutes'`;
}

export async function checkRateLimit(
  identifier,
  { max = DEFAULT_MAX, windowMs = DEFAULT_WINDOW_MS } = {}
) {
  try {
    const cleanup = await query(
      `/* rate-limit */ DELETE FROM rate_limits WHERE created_at < ${windowSql(windowMs)}`
    );
    void cleanup;

    const { rows } = await query(
      `/* rate-limit */ SELECT COUNT(*)::int AS cnt FROM rate_limits
       WHERE identifier = $1 AND created_at > ${windowSql(windowMs)}`,
      [identifier]
    );
    const count = Number(rows[0]?.cnt ?? 0);

    if (count >= max) {
      return { allowed: false, remaining: 0, reset: count };
    }

    await query(
      `/* rate-limit */ INSERT INTO rate_limits (identifier, created_at) VALUES ($1, NOW())`,
      [identifier]
    );

    return { allowed: true, remaining: max - count - 1, reset: count + 1 };
  } catch {
    // Ausfallsicherheit ist absichtlich konfigurierbar: Missbrauchs-sensitive
    // Endpunkte können bei DB-Problemen mit RATE_LIMIT_FAIL_CLOSED=1 sperren.
    const failClosed = /^(1|true|yes)$/i.test(
      String(process.env.RATE_LIMIT_FAIL_CLOSED ?? '').trim()
    );
    if (failClosed) return { allowed: false, remaining: 0, reset: 0 };
    return { allowed: true, remaining: max, reset: 0 };
  }
}
