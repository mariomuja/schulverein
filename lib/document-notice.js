import { canReadDocuments } from './access';
import { query } from './db';
import { reportFailure } from './failure';

export async function pendingDocumentNotices(user) {
  if (!canReadDocuments(user)) return [];
  try {
    const result = await query(
      `SELECT p.id, p.file_name
       FROM meeting_protocols p
       WHERE p.announce_notice
         AND p.uploaded_by IS DISTINCT FROM $1
         AND NOT EXISTS (
           SELECT 1
           FROM document_notice_seen s
           WHERE s.user_id = $1 AND s.protocol_id = p.id
         )
       ORDER BY p.uploaded_at, p.id`,
      [user.id]
    );
    return result.rows.map((row) => ({
      id: row.id,
      name: row.file_name,
    }));
  } catch (error) {
    await reportFailure('dokumenthinweis', error);
    return [];
  }
}

export async function rememberDocumentNotices(user, ids) {
  if (!canReadDocuments(user)) return;
  const protocolIds = [
    ...new Set(ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)),
  ];
  if (protocolIds.length === 0) return;
  try {
    await query(
      `INSERT INTO document_notice_seen (user_id, protocol_id)
       SELECT $1, p.id
       FROM meeting_protocols p
       WHERE p.id = ANY($2::int[])
         AND p.announce_notice
         AND p.uploaded_by IS DISTINCT FROM $1
       ON CONFLICT DO NOTHING`,
      [user.id, protocolIds]
    );
  } catch (error) {
    await reportFailure('dokumenthinweis merken', error);
  }
}
