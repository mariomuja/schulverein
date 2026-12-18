'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { withTransaction } from '../../lib/db';
import { appendLog } from '../../lib/seal';
import { maxStatementFiles } from '../../lib/receipts';
import { canWriteLedger } from '../../lib/access';
import { saveStatementParts } from '../../lib/ledger-import.mjs';
import { partsFromStatement, readStatementPdf } from '../../lib/statement.mjs';
import { boardActor, acceptedUploads, statementRedirect } from './_shared';

export async function addStatementFiles(formData) {
  const user = await boardActor();
  if (!canWriteLedger(user)) redirect(statementRedirect(user));
  const prepared = await acceptedUploads(formData);
  if (!prepared) redirect('/einnahmen');

  const stored = await withTransaction(async (q) => {
    const count = await q(`SELECT count(*)::int AS n FROM statement_files`);
    if (count.rows[0].n + prepared.length > maxStatementFiles) return false;
    let notice = null;
    for (const file of prepared) {
      await q(
        `INSERT INTO statement_files (file_name, content_type, content, uploaded_by)
         VALUES ($1, $2, $3, $4)`,
        [file.name, file.type, file.bytes, user.id]
      );
      if (file.type === 'application/pdf') {
        const read = await readStatementPdf(file.bytes);
        const parts = partsFromStatement(read, file.name);
        const saved = await saveStatementParts(q, parts);
        const accounts = [...new Set(parts.map((part) => part.accountNumber).filter(Boolean))].join(
          ' '
        );
        const years = [
          ...new Set(
            parts
              .map((part) => String(part.statementNumber ?? '').split('/')[1] ?? '')
              .filter((year) => /^\d{4}$/.test(year))
          ),
        ].join(' ');
        await q(
          `UPDATE statement_files SET account_numbers = $2, statement_years = $3 WHERE file_name = $1`,
          [file.name, accounts, years]
        );
        if (!notice && saved?.notice) notice = saved;
      }
      await appendLog(q, {
        user,
        action: 'kontoauszug_hinzugefuegt',
        detail: file.name,
      });
    }
    return notice ?? true;
  });
  if (!stored) redirect('/einnahmen');
  revalidatePath('/einnahmen');
  if (stored?.notice) {
    redirect(
      `/einnahmen?saldoApp=${stored.appBalanceCents}&saldoAuszug=${stored.statementBalanceCents}`
    );
  }
}

export async function removeStatementFile(formData) {
  const user = await boardActor();
  if (!canWriteLedger(user)) redirect(statementRedirect(user));
  const id = Number(formData.get('fileId'));
  if (!Number.isInteger(id) || id <= 0) redirect('/einnahmen');
  const removed = await withTransaction(async (q) => {
    const result = await q(`DELETE FROM statement_files WHERE id = $1 RETURNING file_name`, [id]);
    if (result.rowCount === 0) return result;
    await appendLog(q, {
      user,
      action: 'kontoauszug_entfernt',
      detail: result.rows[0].file_name,
    });
    return result;
  });
  if (removed.rowCount === 0) redirect('/einnahmen');
  revalidatePath('/einnahmen');
}
