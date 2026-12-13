'use server';

import { revalidatePath } from 'next/cache';
import { canReadLedger } from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import { withTransaction } from '../../../lib/db';
import { isNavigationError } from '../../../lib/failure';
import { saveParsedLedger } from '../../../lib/ledger-import.mjs';
import { assignStatementAccount, readStatementPdf } from '../../../lib/statement.mjs';

const maxBytes = 8 * 1024 * 1024;

export async function importStatement(formData) {
  const user = await boardUser();
  if (!user || !canReadLedger(user)) return { error: 'Dafür fehlt die Berechtigung.' };
  const file = formData?.get?.('statement');
  if (!file || typeof file.arrayBuffer !== 'function' || !file.size) {
    return { error: 'Bitte eine PDF-Datei wählen.' };
  }
  const name = String(file.name ?? '');
  const pdfName = name.toLowerCase().endsWith('.pdf');
  if (file.type && file.type !== 'application/pdf' && !pdfName) {
    return { error: 'Bitte eine PDF-Datei wählen.' };
  }
  if (file.size > maxBytes) return { error: 'Die Datei ist zu groß.' };
  const read = await readStatementPdf(Buffer.from(await file.arrayBuffer()));
  if (!read.ok)
    return { error: 'Die Datei entspricht nicht dem Format der bisherigen Kontoauszüge.' };
  const parsed = assignStatementAccount(read, name);
  try {
    const result = await withTransaction((run) => saveParsedLedger(run, parsed));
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
