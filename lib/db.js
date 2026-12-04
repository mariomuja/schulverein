import pg from "pg"
import { reportFailure, setFailurePersist, sqlScope } from "./failure"

const globalForPg = globalThis

if (!globalForPg.schulvereinPool) {
  globalForPg.schulvereinPool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL ? { rejectUnauthorized: true } : undefined,
    max: 2,
  })
}

setFailurePersist(async (entry) => {
  try {
    await globalForPg.schulvereinPool.query(
      `INSERT INTO error_log (scope, code, message, stack) VALUES ($1, $2, $3, $4)`,
      [entry.scope, entry.code, entry.message, entry.stack],
    )
  } catch {
    // Die Zeile steht bereits im Prozess-Log.
  }
})

async function trackedQuery(client, text, params) {
  try {
    return await client.query(text, params)
  } catch (error) {
    await reportFailure(sqlScope(text), error)
    throw error
  }
}

export async function query(text, params) {
  return trackedQuery(globalForPg.schulvereinPool, text, params)
}

export async function withTransaction(run) {
  const client = await globalForPg.schulvereinPool.connect()
  try {
    await trackedQuery(client, "BEGIN")
    const result = await run((text, params) => trackedQuery(client, text, params))
    await trackedQuery(client, "COMMIT")
    return result
  } catch (error) {
    try {
      await trackedQuery(client, "ROLLBACK")
    } catch {
      // Der ursprüngliche Fehler bleibt maßgeblich.
    }
    throw error
  } finally {
    client.release()
  }
}
