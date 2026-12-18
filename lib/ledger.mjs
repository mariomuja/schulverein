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

export async function listStatementBalanceRows() {
  const { rows } = await query(
    `SELECT s.account_number,
            s.statement_number,
            s.opening_cents,
            s.opening_on::text AS opening_on,
            s.closing_cents,
            s.closing_on::text AS closing_on,
            COALESCE(m.income_cents, 0) AS income_cents,
            COALESCE(m.expense_cents, 0) AS expense_cents
     FROM imported_statements s
     LEFT JOIN (
       SELECT account_number,
              statement_number,
              SUM(CASE WHEN kind = 'income' THEN amount_cents ELSE 0 END)::int AS income_cents,
              SUM(CASE WHEN kind = 'expense' THEN amount_cents ELSE 0 END)::int AS expense_cents
       FROM ledger_entries
       GROUP BY account_number, statement_number
     ) m
       ON m.account_number = s.account_number
      AND m.statement_number = s.statement_number
     WHERE s.account_number <> ''
       AND s.opening_cents IS NOT NULL
       AND s.closing_cents IS NOT NULL`
  );
  return rows.map((row) => ({
    accountNumber: String(row.account_number ?? ''),
    statementNumber: String(row.statement_number ?? ''),
    openingCents: Number(row.opening_cents),
    openingOn: String(row.opening_on ?? '').slice(0, 10),
    closingCents: Number(row.closing_cents),
    closingOn: String(row.closing_on ?? '').slice(0, 10),
    incomeCents: Number(row.income_cents) || 0,
    expenseCents: Number(row.expense_cents) || 0,
  }));
}

export async function listStatementClosings() {
  const { rows } = await query(
    `SELECT account_number, statement_number, closing_cents, closing_on::text AS closing_on
     FROM imported_statements
     WHERE account_number <> ''
       AND closing_cents IS NOT NULL
       AND closing_on IS NOT NULL`
  );
  return rows.map((row) => ({
    accountNumber: String(row.account_number ?? ''),
    statementNumber: String(row.statement_number ?? ''),
    closingCents:
      row.closing_cents == null || row.closing_cents === '' ? null : Number(row.closing_cents),
    closingOn: String(row.closing_on ?? '').slice(0, 10),
  }));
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
