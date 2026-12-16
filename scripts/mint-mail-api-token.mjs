import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import pg from 'pg';
import { hashSecret } from '../lib/secret.js';
import { roleFromDatabaseUrl } from './db-role.mjs';

for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (match && process.env[match[1]] == null) {
    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] = value;
  }
}

const url = process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL fehlt');
  process.exit(1);
}

const token = randomBytes(32).toString('base64url');
const hash = hashSecret(token);
const db = new pg.Client({
  connectionString: url,
  ssl: process.env.DATABASE_SSL === 'disable' ? false : { rejectUnauthorized: true },
});
await db.connect();
await db.query(`ALTER TABLE settings ADD COLUMN IF NOT EXISTS mail_api_token_hash TEXT`);
await db.query(`UPDATE settings SET mail_api_token_hash = $1 WHERE id = 1`, [hash]);
const role = roleFromDatabaseUrl(process.env.DATABASE_URL);
if (role) {
  try {
    await db.query(`GRANT SELECT, UPDATE ON settings TO ${role}`);
  } catch {
    // Rolle kennt die Spalte bereits oder braucht kein Extra-Grant.
  }
}
await db.end();

console.log(JSON.stringify({ ok: true, token, hint: 'Authorization: Bearer <token>' }));
