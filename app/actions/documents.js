'use server';

import { revalidatePath } from 'next/cache';
import { query, withTransaction } from '../../lib/db';
import { reportFailure } from '../../lib/failure';
import { documentDay } from '../../lib/list-query';
import { appendLog } from '../../lib/seal';
import { maxProtocols } from '../../lib/receipts';
import { canWriteProtocols } from '../../lib/access';
import { redirectWithFlash } from '../../lib/board-flash';
import { rememberDocumentNotices } from '../../lib/document-notice';
import { boardActor, acceptedUploads, documentPage } from './_shared';

export async function markDocumentNoticesSeen(ids) {
  const user = await boardActor();
  await rememberDocumentNotices(user, Array.isArray(ids) ? ids : []);
}

export async function addProtocols(formData) {
  try {
    const user = await boardActor();
    if (!canWriteProtocols(user)) await redirectWithFlash(documentPage(formData), 'recht');

    const prepared = await acceptedUploads(formData);
    if (!prepared) await redirectWithFlash(documentPage(formData), 'datei');

    const stored = await withTransaction(async (q) => {
      const count = await q(`SELECT count(*)::int AS n FROM meeting_protocols`);
      if (count.rows[0].n + prepared.length > maxProtocols) return false;
      for (const file of prepared) {
        await q(
          `INSERT INTO meeting_protocols (file_name, content_type, content, uploaded_by, document_date, announce_notice)
           VALUES ($1, $2, $3, $4, (NOW() AT TIME ZONE 'Europe/Berlin')::date, TRUE)`,
          [file.name, file.type, file.bytes, user.id]
        );
        await appendLog(q, {
          user,
          action: 'protokoll_hinzugefuegt',
          detail: file.name,
        });
      }
      return true;
    });
    if (!stored) await redirectWithFlash(documentPage(formData), 'datei');
    revalidatePath('/dokumente');
  } catch (error) {
    await reportFailure('protokoll hinzufuegen', error);
    await redirectWithFlash(documentPage(formData), 'datei');
  }
}

export async function saveProtocolDate(formData) {
  try {
    const user = await boardActor();
    if (!canWriteProtocols(user)) await redirectWithFlash(documentPage(formData), 'recht');
    const id = Number(formData.get('fileId'));
    if (!Number.isInteger(id) || id <= 0) await redirectWithFlash(documentPage(formData), 'datei');
    const day = documentDay(formData.get('documentDate'));
    if (day === null) await redirectWithFlash(documentPage(formData), 'datum');
    const result = await query(`UPDATE meeting_protocols SET document_date = $2 WHERE id = $1`, [
      id,
      day || null,
    ]);
    if (result.rowCount === 0) await redirectWithFlash(documentPage(formData), 'datei');
    revalidatePath('/dokumente');
  } catch (error) {
    await reportFailure('protokoll datum', error);
    await redirectWithFlash(documentPage(formData), 'datum');
  }
}

export async function removeProtocol(formData) {
  const user = await boardActor();
  if (!canWriteProtocols(user)) await redirectWithFlash(documentPage(formData), 'recht');

  const id = Number(formData.get('fileId'));
  if (!Number.isInteger(id) || id <= 0) await redirectWithFlash(documentPage(formData), 'datei');

  const removed = await withTransaction(async (q) => {
    const result = await q(`DELETE FROM meeting_protocols WHERE id = $1 RETURNING file_name`, [id]);
    if (result.rowCount === 0) return result;
    await appendLog(q, {
      user,
      action: 'protokoll_entfernt',
      detail: result.rows[0].file_name,
    });
    return result;
  });
  if (removed.rowCount === 0) await redirectWithFlash(documentPage(formData), 'datei');
  revalidatePath('/dokumente');
}
