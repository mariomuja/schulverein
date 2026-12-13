#!/usr/bin/env node
/**
 * Numbered SQL migration runner.
 * Applies scripts/migrations/NNN_*.sql in order and records them in schema_migrations.
 * setup-db remains the primary full-schema apply path; this runner is for incremental changes.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, 'migrations');

function connectionString() {
  return process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL || process.env.DATABASE_URL || '';
}

function sslOption() {
  if (process.env.DATABASE_SSL === 'disable') return false;
  return { rejectUnauthorized: false };
}

function listMigrationFiles() {
  if (!fs.existsSync(migrationsDir)) return [];
  return fs
    .readdirSync(migrationsDir)
    .filter((name) => /^\d{3,}_.+\.sql$/i.test(name))
    .sort((a, b) => a.localeCompare(b, 'en'));
}

async function main() {
  const url = connectionString();
  if (!url) {
    console.error('migrate: set DATABASE_URL_OWNER, DIRECT_URL, or DATABASE_URL');
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: url, ssl: sslOption() });
  await client.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const applied = new Set(
      (await client.query(`SELECT id FROM schema_migrations`)).rows.map((row) => row.id)
    );

    const files = listMigrationFiles();
    let ran = 0;
    for (const file of files) {
      const id = file.replace(/\.sql$/i, '');
      if (applied.has(id)) {
        console.log(`migrate: skip ${id}`);
        continue;
      }
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      console.log(`migrate: apply ${id}`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(`INSERT INTO schema_migrations (id) VALUES ($1)`, [id]);
        await client.query('COMMIT');
        ran += 1;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }

    console.log(`migrate: done (${ran} applied, ${files.length} total)`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('migrate failed:', error.message || error);
  process.exit(1);
});
