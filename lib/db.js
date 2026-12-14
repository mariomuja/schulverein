import pg from 'pg';
import { reportFailure, setFailurePersist, sqlScope } from './failure';
import { hideIbans } from './iban.mjs';

const globalForPg = globalThis;

function sslOption() {
  if (process.env.DATABASE_SSL === 'disable') return false;
  if (!process.env.DATABASE_URL) return undefined;
  return { rejectUnauthorized: true };
}

function poolConfig(max) {
  return {
    connectionString: process.env.DATABASE_URL,
    ssl: sslOption(),
    max,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    statement_timeout: 15000,
    idle_in_transaction_session_timeout: 20000,
  };
}

if (!globalForPg.schulvereinPool) {
  globalForPg.schulvereinPool = new pg.Pool(poolConfig(Number(process.env.PG_POOL_MAX) || 5));
}

if (!globalForPg.schulvereinLogPool) {
  globalForPg.schulvereinLogPool = new pg.Pool(poolConfig(1));
}

setFailurePersist(async (entry) => {
  try {
    await globalForPg.schulvereinLogPool.query(
      `INSERT INTO error_log (scope, code, message, stack) VALUES ($1, $2, $3, $4)`,
      [entry.scope, entry.code, entry.message, entry.stack]
    );
  } catch (error) {
    console.error(`fehler persistenz scope=error_log msg=${hideIbans(error?.message ?? '')}`);
  }
});

export async function logMail(entry) {
  const purpose =
    String(entry?.purpose ?? 'mail')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 40) || 'mail';
  const outcome =
    String(entry?.outcome ?? 'unbekannt')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 40) || 'unbekannt';
  const stage =
    String(entry?.stage ?? '-')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 40) || '-';
  const smtpCode =
    String(entry?.smtpCode ?? '-')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 15) || '-';
  const detail = hideIbans(
    String(entry?.detail ?? '')
      .replace(/[\r\n]/g, ' ')
      .trim()
  ).slice(0, 180);
  const recipientMask =
    String(entry?.recipientMask ?? '-')
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 80) || '-';
  try {
    await globalForPg.schulvereinPool.query(
      `INSERT INTO mail_log (purpose, outcome, stage, smtp_code, detail, recipient_mask)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [purpose, outcome, stage, smtpCode, detail, recipientMask]
    );
  } catch (error) {
    await reportFailure('mail protokoll', error);
  }
}

async function trackedQuery(client, text, params) {
  try {
    return await client.query(text, params);
  } catch (error) {
    void reportFailure(sqlScope(text), error);
    throw error;
  }
}

export async function query(text, params) {
  return trackedQuery(globalForPg.schulvereinPool, text, params);
}

export async function withConnection(run) {
  const client = await globalForPg.schulvereinPool.connect();
  try {
    return await run((text, params) => trackedQuery(client, text, params));
  } finally {
    client.release();
  }
}

export async function withTransaction(run) {
  const client = await globalForPg.schulvereinPool.connect();
  try {
    await trackedQuery(client, 'BEGIN');
    const result = await run((text, params) => trackedQuery(client, text, params));
    await trackedQuery(client, 'COMMIT');
    return result;
  } catch (error) {
    try {
      await trackedQuery(client, 'ROLLBACK');
    } catch {
      // Der ursprüngliche Fehler bleibt maßgeblich.
    }
    throw error;
  } finally {
    client.release();
  }
}
