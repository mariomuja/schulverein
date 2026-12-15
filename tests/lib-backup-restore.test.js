import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sortTablesForRestore, quoteIdent } from '../lib/backup-order.mjs';
import {
  createMemoryBlobStore,
  pruneSnapshots,
  streamToBuffer,
  blobConfigured,
  defaultBlobStore,
  BACKUP_BLOB_PREFIX,
} from '../lib/backup-blob.mjs';
import {
  serializeRow,
  deserializeRow,
  serializeValue,
  deserializeValue,
} from '../lib/backup-serialize.mjs';
import {
  buildSnapshotZip,
  createBackupSnapshot,
  listBackupSnapshots,
  listForeignKeys,
  listPrimaryKeyColumns,
  listPublicTables,
  listSerialColumns,
  loadExistingPrimaryKeySet,
  readSnapshotManifest,
  restoreBackupSnapshot,
  snapshotLabel,
  withBackupConnection,
} from '../lib/backup-restore.mjs';
import { Readable } from 'stream';
import JSZip from 'jszip';

beforeEach(() => {
  process.env.BACKUP_BLOB_MODE = 'memory';
  process.env.BACKUP_ZIP_PASSWORD = 'unit-test-backup-zip-password';
  delete process.env.VERCEL;
  process.env.DATABASE_URL = 'postgres://unit-test.invalid/schulverein';
  process.env.DATABASE_SSL = 'disable';
  globalThis.__pg.query.mockReset();
  globalThis.__pg.clientQuery.mockReset();
  globalThis.__pg.clientQuery.mockImplementation(async (text, params) => {
    if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK')
      return { rows: [], rowCount: 0 };
    return globalThis.__pg.query(text, params);
  });
});

afterEach(() => {
  delete process.env.BACKUP_BLOB_MODE;
  delete process.env.BACKUP_ZIP_PASSWORD;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VERCEL;
  delete process.env.DATABASE_SSL;
  delete process.env.DATABASE_URL_OWNER;
  delete process.env.DIRECT_URL;
});

describe('backup order and serialize', () => {
  it('orders parents before children and quotes identifiers', () => {
    expect(quoteIdent('users')).toBe('"users"');
    expect(quoteIdent('odd"name')).toBe('"odd""name"');
    expect(
      sortTablesForRestore(
        ['votes', 'users', 'settings'],
        [
          { child: 'votes', parent: 'users' },
          { child: 'votes', parent: 'missing' },
          { child: 'users', parent: 'users' },
        ]
      )
    ).toEqual(['settings', 'users', 'votes']);
    expect(
      sortTablesForRestore(
        ['a', 'b'],
        [
          { child: 'a', parent: 'b' },
          { child: 'b', parent: 'a' },
        ]
      )
    ).toEqual(expect.arrayContaining(['a', 'b']));
    expect(
      sortTablesForRestore(
        ['a', 'b', 'c'],
        [
          { child: 'a', parent: 'b' },
          { child: 'b', parent: 'a' },
        ]
      )
    ).toEqual(['c', 'a', 'b']);
    expect(
      sortTablesForRestore(
        ['root', 'mid', 'leaf'],
        [
          { child: 'mid', parent: 'root' },
          { child: 'leaf', parent: 'mid' },
          { child: 'leaf', parent: 'root' },
        ]
      )
    ).toEqual(['root', 'mid', 'leaf']);
    expect(sortTablesForRestore([], [])).toEqual([]);
    expect(sortTablesForRestore(null, null)).toEqual([]);
    expect(sortTablesForRestore(['solo'], [{ child: null, parent: null }])).toEqual(['solo']);
  });

  it('round-trips bytea and dates', () => {
    const row = serializeRow({
      id: 1n,
      when: new Date('2026-12-15T12:00:00.000Z'),
      raw: Buffer.from('hi'),
      empty: null,
      note: 'ok',
    });
    expect(row.id).toBe('1');
    expect(row.when).toBe('2026-12-15T12:00:00.000Z');
    expect(deserializeValue(serializeValue(null))).toBe(null);
    expect(deserializeRow(row).raw.toString()).toBe('hi');
    expect(deserializeRow(null)).toEqual({});
    expect(serializeRow(null)).toEqual({});
    expect(deserializeValue({ __sv_bytea: undefined })).toEqual(Buffer.from(''));
  });
});

