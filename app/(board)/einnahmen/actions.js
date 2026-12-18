'use server';

import { revalidatePath } from 'next/cache';
import { canWriteLedger } from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import { query, withTransaction } from '../../../lib/db';
import { isNavigationError } from '../../../lib/failure';
import { saveStatementParts } from '../../../lib/ledger-import.mjs';
import { statementNumberLabel } from '../../../lib/ledger-view.mjs';
import { fileMatchesSignature, maxStatementFiles } from '../../../lib/receipts';
import { partsFromStatement, readStatementPdf } from '../../../lib/statement.mjs';

const maxBytes = 8 * 1024 * 1024;

function statementFileFacts(parts) {
  const accounts = [
    ...new Set(parts.map((part) => String(part.accountNumber ?? '')).filter(Boolean)),
  ];
  const years = [
    ...new Set(
      parts
        .map((part) => String(part.statementNumber ?? '').split('/')[1] ?? '')
        .filter((year) => /^\d{4}$/.test(year))
    ),
  ];
  return { accounts: accounts.join(' '), years: years.join(' ') };
}

async function storeStatementPdf(run, { name, bytes, userId, accounts, years }) {
  const accountNumbers = String(accounts ?? '');
  const statementYears = String(years ?? '');
  const existing = await run(`SELECT id FROM statement_files WHERE file_name = $1 LIMIT 1`, [name]);
  if ((existing.rows ?? []).length > 0) {
    await run(
      `UPDATE statement_files SET account_numbers = $2, statement_years = $3 WHERE file_name = $1`,
      [name, accountNumbers, statementYears]
    );
    return;
  }
  const count = await run(`SELECT count(*)::int AS n FROM statement_files`);
  if (Number(count.rows?.[0]?.n) >= maxStatementFiles) return;
  await run(
    `INSERT INTO statement_files (file_name, content_type, content, uploaded_by, account_numbers, statement_years)
     VALUES ($1, 'application/pdf', $2, $3, $4, $5)`,
    [name, bytes, userId ?? null, accountNumbers, statementYears]
  );
}

export async function updateStatementNumber(entryId, statementNumber) {
  const user = await boardUser();
  if (!user || !canWriteLedger(user)) return { error: 'Dafür fehlt die Berechtigung.' };
  const id = Number(entryId);
  if (!Number.isInteger(id) || id <= 0) return { error: 'Die Buchung wurde nicht gefunden.' };
  const number = statementNumberLabel(statementNumber);
  if (number && !/^\d{1,3}\/\d{4}$/.test(number))
    return { error: 'Auszug Nr hat die Form 1/2025.' };
  const updated = await query(`UPDATE ledger_entries SET statement_number = $1 WHERE id = $2`, [
    number,
    id,
  ]);
  if ((updated.rowCount ?? 0) === 0) return { error: 'Die Buchung wurde nicht gefunden.' };
  revalidatePath('/einnahmen');
  return { ok: true };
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
  const parts = partsFromStatement(read, name);
  if (!parts.length)
    return { error: 'Die Datei entspricht nicht dem Format der bisherigen Kontoauszüge.' };
  const facts = statementFileFacts(parts);
  try {
    const result = await withTransaction(async (run) => {
      const saved = await saveStatementParts(run, parts);
      await storeStatementPdf(run, {
        name,
        bytes,
        userId: user.id,
        accounts: facts.accounts,
        years: facts.years,
      });
      return saved;
    });
    revalidatePath('/einnahmen');
    if (result.duplicate) return { duplicate: true, accountNumber: result.accountNumber };
    return {
      added: result.added,
      notice: result.notice || '',
      accountNumber: result.accountNumber,
      skippedPages: read.skippedPages ?? [],
    };
  } catch (error) {
    if (isNavigationError(error)) throw error;
    return { error: 'Der Kontoauszug konnte nicht gespeichert werden.' };
  }
}
