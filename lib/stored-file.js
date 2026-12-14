import {
  canCloseVoting,
  canReadApplications,
  canReadDocuments,
  canReadLedger,
} from './access';
import { boardUser } from './auth';
import { query } from './db';
import { receiptDisposition } from './receipts';

const servedTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

const tables = {
  application_files: 'application_files',
  meeting_protocols: 'meeting_protocols',
  statement_files: 'statement_files',
};

/** @param {import('./access').BoardUser | null | undefined} user */
export function mayReadStoredFile(user, kind) {
  if (!user) return false;
  if (kind === 'application_files') return canReadApplications(user);
  if (kind === 'meeting_protocols') return canReadDocuments(user);
  if (kind === 'statement_files') return canReadLedger(user);
  if (kind === 'payment_snippet') return canReadApplications(user) && canCloseVoting(user);
  return false;
}

export async function serveStoredFile(request, idValue, table) {
  const user = await boardUser();
  if (!mayReadStoredFile(user, table)) return Response.redirect(new URL('/', request.url));

  const relation = tables[table];
  const id = Number(idValue);
  if (!Number.isInteger(id) || id <= 0) return new Response(null, { status: 404 });

  const result = await query(
    `SELECT file_name, content_type, content FROM ${relation} WHERE id = $1`,
    [id]
  );
  const file = result.rows[0];
  if (!file) return new Response(null, { status: 404 });

  return new Response(file.content, {
    headers: {
      'Content-Type': servedTypes.has(file.content_type)
        ? file.content_type
        : 'application/octet-stream',
      'Content-Disposition': receiptDisposition(file.file_name),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
