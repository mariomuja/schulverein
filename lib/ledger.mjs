import { query } from './db.js';
import { ledgerPurposeLabel, openingLedgerBalanceCents } from './ledger-view.mjs';

export async function listStatementFiles() {
  const { rows } = await query(
    `SELECT id, file_name AS name, account_numbers, statement_years
     FROM statement_files
     ORDER BY uploaded_at, id`
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    accountNumbers: String(row.account_numbers ?? ''),
    statementYears: String(row.statement_years ?? ''),
  }));
}

export async function readLedgerBalanceCents() {
  const { rows } = await query(`SELECT ledger_balance_cents FROM settings WHERE id = 1`);
  const cents = Number(rows[0]?.ledger_balance_cents);
  return Number.isFinite(cents) ? cents : openingLedgerBalanceCents;
}

export async function readLedgerAccountBalances() {
  const { rows } = await query(
    `SELECT account_number, balance_cents, balance_on::text AS balance_on
     FROM ledger_account_balances`
  );
  const byAccount = new Map(rows.map((row) => [String(row.account_number), row]));
  const stored = (account) => byAccount.get(account);
  return {
    currentCents: Number(stored('31838740')?.balance_cents),
    currentOn: stored('31838740')?.balance_on,
    termingeld6Cents: Number(stored('3031838740')?.balance_cents),
    termingeld6On: stored('3031838740')?.balance_on,
    termingeld3Cents: Number(stored('3031838741')?.balance_cents),
    termingeld3On: stored('3031838741')?.balance_on,
  };
}

export async function listLedgerEntries() {
  const { rows } = await query(
    `SELECT id, kind, booked_on::text AS booked_on, purpose, amount_cents, account_number,
            statement_number
     FROM ledger_entries
     ORDER BY booked_on DESC, id DESC`
  );
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind === 'income' ? 'income' : 'expense',
    bookedOn: String(row.booked_on).slice(0, 10),
    purpose: ledgerPurposeLabel(row.purpose),
    amountCents: Number(row.amount_cents),
    accountNumber: String(row.account_number ?? ''),
    statementNumber: String(row.statement_number ?? ''),
  }));
}
