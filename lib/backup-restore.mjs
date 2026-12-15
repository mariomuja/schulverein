import pg from 'pg';
import JSZip from 'jszip';
import { reportFailure } from './failure.js';
import { quoteIdent, sortTablesForRestore } from './backup-order.mjs';
import {
  BACKUP_BLOB_PREFIX,
  BACKUP_RETENTION,
  defaultBlobStore,
  pruneSnapshots,
  streamToBuffer,
} from './backup-blob.mjs';
import {
  BACKUP_EXCLUDED_TABLES,
  BACKUP_FORMAT,
  BACKUP_RESTORE_BATCH,
} from './backup-constants.mjs';
import {
  backupZipPasswordConfigured,
  decryptBackupZip,
  encryptBackupZip,
} from './backup-zip-crypto.mjs';
import { deserializeRow, serializeRow } from './backup-serialize.mjs';

export { BACKUP_EXCLUDED_TABLES, BACKUP_FORMAT, BACKUP_RESTORE_BATCH };
export { backupZipPasswordConfigured };

function ownerConnectionString() {
  return process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL || process.env.DATABASE_URL || '';
}

function sslOption() {
  if (process.env.DATABASE_SSL === 'disable') return false;
  return { rejectUnauthorized: true };
}

export async function withBackupConnection(run) {
  const connectionString = ownerConnectionString();
  if (!connectionString) throw new Error('Datenbank-URL fehlt');
  const pool = new pg.Pool({
    connectionString,
    ssl: sslOption(),
    max: 1,
    statement_timeout: 120000,
  });
  const client = await pool.connect();
  try {
    return await run(client);
  } finally {
    client.release();
    await pool.end().catch(() => {});
  }
}

export async function listPublicTables(client) {
  const result = await client.query(
    `SELECT c.relname AS name
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relkind = 'r'
       AND has_table_privilege(c.oid, 'SELECT')
       AND NOT (c.relname = ANY($1::text[]))
     ORDER BY c.relname`,
    [BACKUP_EXCLUDED_TABLES]
  );
  return result.rows.map((row) => row.name);
}

export async function listForeignKeys(client) {
  const result = await client.query(
    `SELECT
       child.relname AS child,
       parent.relname AS parent
     FROM pg_constraint con
     JOIN pg_class child ON child.oid = con.conrelid
     JOIN pg_namespace cn ON cn.oid = child.relnamespace
     JOIN pg_class parent ON parent.oid = con.confrelid
     JOIN pg_namespace pn ON pn.oid = parent.relnamespace
     WHERE con.contype = 'f'
       AND cn.nspname = 'public'
       AND pn.nspname = 'public'`
  );
  return result.rows.map((row) => ({ child: row.child, parent: row.parent }));
}

export async function listSerialColumns(client, tables) {
  if (!tables.length) return [];
  const result = await client.query(
    `SELECT c.table_name AS table, c.column_name AS column
     FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = ANY($1::text[])
       AND c.column_default LIKE 'nextval(%'`,
    [tables]
  );
  return result.rows.map((row) => ({ table: row.table, column: row.column }));
}

export async function listPrimaryKeyColumns(client, table) {
  const result = await client.query(
    `SELECT a.attname AS column
     FROM pg_index i
     JOIN unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord) ON true
     JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
     JOIN pg_class c ON c.oid = i.indrelid
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE i.indisprimary
       AND n.nspname = 'public'
       AND c.relname = $1
     ORDER BY k.ord`,
    [table]
  );
  return result.rows.map((row) => row.column);
}

function snapshotFileName(when = new Date()) {
  const stamp = when.toISOString().replace(/[:.]/g, '-');
  return `${BACKUP_BLOB_PREFIX}${stamp}.zip`;
}

export function snapshotLabel(blob) {
  const uploaded = blob?.uploadedAt ? new Date(blob.uploadedAt) : null;
  const when =
    uploaded && !Number.isNaN(uploaded.getTime())
      ? uploaded.toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })
      : String(blob?.pathname || '');
  return when;
}

function snapshotTime(blob) {
  const raw = blob?.uploadedAt;
  const time = new Date(raw == null || raw === '' ? 0 : raw).getTime();
  return Number.isNaN(time) ? 0 : time;
}

