import { query, withTransaction } from './db';
import { decryptSecretBytes, encryptSecretBytes } from './member-secret';
import { acceptReceipt } from './receipts';

const photoTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

export function hasDigitalMandate(member) {
  return Boolean(
    String(member?.mandateAcceptedAt ?? '').trim() && String(member?.mandateText ?? '').trim()
  );
}

export function acceptMandatePhoto(file, bytes) {
  const accepted = acceptReceipt(file, bytes);
  if (!accepted || !photoTypes.has(accepted.type)) return null;
  return accepted;
}

export async function mandatePhotoNames() {
  try {
    const { rows } = await query(`SELECT member_id, file_name FROM member_mandate_files`);
    const names = new Map();
    for (const row of rows) names.set(Number(row.member_id), String(row.file_name ?? ''));
    return names;
  } catch (error) {
    if (error && error.code === '42P01') return new Map();
    throw error;
  }
}

export async function saveMandatePhoto(memberId, file, userId) {
  const sealed = encryptSecretBytes(file.bytes);
  return withTransaction(async (q) => {
    const member = await q(
      `SELECT id FROM members
       WHERE id = $1 AND deleted_at IS NULL AND confirmed_at IS NOT NULL
       FOR UPDATE`,
      [memberId]
    );
    if (member.rowCount === 0) return false;
    const existing = await q(`SELECT 1 FROM member_mandate_files WHERE member_id = $1`, [memberId]);
    if (existing.rowCount > 0) return false;
    await q(
      `INSERT INTO member_mandate_files (member_id, file_name, content_type, content, uploaded_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [memberId, file.name, file.type, sealed, userId]
    );
    return true;
  });
}

export async function readMandatePhoto(memberId) {
  const { rows } = await query(
    `SELECT file_name, content_type, content
     FROM member_mandate_files
     WHERE member_id = $1`,
    [memberId]
  );
  const row = rows[0];
  if (!row) return null;
  return {
    name: row.file_name,
    type: row.content_type,
    bytes: decryptSecretBytes(row.content),
  };
}