describe('blob helpers', () => {
  it('detects configuration and prunes old snapshots', async () => {
    const { blobConfigStatus } = await import('../lib/backup-blob.mjs');
    expect(blobConfigured()).toBe(true);
    process.env.BACKUP_BLOB_MODE = '';
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.BLOB_STORE_ID;
    expect(blobConfigured()).toBe(true);
    process.env.VERCEL = '1';
    expect(blobConfigured()).toBe(false);
    expect(blobConfigStatus()).toEqual({ hasToken: false, hasStoreId: false, onVercel: true });
    process.env.BLOB_STORE_ID = 'store_abc';
    expect(blobConfigured()).toBe(true);
    delete process.env.BLOB_STORE_ID;
    process.env.BLOB_READ_WRITE_TOKEN = 'tok';
    expect(blobConfigured()).toBe(true);
    expect(blobConfigStatus().hasToken).toBe(true);
    expect(defaultBlobStore()).toBeTruthy();
    process.env.BACKUP_BLOB_MODE = 'memory';
    expect(defaultBlobStore().put).toBeTypeOf('function');

    process.env.BACKUP_BLOB_MODE = 'local';
    const { mkdirSync, writeFileSync, rmSync } = await import('fs');
    const { join } = await import('path');
    const storeRoot = join(process.cwd(), 'backups', 'blob-store');
    rmSync(storeRoot, { recursive: true, force: true });
    const local = defaultBlobStore();
    expect((await local.list({ prefix: BACKUP_BLOB_PREFIX })).blobs).toEqual([]);
    await local.put(`${BACKUP_BLOB_PREFIX}local.zip`, 'local-text');
    await local.put(`${BACKUP_BLOB_PREFIX}second.zip`, Buffer.from('second'));
    const root = join(storeRoot, 'schulverein-backups');
    mkdirSync(join(root, 'subdir'), { recursive: true });
    writeFileSync(join(root, 'notes.txt'), 'skip-prefix-filter-check');
    expect((await local.list({ prefix: BACKUP_BLOB_PREFIX })).blobs.length).toBeGreaterThanOrEqual(
      2
    );
    expect((await local.list({ prefix: 'other/' })).blobs).toEqual([]);
    const got = await local.get(`${BACKUP_BLOB_PREFIX}local.zip`);
    expect(got.statusCode).toBe(200);
    expect(await local.get('')).toBeNull();
    const viaUrl = await local.get(
      `file://${process.cwd()}/backups/blob-store/${BACKUP_BLOB_PREFIX}local.zip`
    );
    expect(viaUrl.statusCode).toBe(200);
    await local.del(`file://${process.cwd()}/backups/blob-store/${BACKUP_BLOB_PREFIX}local.zip`);
    expect(await local.get(`${BACKUP_BLOB_PREFIX}local.zip`)).toBeNull();
    await local.put(`${BACKUP_BLOB_PREFIX}again.zip`, Buffer.from('x'));
    await local.del(`${BACKUP_BLOB_PREFIX}again.zip`);
    await local.del('');
    rmSync(join(root, 'subdir'), { recursive: true, force: true });
    rmSync(join(root, 'notes.txt'), { force: true });

    const store = createMemoryBlobStore();
    await store.put(`${BACKUP_BLOB_PREFIX}str.zip`, 'as-string');
    expect(await store.get('')).toBeNull();
    await store.del('');
    await store.del(`${BACKUP_BLOB_PREFIX}str.zip`);
    for (let i = 0; i < 12; i += 1) {
      await store.put(`${BACKUP_BLOB_PREFIX}${i}.zip`, Buffer.from(`z${i}`));
    }
    const removed = await pruneSnapshots(store, 10);
    expect(removed).toHaveLength(2);
    expect((await store.list({ prefix: BACKUP_BLOB_PREFIX })).blobs).toHaveLength(10);
    expect(await streamToBuffer(null)).toEqual(Buffer.alloc(0));
    expect(await streamToBuffer(Buffer.from('x'))).toEqual(Buffer.from('x'));
    expect(await streamToBuffer(Readable.from([Buffer.from('ab'), 'c']))).toEqual(
      Buffer.from('abc')
    );
    expect(await store.get('missing')).toBeNull();
    await store.del('memory://nope');
    await store.put(`${BACKUP_BLOB_PREFIX}url.zip`, Buffer.from('u'));
    const listed = await store.list({ prefix: BACKUP_BLOB_PREFIX });
    const url = listed.blobs.find((b) => b.pathname.endsWith('url.zip')).url;
    expect((await store.get(url)).statusCode).toBe(200);
    await store.del(url);
    expect(await store.get(`${BACKUP_BLOB_PREFIX}url.zip`)).toBeNull();
    await store.put(`${BACKUP_BLOB_PREFIX}by-url.zip`, Buffer.from('y'));
    const again = (await store.list({ prefix: BACKUP_BLOB_PREFIX })).blobs.find((b) =>
      b.pathname.endsWith('by-url.zip')
    );
    await store.del(again.url);
    expect(await pruneSnapshots(store, Number.NaN)).toEqual(expect.any(Array));
    expect(await pruneSnapshots({ list: async () => ({}) }, 1)).toEqual([]);
    const pruned = await pruneSnapshots(
      {
        list: async () => ({
          blobs: [
            { pathname: `${BACKUP_BLOB_PREFIX}keep.zip`, uploadedAt: new Date('2026-01-02') },
            { pathname: `${BACKUP_BLOB_PREFIX}drop.zip` },
            { pathname: `${BACKUP_BLOB_PREFIX}bad.zip`, uploadedAt: 'not-a-date' },
            { pathname: `${BACKUP_BLOB_PREFIX}empty.zip`, uploadedAt: '' },
          ],
        }),
        del: async () => undefined,
      },
      1
    );
    expect(pruned).toEqual(
      expect.arrayContaining([`${BACKUP_BLOB_PREFIX}drop.zip`, `${BACKUP_BLOB_PREFIX}bad.zip`])
    );

    process.env.BACKUP_BLOB_MODE = '';
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.VERCEL;
    expect(defaultBlobStore().put).toBeTypeOf('function');
  });
});

