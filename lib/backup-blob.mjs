import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { del, get, list, put } from '@vercel/blob';
import { BACKUP_BLOB_PREFIX, BACKUP_RETENTION } from './backup-constants.mjs';

export { BACKUP_BLOB_PREFIX, BACKUP_RETENTION };

function localRoot() {
  return path.resolve(process.cwd(), 'backups', 'blob-store');
}

function blobMode() {
  return String(process.env.BACKUP_BLOB_MODE || '')
    .trim()
    .toLowerCase();
}

function hasBlobReadWriteToken() {
  return Boolean(String(process.env.BLOB_READ_WRITE_TOKEN || '').trim());
}

/** Connected Blob store on Vercel (OIDC via BLOB_STORE_ID + VERCEL_OIDC_TOKEN). */
function hasBlobStoreId() {
  return Boolean(String(process.env.BLOB_STORE_ID || '').trim());
}

function vercelBlobReady() {
  return hasBlobReadWriteToken() || (Boolean(process.env.VERCEL) && hasBlobStoreId());
}

function prefersLocalBlob() {
  const mode = blobMode();
  if (mode === 'local' || mode === 'memory') return true;
  if (vercelBlobReady()) return false;
  // Local/dev without Blob credentials: filesystem store.
  return !process.env.VERCEL;
}

export function blobConfigured() {
  const mode = blobMode();
  if (mode === 'local' || mode === 'memory') return true;
  if (vercelBlobReady()) return true;
  return !process.env.VERCEL;
}

/** Debug hints for the board UI (booleans only, never secret values). */
export function blobConfigStatus() {
  return {
    hasToken: hasBlobReadWriteToken(),
    hasStoreId: hasBlobStoreId(),
    onVercel: Boolean(process.env.VERCEL),
  };
}

function vercelAuthOptions() {
  // Do not pass token: undefined — an explicit token option blocks OIDC.
  if (hasBlobReadWriteToken()) return { token: process.env.BLOB_READ_WRITE_TOKEN };
  return {};
}

function localPathFor(pathname) {
  const safe = String(pathname || '')
    .replace(/^\/+/, '')
    .replace(/\.\./g, '');
  return path.join(localRoot(), safe);
}