/** Client components need plain JSON — never pass Date instances as props. */
function snapshotUploadedAt(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function listBackupSnapshots(store = defaultBlobStore()) {
  const listed = await store.list({ prefix: BACKUP_BLOB_PREFIX });
  return [...(listed.blobs || [])]
    .filter((blob) => String(blob.pathname || '').endsWith('.zip'))
    .sort((a, b) => snapshotTime(b) - snapshotTime(a))
    .map((blob) => ({
      pathname: blob.pathname,
      url: blob.url,
      uploadedAt: snapshotUploadedAt(blob.uploadedAt),
      size: blob.size == null ? null : Number(blob.size),
      label: snapshotLabel(blob),
    }));
}

async function dumpTable(client, table) {
  try {
    const result = await client.query(`SELECT * FROM ${quoteIdent(table)}`);
    return result.rows.map((row) => serializeRow(row));
  } catch (error) {
    // Skip tables the role cannot read (e.g. owner-only) instead of aborting the snapshot.
    if (error && typeof error === 'object' && error.code === '42501') {
      await reportFailure(`backup skip ${table}`, error);
      return null;
    }
    throw error;
  }
}

export async function buildSnapshotZip(client, { user } = {}) {
  const tables = await listPublicTables(client);
  const foreignKeys = await listForeignKeys(client);
  const order = sortTablesForRestore(tables, foreignKeys);
  const zip = new JSZip();
  const manifest = {
    format: BACKUP_FORMAT,
    createdAt: new Date().toISOString(),
    createdById: user?.id ?? null,
    createdByName: user?.name ?? '',
    tables: order,
    foreignKeys,
  };
  const dumped = [];
  for (const table of order) {
    const rows = await dumpTable(client, table);
    if (rows == null) continue;
    zip.file(`tables/${table}.json`, JSON.stringify(rows));
    dumped.push(table);
  }
  manifest.tables = dumped;
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  return { buffer, manifest, pathname: snapshotFileName() };
}

export async function createBackupSnapshot({
  user,
  store = defaultBlobStore(),
  connect = withBackupConnection,
} = {}) {
  if (!backupZipPasswordConfigured()) {
    throw new Error('BACKUP_ZIP_PASSWORD fehlt');
  }
  return connect(async (client) => {
    const built = await buildSnapshotZip(client, { user });
    const sealed = encryptBackupZip(built.buffer);
    const uploaded = await store.put(built.pathname, sealed, {
      contentType: 'application/octet-stream',
    });
    const pruned = await pruneSnapshots(store, BACKUP_RETENTION);
    try {
      await client.query(
        `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
         VALUES ($1, $2, 'backup_snapshot', $3)`,
        [
          user?.id ?? null,
          user?.name || 'System',
          `Snapshot ${built.pathname} (${built.manifest.tables.length} Tabellen).`,
        ]
      );
    } catch (error) {
      await reportFailure('backup snapshot audit', error);
    }
    return {
      pathname: uploaded.pathname || built.pathname,
      url: uploaded.url,
      pruned,
      tableCount: built.manifest.tables.length,
    };
  });
}

async function loadZipBuffer(store, pathname) {
  const result = await store.get(pathname);
  if (!result || result.statusCode !== 200) throw new Error('Snapshot nicht gefunden');
  const stored = await streamToBuffer(result.stream);
  return decryptBackupZip(stored);
}

export async function readSnapshotManifest(store, pathname) {
  const buffer = await loadZipBuffer(store, pathname);
  const zip = await JSZip.loadAsync(buffer);
  const file = zip.file('manifest.json');
  if (!file) throw new Error('Manifest fehlt');
  return JSON.parse(await file.async('string'));
}

/** Stable PK token from a serialized or live row (avoids decoding huge bytea just to skip). */
function primaryKeyToken(row, pkColumns) {
  if (!row || typeof row !== 'object' || !pkColumns.length) return null;
  const parts = [];
  for (const column of pkColumns) {
    if (!Object.prototype.hasOwnProperty.call(row, column) || row[column] == null) return null;
    parts.push(String(row[column]));
  }
  return parts.join('\0');
}

/** Load existing primary-key tokens so restore can skip rows that are already present. */
export async function loadExistingPrimaryKeySet(client, table, pkColumns) {
  if (!pkColumns.length) return null;
  const colSql = pkColumns.map(quoteIdent).join(', ');
  const result = await client.query(`SELECT ${colSql} FROM ${quoteIdent(table)}`);
  const keys = new Set();
  for (const row of result.rows) {
    const token = primaryKeyToken(row, pkColumns);
    if (token != null) keys.add(token);
  }
  return keys;
}

/**
 * Insert only rows that are missing. Never UPDATE or DELETE.
 * Prefers skipping known primary keys client-side (avoids shipping large bytea payloads
 * that already exist). Remaining inserts use ON CONFLICT DO NOTHING as a safety net.
 * Each batch runs in its own transaction so a Hobby timeout keeps earlier progress.
 */
async function insertMissingRows(client, table, pkColumns, rows, existingKeys = null) {
  let inserted = 0;
  let skipped = 0;
  /** @type {Map<string, { columns: string[], rows: Record<string, unknown>[] }>} */
  const groups = new Map();
  for (const raw of rows) {
    if (existingKeys && pkColumns.length) {
      const token = primaryKeyToken(raw, pkColumns);
      if (token != null && existingKeys.has(token)) {
        skipped += 1;
        continue;
      }
    }
    const row = deserializeRow(raw);
    const columns = Object.keys(row);
    if (!columns.length) {
      skipped += 1;
      continue;
    }
    const key = columns.join('\0');
    let group = groups.get(key);
    if (!group) {
      group = { columns, rows: [] };
      groups.set(key, group);
    }
    group.rows.push(row);
  }

  const defaultBatch = Math.max(1, Number(BACKUP_RESTORE_BATCH));
  for (const { columns, rows: groupRows } of groups.values()) {
    const heavy = groupRows.some((row) =>
      Object.values(row).some((value) => Buffer.isBuffer(value) && value.length > 64 * 1024)
    );
    const batchSize = heavy ? 1 : defaultBatch;
    const colSql = columns.map(quoteIdent).join(', ');
    for (let offset = 0; offset < groupRows.length; offset += batchSize) {
      const chunk = groupRows.slice(offset, offset + batchSize);
      const values = [];
      const placeholders = chunk.map((row, rowIndex) => {
        const cells = columns.map((column, columnIndex) => {
          values.push(row[column]);
          return `$${rowIndex * columns.length + columnIndex + 1}`;
        });
        return `(${cells.join(', ')})`;
      });
      await client.query('BEGIN');
      try {
        await withSavepoint(client, 'restore_replica', () =>
          client.query(`SET LOCAL session_replication_role = 'replica'`)
        );
        const result = await client.query(
          `INSERT INTO ${quoteIdent(table)} (${colSql}) VALUES ${placeholders.join(', ')} ON CONFLICT DO NOTHING`,
          values
        );
        await client.query('COMMIT');
        const wrote = Number(result.rowCount) || 0;
        inserted += wrote;
        skipped += chunk.length - wrote;
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Connection may already be closed.
        }
        throw error;
      }
    }
  }
  return { inserted, skipped };
}