describe('snapshot create and restore', () => {
  function mockSchema({ existingIds = new Set() } = {}) {
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      const sql = String(text);
      if (sql.includes("relkind = 'r'")) {
        return { rows: [{ name: 'users' }, { name: 'votes' }], rowCount: 2 };
      }
      if (sql.includes('pg_constraint') && sql.includes("contype = 'f'")) {
        return { rows: [{ child: 'votes', parent: 'users' }], rowCount: 1 };
      }
      if (sql.includes('indisprimary')) {
        const table = params?.[0];
        if (table === 'users' || table === 'votes')
          return { rows: [{ column: 'id' }], rowCount: 1 };
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('FROM "users"') || sql.includes('FROM users')) {
        return { rows: [{ id: 1, name: 'Ada' }], rowCount: 1 };
      }
      if (sql.includes('FROM "votes"') || sql.includes('FROM votes')) {
        return { rows: [{ id: 9, user_id: 1 }], rowCount: 1 };
      }
      if (sql.includes('column_default LIKE')) {
        return {
          rows: [
            { table: 'users', column: 'id' },
            { table: 'votes', column: 'id' },
          ],
          rowCount: 2,
        };
      }
      if (sql.includes('INSERT INTO') && sql.includes('ON CONFLICT DO NOTHING')) {
        const batchRows = (sql.match(/\),\s*\(/g) || []).length + 1;
        const conflicts = (params || []).filter((value) => existingIds.has(value)).length;
        return { rows: [], rowCount: Math.max(0, batchRows - conflicts) };
      }
      if (sql.includes('INSERT INTO')) return { rows: [], rowCount: 1 };
      if (sql.includes('setval') || sql.includes('session_replication_role')) {
        return { rows: [{ setval: 1 }], rowCount: 1 };
      }
      if (sql.includes('audit_log')) return { rows: [], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });
  }

  it('builds labels, lists tables and merge-restores a zip', async () => {
    expect(snapshotLabel({ uploadedAt: '2026-12-15T12:00:00.000Z' })).toMatch(/2026/);
    expect(snapshotLabel({ pathname: 'x.zip' })).toBe('x.zip');
    expect(snapshotLabel({ uploadedAt: 'not-a-date' })).toBe('');

    mockSchema({ existingIds: new Set([1]) });
    const client = {
      query: (...args) => globalThis.__pg.query(...args),
    };
    expect(await listPublicTables(client)).toEqual(['users', 'votes']);
    expect(globalThis.__pg.query.mock.calls.some((call) => Array.isArray(call[1]))).toBe(true);
    expect(await listForeignKeys(client)).toEqual([{ child: 'votes', parent: 'users' }]);
    expect(await listSerialColumns(client, ['users', 'votes'])).toHaveLength(2);
    expect(await listPrimaryKeyColumns(client, 'users')).toEqual(['id']);
    expect(await listSerialColumns(client, [])).toEqual([]);

    const store = createMemoryBlobStore();
    const created = await createBackupSnapshot({
      user: { id: 1, name: 'Mario' },
      store: {
        async put(pathname, body) {
          const uploaded = await store.put(pathname, body);
          return { url: uploaded.url };
        },
        list: (...args) => store.list(...args),
        get: (...args) => store.get(...args),
        del: (...args) => store.del(...args),
      },
      connect: async (run) => run(client),
    });
    expect(created.pathname).toContain(BACKUP_BLOB_PREFIX);
    expect(created.tableCount).toBe(2);
    const listed = await listBackupSnapshots(store);
    expect(listed).toHaveLength(1);
    expect(listed[0].label).toBeTruthy();
    expect(typeof listed[0].uploadedAt === 'string' || listed[0].uploadedAt === null).toBe(true);
    expect(listed[0].uploadedAt).not.toBeInstanceOf(Date);

    const serialized = await listBackupSnapshots({
      list: async () => ({
        blobs: [
          {
            pathname: `${BACKUP_BLOB_PREFIX}iso.zip`,
            uploadedAt: '2026-03-01T00:00:00.000Z',
            size: 12,
          },
          { pathname: `${BACKUP_BLOB_PREFIX}epoch.zip`, uploadedAt: 0, size: '3' },
          { pathname: `${BACKUP_BLOB_PREFIX}invalid-num.zip`, uploadedAt: Number.NaN },
          { pathname: `${BACKUP_BLOB_PREFIX}invalid-date.zip`, uploadedAt: new Date('nope') },
          { pathname: `${BACKUP_BLOB_PREFIX}obj.zip`, uploadedAt: {} },
          {
            pathname: `${BACKUP_BLOB_PREFIX}boxed.zip`,
            uploadedAt: Object('2026-05-01T00:00:00.000Z'),
          },
          { pathname: `${BACKUP_BLOB_PREFIX}null.zip`, uploadedAt: null, size: null },
        ],
      }),
    });
    expect(serialized.find((item) => item.pathname.endsWith('iso.zip'))?.uploadedAt).toBe(
      '2026-03-01T00:00:00.000Z'
    );
    expect(serialized.find((item) => item.pathname.endsWith('epoch.zip'))).toMatchObject({
      uploadedAt: '1970-01-01T00:00:00.000Z',
      size: 3,
    });
    expect(
      serialized.find((item) => item.pathname.endsWith('invalid-num.zip'))?.uploadedAt
    ).toBeNull();
    expect(
      serialized.find((item) => item.pathname.endsWith('invalid-date.zip'))?.uploadedAt
    ).toBeNull();
    expect(serialized.find((item) => item.pathname.endsWith('obj.zip'))?.uploadedAt).toBeNull();
    expect(serialized.find((item) => item.pathname.endsWith('boxed.zip'))?.uploadedAt).toBe(
      '2026-05-01T00:00:00.000Z'
    );
    expect(serialized.find((item) => item.pathname.endsWith('null.zip'))).toMatchObject({
      uploadedAt: null,
      size: null,
    });

    await store.put(`${BACKUP_BLOB_PREFIX}notes.txt`, Buffer.from('nope'));
    await store.put(`${BACKUP_BLOB_PREFIX}old.zip`, Buffer.from('z'));
    const entry = [...(await store.list({ prefix: BACKUP_BLOB_PREFIX })).blobs].find((b) =>
      b.pathname.endsWith('old.zip')
    );
    entry.uploadedAt = undefined;
    const memoryList = {
      async list() {
        return {
          blobs: [
            {
              pathname: `${BACKUP_BLOB_PREFIX}a.zip`,
              uploadedAt: new Date('2026-01-02'),
              url: 'memory://a',
            },
            { pathname: `${BACKUP_BLOB_PREFIX}b.zip`, url: 'memory://b' },
            {
              pathname: `${BACKUP_BLOB_PREFIX}skip.txt`,
              uploadedAt: new Date(),
              url: 'memory://s',
            },
            { pathname: undefined, uploadedAt: new Date(), url: 'memory://u' },
          ],
        };
      },
      async get() {
        return null;
      },
      async put() {
        return {};
      },
      async del() {},
    };
    const filtered = await listBackupSnapshots(memoryList);
    expect(filtered.every((item) => item.pathname.endsWith('.zip'))).toBe(true);
    expect(filtered[0].pathname).toContain('a.zip');
    expect(await listBackupSnapshots({ list: async () => ({}), get: async () => null })).toEqual(
      []
    );
    const sorted = await listBackupSnapshots({
      list: async () => ({
        blobs: [
          { pathname: `${BACKUP_BLOB_PREFIX}newer.zip`, uploadedAt: new Date('2026-02-01') },
          { pathname: `${BACKUP_BLOB_PREFIX}older.zip`, uploadedAt: 0 },
          { pathname: `${BACKUP_BLOB_PREFIX}undated.zip` },
          { pathname: `${BACKUP_BLOB_PREFIX}bad.zip`, uploadedAt: 'not-a-date' },
          { pathname: `${BACKUP_BLOB_PREFIX}empty.zip`, uploadedAt: '' },
        ],
      }),
      get: async () => null,
    });
    expect(sorted[0].pathname).toContain('newer.zip');

    const restored = await restoreBackupSnapshot({
      pathname: created.pathname,
      user: { id: 1, name: 'Mario' },
      store,
      connect: async (run) => run(client),
    });
    expect(restored).toEqual(
      expect.objectContaining({
        ok: true,
        tableCount: 2,
        inserted: expect.any(Number),
        skipped: expect.any(Number),
      })
    );
    expect(restored.skipped).toBeGreaterThanOrEqual(1);

    expect(
      await restoreBackupSnapshot({
        pathname: 'evil.zip',
        store,
        connect: async (run) => run(client),
      })
    ).toEqual({ ok: false, error: 'snapshot' });

    const manifest = await readSnapshotManifest(store, created.pathname);
    expect(manifest.format).toBe(1);
  });

  it('uses the pool helper and rejects missing database url', async () => {
    mockSchema();
    const value = await withBackupConnection(async (client) => {
      expect(client.query).toBeTypeOf('function');
      return 7;
    });
    expect(value).toBe(7);

    process.env.DATABASE_SSL = 'require';
    process.env.DATABASE_URL_OWNER = 'postgres://owner.invalid/db';
    await withBackupConnection(async () => 1);

    globalThis.__pg.endReject = true;
    await withBackupConnection(async () => 2);

    const previous = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    delete process.env.DATABASE_URL_OWNER;
    delete process.env.DIRECT_URL;
    await expect(withBackupConnection(async () => null)).rejects.toThrow('Datenbank-URL');
    process.env.DATABASE_URL = previous;
    process.env.DATABASE_SSL = 'disable';
  });

  it('builds a zip via buildSnapshotZip', async () => {
    mockSchema();
    const client = { query: (...args) => globalThis.__pg.query(...args) };
    const built = await buildSnapshotZip(client, { user: { id: 2, name: 'Ada' } });
    expect(built.buffer.length).toBeGreaterThan(20);
    expect(built.manifest.createdByName).toBe('Ada');
  });

  it('skips tables the role cannot SELECT instead of aborting the snapshot', async () => {
    mockSchema();
    const denied = Object.assign(new Error('permission denied for table secrets'), {
      code: '42501',
    });
    const client = {
      query: async (text, params) => {
        const sql = String(text);
        if (sql.includes("relkind = 'r'")) {
          return { rows: [{ name: 'users' }, { name: 'secrets' }], rowCount: 2 };
        }
        if (sql.includes('FROM "secrets"') || sql.includes('FROM secrets')) throw denied;
        return globalThis.__pg.query(text, params);
      },
    };
    const built = await buildSnapshotZip(client, { user: { id: 2, name: 'Ada' } });
    expect(built.manifest.tables).toEqual(['users']);
    expect(built.buffer.length).toBeGreaterThan(20);

    const boom = Object.assign(new Error('connection reset'), { code: '57P01' });
    const failing = {
      query: async (text, params) => {
        const sql = String(text);
        if (sql.includes("relkind = 'r'")) return { rows: [{ name: 'users' }], rowCount: 1 };
        if (sql.includes('FROM "users"') || sql.includes('FROM users')) throw boom;
        return globalThis.__pg.query(text, params);
      },
    };
    await expect(buildSnapshotZip(failing, { user: { id: 2, name: 'Ada' } })).rejects.toThrow(
      'connection reset'
    );
  });

  it('covers restore edge cases without truncating', async () => {
    mockSchema();
    const client = {
      query: vi.fn(async (text, params) => {
        const sql = String(text);
        if (sql.includes('session_replication_role')) throw new Error('no replica');
        // PK prefilter must see an empty live table so INSERT is attempted (and fails).
        if (
          sql.startsWith('SELECT ') &&
          sql.includes(' FROM ') &&
          !sql.includes('*') &&
          !sql.includes('relkind') &&
          !sql.includes('pg_constraint') &&
          !sql.includes('indisprimary') &&
          !sql.includes('column_default') &&
          !sql.includes('pg_get_serial_sequence')
        ) {
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes('INSERT INTO "votes"')) throw new Error('insert failed');
        return globalThis.__pg.query(text, params);
      }),
    };
    const mem = createMemoryBlobStore();
    const created = await createBackupSnapshot({
      user: { id: 1, name: 'Mario' },
      store: mem,
      connect: async (run) => run({ query: (...args) => globalThis.__pg.query(...args) }),
    });
    await expect(
      restoreBackupSnapshot({
        pathname: created.pathname,
        store: mem,
        connect: async (run) => run(client),
      })
    ).rejects.toThrow('insert failed');
    expect(client.query.mock.calls.some((call) => String(call[0]).includes('TRUNCATE'))).toBe(
      false
    );
    expect(client.query.mock.calls.some((call) => call[0] === 'ROLLBACK')).toBe(true);

    const emptyClient = {
      query: vi.fn(async (text) => {
        const sql = String(text);
        if (sql.includes("relkind = 'r'")) return { rows: [{ name: 'settings' }], rowCount: 1 };
        if (sql.includes('pg_constraint')) return { rows: [], rowCount: 0 };
        if (sql.includes('indisprimary')) return { rows: [{ column: 'id' }], rowCount: 1 };
        if (sql.includes('SELECT 1 AS ok')) return { rows: [], rowCount: 0 };
        if (sql.includes('FROM "settings"')) return { rows: [], rowCount: 0 };
        if (sql.includes('column_default')) return { rows: [], rowCount: 0 };
        if (
          sql === 'BEGIN' ||
          sql === 'COMMIT' ||
          sql === 'ROLLBACK' ||
          sql.includes('SAVEPOINT') ||
          sql.includes('RELEASE SAVEPOINT') ||
          sql.includes('ROLLBACK TO SAVEPOINT')
        ) {
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes('session_replication_role')) return { rows: [], rowCount: 0 };
        if (sql.includes('INSERT INTO') || sql.includes('setval')) return { rows: [], rowCount: 0 };
        return { rows: [], rowCount: 0 };
      }),
    };
    const emptyZip = await createBackupSnapshot({
      user: null,
      store: mem,
      connect: async (run) => run(emptyClient),
    });
    const restoredEmpty = await restoreBackupSnapshot({
      pathname: emptyZip.pathname,
      user: null,
      store: mem,
      connect: async (run) => run(emptyClient),
    });
    expect(restoredEmpty.ok).toBe(true);
    expect(restoredEmpty.inserted).toBe(0);

    await mem.put('schulverein-backups/bad.zip', Buffer.from('not-a-zip'));
    await expect(
      restoreBackupSnapshot({
        pathname: 'schulverein-backups/bad.zip',
        store: mem,
        connect: async (run) => run(emptyClient),
      })
    ).rejects.toThrow();

    await expect(readSnapshotManifest(mem, 'schulverein-backups/missing.zip')).rejects.toThrow(
      'Snapshot nicht gefunden'
    );

    const noManifest = new JSZip();
    noManifest.file('tables/x.json', '[]');
    await mem.put(
      'schulverein-backups/nomanifest.zip',
      await noManifest.generateAsync({ type: 'nodebuffer' })
    );
    await expect(readSnapshotManifest(mem, 'schulverein-backups/nomanifest.zip')).rejects.toThrow(
      'Manifest fehlt'
    );
    await expect(
      restoreBackupSnapshot({
        pathname: 'schulverein-backups/nomanifest.zip',
        store: mem,
        connect: async (run) => run(emptyClient),
      })
    ).rejects.toThrow('Manifest fehlt');

    const badFormat = new JSZip();
    badFormat.file('manifest.json', JSON.stringify({ format: 99, tables: ['settings'] }));
    badFormat.file('tables/settings.json', '[]');
    await mem.put(
      'schulverein-backups/badformat.zip',
      await badFormat.generateAsync({ type: 'nodebuffer' })
    );
    await expect(
      restoreBackupSnapshot({
        pathname: 'schulverein-backups/badformat.zip',
        store: mem,
        connect: async (run) => run(emptyClient),
      })
    ).rejects.toThrow('Unbekanntes Snapshot-Format');

    const noTables = new JSZip();
    noTables.file('manifest.json', JSON.stringify({ format: 1, tables: null }));
    await mem.put(
      'schulverein-backups/notable.zip',
      await noTables.generateAsync({ type: 'nodebuffer' })
    );
    await expect(
      restoreBackupSnapshot({
        pathname: 'schulverein-backups/notable.zip',
        store: mem,
        connect: async (run) => run(emptyClient),
      })
    ).rejects.toThrow('Snapshot enthält keine Tabellen');

    expect(
      await restoreBackupSnapshot({
        pathname: undefined,
        store: mem,
        connect: async (run) => run(emptyClient),
      })
    ).toEqual({ ok: false, error: 'snapshot' });

    const missingTableFile = new JSZip();
    missingTableFile.file('manifest.json', JSON.stringify({ format: 1, tables: ['settings'] }));
    await mem.put(
      'schulverein-backups/missing-table.zip',
      await missingTableFile.generateAsync({ type: 'nodebuffer' })
    );
    const restoredMissingFile = await restoreBackupSnapshot({
      pathname: 'schulverein-backups/missing-table.zip',
      store: mem,
      connect: async (run) => run(emptyClient),
    });
    expect(restoredMissingFile.ok).toBe(true);
  });

  it('skips existing rows and empty payloads during merge restore', async () => {
    const mem = createMemoryBlobStore();
    const zip = new JSZip();
    zip.file(
      'manifest.json',
      JSON.stringify({
        format: 1,
        tables: ['users', 'notes'],
        foreignKeys: [],
      })
    );
    zip.file(
      'tables/users.json',
      JSON.stringify([
        { id: 1, name: 'Ada' },
        { id: 2, name: 'Bo' },
        {},
        { name: 'no-pk-value' },
        { id: 3 },
      ])
    );
    zip.file('tables/notes.json', JSON.stringify([{ body: 'loose' }]));
    await mem.put('schulverein-backups/merge.zip', await zip.generateAsync({ type: 'nodebuffer' }));

    const seen = [];
    const insertParams = [];
    const client = {
      query: vi.fn(async (text, params) => {
        const sql = String(text);
        seen.push(sql);
        if (sql.includes("relkind = 'r'")) {
          return { rows: [{ name: 'notes' }, { name: 'users' }], rowCount: 2 };
        }
        if (sql.includes('pg_constraint')) return { rows: [], rowCount: 0 };
        if (sql.includes('indisprimary')) {
          return params?.[0] === 'users'
            ? { rows: [{ column: 'id' }], rowCount: 1 }
            : { rows: [], rowCount: 0 };
        }
        // Existing PK prefilter: id 1 is already present → must not be INSERTed again.
        if (sql.includes('SELECT') && sql.includes('FROM "users"') && !sql.includes('INSERT')) {
          return { rows: [{ id: 1 }], rowCount: 1 };
        }
        if (sql.includes('ON CONFLICT DO NOTHING')) {
          insertParams.push(...(params || []));
          const batchRows = (sql.match(/\),\s*\(/g) || []).length + 1;
          const conflicts = (params || []).filter((value) => value === 3).length;
          return { rows: [], rowCount: Math.max(0, batchRows - conflicts) };
        }
        if (sql.includes('column_default')) {
          return { rows: [{ table: 'users', column: 'id' }], rowCount: 1 };
        }
        if (
          sql === 'BEGIN' ||
          sql === 'COMMIT' ||
          sql === 'ROLLBACK' ||
          sql.includes('SAVEPOINT') ||
          sql.includes('RELEASE SAVEPOINT') ||
          sql.includes('ROLLBACK TO SAVEPOINT')
        ) {
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes('session_replication_role')) {
          throw Object.assign(new Error('permission denied to set parameter'), { code: '42501' });
        }
        if (sql.includes('setval')) {
          throw Object.assign(new Error('permission denied for sequence'), { code: '42501' });
        }
        if (sql.includes('audit_log')) return { rows: [], rowCount: 0 };
        return { rows: [], rowCount: 0 };
      }),
    };

    const result = await restoreBackupSnapshot({
      pathname: 'schulverein-backups/merge.zip',
      user: { id: 9, name: 'Chair' },
      store: mem,
      connect: async (run) => run(client),
    });
    expect(result.ok).toBe(true);
    expect(result.inserted).toBeGreaterThanOrEqual(2);
    expect(result.skipped).toBeGreaterThanOrEqual(2);
    expect(insertParams).not.toContain(1);
    expect(seen.filter((sql) => sql === 'BEGIN').length).toBeGreaterThanOrEqual(2);
    expect(seen.some((sql) => sql.includes('TRUNCATE'))).toBe(false);
    expect(seen.some((sql) => sql.includes('ROLLBACK TO SAVEPOINT'))).toBe(true);

    const seqBoom = {
      query: vi.fn(async (text, params) => {
        const sql = String(text);
        if (sql.includes("relkind = 'r'")) return { rows: [{ name: 'users' }], rowCount: 1 };
        if (sql.includes('pg_constraint')) return { rows: [], rowCount: 0 };
        if (sql.includes('indisprimary')) return { rows: [{ column: 'id' }], rowCount: 1 };
        if (sql.includes('ON CONFLICT DO NOTHING')) {
          const batchRows = (sql.match(/\),\s*\(/g) || []).length + 1;
          return { rows: [], rowCount: batchRows };
        }
        if (sql.includes('column_default')) {
          return { rows: [{ table: 'users', column: 'id' }], rowCount: 1 };
        }
        if (
          sql === 'BEGIN' ||
          sql === 'COMMIT' ||
          sql === 'ROLLBACK' ||
          sql.includes('SAVEPOINT') ||
          sql.includes('RELEASE SAVEPOINT') ||
          sql.includes('ROLLBACK TO SAVEPOINT')
        ) {
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes('session_replication_role')) return { rows: [], rowCount: 0 };
        if (sql.includes('setval')) {
          throw Object.assign(new Error('sequence missing'), { code: '42704' });
        }
        if (sql.includes('audit_log')) return { rows: [], rowCount: 0 };
        return globalThis.__pg.query(text, params);
      }),
    };
    await expect(
      restoreBackupSnapshot({
        pathname: 'schulverein-backups/merge.zip',
        store: mem,
        connect: async (run) => run(seqBoom),
      })
    ).rejects.toThrow('sequence missing');
  });

  it('prefilters primary keys and inserts heavy bytea rows one-by-one', async () => {
    expect(await loadExistingPrimaryKeySet({ query: async () => ({ rows: [] }) }, 't', [])).toBe(
      null
    );
    const keys = await loadExistingPrimaryKeySet(
      {
        query: async () => ({
          rows: [{ id: 1 }, { id: null }, null, { id: 2 }],
        }),
      },
      'files',
      ['id']
    );
    expect([...keys].sort()).toEqual(['1', '2']);

    const mem = createMemoryBlobStore();
    const zip = new JSZip();
    zip.file('manifest.json', JSON.stringify({ format: 1, tables: ['files'], foreignKeys: [] }));
    const big = Buffer.alloc(65 * 1024, 7);
    zip.file(
      'tables/files.json',
      JSON.stringify([
        null,
        { id: 1, blob: { __sv_bytea: big.toString('base64') } },
        { id: 2, blob: { __sv_bytea: big.toString('base64') } },
      ])
    );
    await mem.put('schulverein-backups/heavy.zip', await zip.generateAsync({ type: 'nodebuffer' }));

    const insertSql = [];
    const client = {
      query: vi.fn(async (text, params) => {
        const sql = String(text);
        if (sql.includes("relkind = 'r'")) return { rows: [{ name: 'files' }], rowCount: 1 };
        if (sql.includes('pg_constraint')) return { rows: [], rowCount: 0 };
        if (sql.includes('indisprimary')) return { rows: [{ column: 'id' }], rowCount: 1 };
        if (sql.includes('SELECT') && sql.includes('FROM "files"') && !sql.includes('INSERT')) {
          return { rows: [{ id: 1 }], rowCount: 1 };
        }
        if (sql.includes('ON CONFLICT DO NOTHING')) {
          insertSql.push(sql);
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes('column_default')) return { rows: [], rowCount: 0 };
        if (
          sql === 'BEGIN' ||
          sql === 'COMMIT' ||
          sql === 'ROLLBACK' ||
          sql.includes('SAVEPOINT') ||
          sql.includes('RELEASE SAVEPOINT') ||
          sql.includes('ROLLBACK TO SAVEPOINT')
        ) {
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes('session_replication_role') || sql.includes('audit_log')) {
          return { rows: [], rowCount: 0 };
        }
        return { rows: [], rowCount: 0 };
      }),
    };

    const result = await restoreBackupSnapshot({
      pathname: 'schulverein-backups/heavy.zip',
      user: { id: 1, name: 'Mario' },
      store: mem,
      connect: async (run) => run(client),
    });
    expect(result.ok).toBe(true);
    expect(result.inserted).toBe(1);
    expect(result.skipped).toBeGreaterThanOrEqual(1);
    expect(insertSql).toHaveLength(1);
    expect(insertSql[0]).not.toMatch(/\),\s*\(/);
  });

  it('reports audit failures when creating snapshots', async () => {
    mockSchema();
    const mem = createMemoryBlobStore();
    const client = {
      query: vi.fn(async (text, params) => {
        if (String(text).includes('backup_snapshot')) throw new Error('audit down');
        return globalThis.__pg.query(text, params);
      }),
    };
    const created = await createBackupSnapshot({
      user: { name: '' },
      store: mem,
      connect: async (run) => run(client),
    });
    expect(created.tableCount).toBe(2);

    const previousMemberKey = process.env.MEMBER_DATA_KEY;
    delete process.env.BACKUP_ZIP_PASSWORD;
    delete process.env.MEMBER_DATA_KEY;
    await expect(
      createBackupSnapshot({
        store: mem,
        connect: async (run) => run(client),
      })
    ).rejects.toThrow(/BACKUP_ZIP_PASSWORD/);
    if (previousMemberKey) process.env.MEMBER_DATA_KEY = previousMemberKey;
  });
});
