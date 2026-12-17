'use server';

import { revalidatePath } from 'next/cache';
import { canWriteLedger } from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import { withTransaction } from '../../../lib/db';
import { isNavigationError } from '../../../lib/failure';
import { saveParsedLedger } from '../../../lib/ledger-import.mjs';
import { fileMatchesSignature, maxStatementFiles } from '../../../lib/receipts';
import { assignStatementAccount, readStatementPdf } from '../../../lib/statement.mjs';

const maxBytes = 8 * 1024 * 1024;

async function storeStatementPdf(run, { name, bytes, userId }) {
  const existing = await run(`SELECT id FROM statement_files WHERE file_name = $1 LIMIT 1`, [name]);
  if ((existing.rows ?? []).length > 0) return;
  const count = await run(`SELECT count(*)::int AS n FROM statement_files`);
  if (Number(count.rows?.[0]?.n) >= maxStatementFiles) return;
  await run(
    `INSERT INTO statement_files (file_name, content_type, content, uploaded_by)
     VALUES ($1, 'application/pdf', $2, $3)`,
    [name, bytes, userId ?? null]
  );
}

export async function importStatement(formData) {
  const user = await boardUser();
  if (!user || !canWriteLedger(user)) return { error: 'Dafür fehlt die Berechtigung.' };
  const file = formData?.get?.('statement');
  if (!file || typeof file.arrayBuffer !== 'function' || !file.size) {
    return { error: 'Bitte eine PDF-Datei wählen.' };
  }
  const name = String(file.name ?? '');
  if (file.size > maxBytes) return { error: 'Die Datei ist zu groß.' };
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length !== file.size || !fileMatchesSignature('application/pdf', bytes)) {
    return { error: 'Bitte eine PDF-Datei wählen.' };
  }
  const read = await readStatementPdf(bytes);
  if (!read.ok)
    return { error: 'Die Datei entspricht nicht dem Format der bisherigen Kontoauszüge.' };
  const parsed = assignStatementAccount(read, name);
  try {
    const result = await withTransaction(async (run) => {
      const saved = await saveParsedLedger(run, parsed);
      await storeStatementPdf(run, { name, bytes, userId: user.id });
      return saved;
    });
    revalidatePath('/einnahmen');
    if (result.duplicate) return { duplicate: true, accountNumber: parsed.accountNumber };
    return {
      added: result.added,
      notice: result.notice || '',
      accountNumber: parsed.accountNumber,
    };
  } catch (error) {
    if (isNavigationError(error)) throw error;
    return { error: 'Der Kontoauszug konnte nicht gespeichert werden.' };
  }
}