async function withSavepoint(client, name, run) {
  const id = `sp_${String(name)
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .slice(0, 40)}`;
  await client.query(`SAVEPOINT ${id}`);
  try {
    const result = await run();
    await client.query(`RELEASE SAVEPOINT ${id}`);
    return { ok: true, result };
  } catch (error) {
    await client.query(`ROLLBACK TO SAVEPOINT ${id}`);
    return { ok: false, error };
  }
}

async function resetSequences(client, serials) {
  for (const item of serials) {
    const outcome = await withSavepoint(client, `seq_${item.table}_${item.column}`, async () =>
      client.query(
        `SELECT setval(
             pg_get_serial_sequence($1, $2),
             COALESCE((SELECT MAX(${quoteIdent(item.column)}) FROM ${quoteIdent(item.table)}), 1),
             true
           )`,
        [item.table, item.column]
      )
    );
    // App roles often lack USAGE/UPDATE on sequences; skip without aborting the restore.
    if (!outcome.ok && outcome.error?.code !== '42501') throw outcome.error;
  }
}

export async function restoreBackupSnapshot({
  pathname,
  user,
  store = defaultBlobStore(),
  connect = withBackupConnection,
} = {}) {
  const target = String(pathname || '').trim();
  if (!target.startsWith(BACKUP_BLOB_PREFIX) || !target.endsWith('.zip')) {
    return { ok: false, error: 'snapshot' };
  }

  return connect(async (client) => {
    const buffer = await loadZipBuffer(store, target);
    const zip = await JSZip.loadAsync(buffer);
    const manifestFile = zip.file('manifest.json');
    if (!manifestFile) throw new Error('Manifest fehlt');
    const manifest = JSON.parse(await manifestFile.async('string'));
    if (Number(manifest.format) !== BACKUP_FORMAT) {
      throw new Error('Unbekanntes Snapshot-Format');
    }
    const liveTables = await listPublicTables(client);
    const foreignKeys = await listForeignKeys(client);
    const snapshotTables = Array.isArray(manifest.tables) ? manifest.tables.map(String) : [];
    const tables = sortTablesForRestore(
      snapshotTables.filter((name) => liveTables.includes(name)),
      foreignKeys
    );
    if (!tables.length) throw new Error('Snapshot enthält keine Tabellen');

    let insertedTotal = 0;
    let skippedTotal = 0;

    // Process one table at a time. Batches commit immediately; a Hobby 60s kill keeps
    // earlier progress, and the next run skips finished primary keys.
    for (const table of tables) {
      const file = zip.file(`tables/${table}.json`);
      const rows = file ? JSON.parse(await file.async('string')) : [];
      const pkColumns = await listPrimaryKeyColumns(client, table);
      const existingKeys = await loadExistingPrimaryKeySet(client, table, pkColumns);
      const { inserted, skipped } = await insertMissingRows(
        client,
        table,
        pkColumns,
        rows,
        existingKeys
      );
      insertedTotal += inserted;
      skippedTotal += skipped;
    }

    await client.query('BEGIN');
    try {
      const serials = await listSerialColumns(client, tables);
      await resetSequences(client, serials);
      await client.query(
        `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
         VALUES ($1, $2, 'backup_restore', $3)`,
        [
          user?.id ?? null,
          user?.name || 'System',
          `Merge-Wiederherstellung aus ${target}: ${insertedTotal} eingefügt, ${skippedTotal} übersprungen (${tables.length} Tabellen).`,
        ]
      );
      await client.query('COMMIT');
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Connection may already be closed.
      }
      throw error;
    }
    return {
      ok: true,
      error: '',
      tableCount: tables.length,
      pathname: target,
      inserted: insertedTotal,
      skipped: skippedTotal,
    };
  });
}