export function createMemoryBlobStore() {
  /** @type {Map<string, { body: Buffer, uploadedAt: Date, url: string }>} */
  const files = new Map();
  return {
    async put(pathname, body) {
      const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
      const url = `memory://${pathname}`;
      files.set(pathname, { body: buffer, uploadedAt: new Date(), url });
      return { pathname, url, downloadUrl: url };
    },
    async list({ prefix = '' } = {}) {
      const blobs = [...files.entries()]
        .filter(([name]) => name.startsWith(prefix))
        .map(([pathname, entry]) => ({
          pathname,
          url: entry.url,
          uploadedAt: entry.uploadedAt,
          size: entry.body.length,
        }))
        .sort((a, b) => b.uploadedAt - a.uploadedAt);
      return { blobs, cursor: undefined, hasMore: false };
    },
    async get(pathnameOrUrl) {
      const key = String(pathnameOrUrl || '').replace(/^memory:\/\//, '');
      const entry =
        files.get(key) || [...files.values()].find((item) => item.url === pathnameOrUrl);
      if (!entry) return null;
      return {
        statusCode: 200,
        stream: Readable.from(entry.body),
        blob: { contentType: 'application/zip', contentDisposition: '' },
      };
    },
    async del(urlOrPathname) {
      const key = String(urlOrPathname || '').replace(/^memory:\/\//, '');
      for (const [name, entry] of [...files.entries()]) {
        if (name === key || entry.url === urlOrPathname) files.delete(name);
      }
    },
  };
}

export function createLocalBlobStore() {
  return {
    async put(pathname, body) {
      const file = localPathFor(pathname);
      mkdirSync(/* turbopackIgnore: true */ path.dirname(file), { recursive: true });
      const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
      writeFileSync(/* turbopackIgnore: true */ file, buffer);
      return { pathname, url: `file://${file}`, downloadUrl: `file://${file}` };
    },
    async list({ prefix = BACKUP_BLOB_PREFIX } = {}) {
      const dir = path.join(localRoot(), BACKUP_BLOB_PREFIX.replace(/\/$/, ''));
      if (!existsSync(/* turbopackIgnore: true */ dir)) return { blobs: [], hasMore: false };
      const blobs = [];
      for (const name of readdirSync(/* turbopackIgnore: true */ dir)) {
        const full = path.join(dir, name);
        if (!statSync(/* turbopackIgnore: true */ full).isFile()) continue;
        const pathname = `${BACKUP_BLOB_PREFIX}${name}`;
        if (!pathname.startsWith(prefix)) continue;
        const stat = statSync(/* turbopackIgnore: true */ full);
        blobs.push({
          pathname,
          url: `file://${full}`,
          uploadedAt: stat.mtime,
          size: stat.size,
        });
      }
      blobs.sort((a, b) => b.uploadedAt - a.uploadedAt);
      return { blobs, hasMore: false };
    },
    async get(pathnameOrUrl) {
      let file = '';
      if (String(pathnameOrUrl).startsWith('file://')) {
        file = String(pathnameOrUrl).slice('file://'.length);
      } else {
        file = localPathFor(pathnameOrUrl);
      }
      if (
        !file ||
        !existsSync(/* turbopackIgnore: true */ file) ||
        !statSync(/* turbopackIgnore: true */ file).isFile()
      ) {
        return null;
      }
      return {
        statusCode: 200,
        stream: Readable.from(readFileSync(/* turbopackIgnore: true */ file)),
        blob: { contentType: 'application/zip', contentDisposition: '' },
      };
    },
    async del(urlOrPathname) {
      let file = '';
      if (String(urlOrPathname).startsWith('file://')) {
        file = String(urlOrPathname).slice('file://'.length);
      } else {
        file = localPathFor(urlOrPathname);
      }
      if (
        file &&
        existsSync(/* turbopackIgnore: true */ file) &&
        statSync(/* turbopackIgnore: true */ file).isFile()
      ) {
        unlinkSync(/* turbopackIgnore: true */ file);
      }
    },
  };
}

export function createVercelBlobStore() {
  const access = 'private';
  return {
    async put(pathname, body, options = {}) {
      return put(pathname, body, {
        access,
        addRandomSuffix: false,
        contentType: options.contentType || 'application/zip',
        ...vercelAuthOptions(),
      });
    },
    async list({ prefix = BACKUP_BLOB_PREFIX } = {}) {
      return list({
        prefix,
        ...vercelAuthOptions(),
      });
    },
    async get(pathnameOrUrl) {
      return get(pathnameOrUrl, {
        access,
        useCache: false,
        ...vercelAuthOptions(),
      });
    },
    async del(urlOrPathname) {
      await del(urlOrPathname, { ...vercelAuthOptions() });
    },
  };
}

export function defaultBlobStore() {
  if (blobMode() === 'memory') return createMemoryBlobStore();
  if (prefersLocalBlob()) return createLocalBlobStore();
  return createVercelBlobStore();
}

export async function streamToBuffer(stream) {
  if (!stream) return Buffer.alloc(0);
  if (Buffer.isBuffer(stream)) return stream;
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function blobTime(blob) {
  const raw = blob?.uploadedAt;
  const time = new Date(raw == null || raw === '' ? 0 : raw).getTime();
  return Number.isNaN(time) ? 0 : time;
}

export async function pruneSnapshots(store, keep = BACKUP_RETENTION) {
  const listed = await store.list({ prefix: BACKUP_BLOB_PREFIX });
  const blobs = [...(listed.blobs || [])].sort((a, b) => blobTime(b) - blobTime(a));
  const limit = Math.max(0, Number(keep) || BACKUP_RETENTION);
  const removed = [];
  for (const blob of blobs.slice(limit)) {
    await store.del(blob.url || blob.pathname);
    removed.push(blob.pathname);
  }
  return removed;
}
