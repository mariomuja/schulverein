import {
  ledgerBalanceAfterImport,
  ledgerBalanceNotice,
  openingLedgerBalanceCents,
  statementNumberLabel,
} from './ledger-view.mjs';

export const alreadyImportedMessage = 'Dieser Kontoauszug wurde bereits importiert.';

export function planStatementImport({ known = false, matched = new Set(), entries = [] }) {
  const rows = Array.isArray(entries) ? entries : [];
  if (known) return { duplicate: true, entries: [] };
  const fresh = rows.filter((entry) => !matched.has(entry.entryKey));
  if (rows.length > 0 && fresh.length === 0) return { duplicate: true, entries: [] };
  return { duplicate: false, entries: fresh };
}

function datedCents(cents, on) {
  const amount = Number(cents);
  const date = String(on ?? '').slice(0, 10);
  if (!Number.isInteger(amount) || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    return { cents: null, on: null };
  return { cents: amount, on: date };
}

async function rememberImportedStatement(run, parsed) {
  const statementKey = String(parsed?.statementKey ?? '');
  if (!statementKey) return;
  const opening = datedCents(parsed?.openingBalanceCents, parsed?.openingBalanceOn);
  const closing = datedCents(parsed?.closingBalanceCents, parsed?.closingBalanceOn);
  await run(
    `INSERT INTO imported_statements (
       statement_key, account_number, statement_number,
       opening_cents, opening_on, closing_cents, closing_on
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (statement_key) DO UPDATE
     SET account_number = CASE
           WHEN EXCLUDED.account_number <> '' THEN EXCLUDED.account_number
           ELSE imported_statements.account_number
         END,
         statement_number = CASE
           WHEN EXCLUDED.statement_number <> '' THEN EXCLUDED.statement_number
           ELSE imported_statements.statement_number
         END,
         opening_cents = COALESCE(EXCLUDED.opening_cents, imported_statements.opening_cents),
         opening_on = COALESCE(EXCLUDED.opening_on, imported_statements.opening_on),
         closing_cents = COALESCE(EXCLUDED.closing_cents, imported_statements.closing_cents),
         closing_on = COALESCE(EXCLUDED.closing_on, imported_statements.closing_on)`,
    [
      statementKey,
      String(parsed?.accountNumber ?? ''),
      statementNumberLabel(parsed?.statementNumber),
      opening.cents,
      opening.on,
      closing.cents,
      closing.on,
    ]
  );
}

async function rememberStatementBalance(run, parsed) {
  const account = String(parsed?.accountNumber ?? '');
  const cents = Number(parsed?.closingBalanceCents);
  const on = String(parsed?.closingBalanceOn ?? '').slice(0, 10);
  if (!/^\d{6,12}$/.test(account) || !Number.isFinite(cents) || !/^\d{4}-\d{2}-\d{2}$/.test(on))
    return;
  await run(
    `INSERT INTO ledger_account_balances (account_number, balance_cents, balance_on)
     VALUES ($1, $2, $3)
     ON CONFLICT (account_number) DO UPDATE
     SET balance_cents = EXCLUDED.balance_cents, balance_on = EXCLUDED.balance_on
     WHERE ledger_account_balances.balance_on < EXCLUDED.balance_on`,
    [account, cents, on]
  );
}

export async function saveStatementParts(run, parts) {
  const list = Array.isArray(parts) ? parts : [];
  let added = 0;
  let duplicates = 0;
  let notice = '';
  const accounts = [];
  let balance = null;
  for (const part of list) {
    const saved = await saveParsedLedger(run, part);
    added += saved.added || 0;
    if (saved.duplicate) duplicates += 1;
    if (!notice && saved.notice) notice = saved.notice;
    if (part?.accountNumber) accounts.push(String(part.accountNumber));
    if (saved.appBalanceCents != null) balance = saved;
  }
  return {
    added,
    duplicate: list.length > 0 && added === 0 && duplicates === list.length,
    notice,
    accountNumber: accounts[0] || '',
    accounts: [...new Set(accounts)],
    appBalanceCents: balance?.appBalanceCents,
    statementBalanceCents: balance?.statementBalanceCents,
  };
}

export async function rememberStatementNumbers(run, entries) {
  let updated = 0;
  for (const entry of entries ?? []) {
    const number = statementNumberLabel(entry?.statementNumber);
    const key = String(entry?.entryKey ?? '');
    if (!/^\d{1,3}\/\d{4}$/.test(number) || !key) continue;
    const result = await run(
      `UPDATE ledger_entries SET statement_number = $1
       WHERE entry_key = $2 AND statement_number IS DISTINCT FROM $1`,
      [number, key]
    );
    updated += result.rowCount ?? 0;
  }
  return updated;
}

export async function saveParsedLedger(run, parsed) {
  const entries = parsed?.entries ?? [];
  if (!parsed?.ok || entries.length === 0) return { added: 0, duplicate: false };
  await rememberStatementBalance(run, parsed);
  const statementKey = String(parsed.statementKey ?? '');
  let known = false;
  let matched = new Set();
  if (statementKey) {
    const found = await run(
      `SELECT statement_key FROM imported_statements WHERE statement_key = $1`,
      [statementKey]
    );
    known = (found.rows ?? []).length > 0;
  }
  if (!known) {
    const keys = entries.map((entry) => entry.entryKey).filter(Boolean);
    if (keys.length > 0) {
      const found = await run(
        `SELECT entry_key FROM ledger_entries WHERE entry_key = ANY($1::text[])`,
        [keys]
      );
      matched = new Set((found.rows ?? []).map((row) => row.entry_key));
    }
  }
  const plan = planStatementImport({ known, matched, entries });
  if (plan.duplicate) {
    await rememberImportedStatement(run, parsed);
    return { added: 0, duplicate: true };
  }
  let added = 0;
  const inserted = [];
  for (const entry of plan.entries) {
    const result = await run(
      `INSERT INTO ledger_entries (kind, booked_on, purpose, amount_cents, entry_key, account_number, statement_number)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (entry_key) DO NOTHING`,
      [
        entry.kind,
        entry.bookedOn,
        entry.purpose,
        entry.amountCents,
        entry.entryKey,
        String(parsed.accountNumber ?? ''),
        statementNumberLabel(entry.statementNumber || parsed.statementNumber || ''),
      ]
    );
    if ((result.rowCount ?? 0) > 0) {
      added += result.rowCount;
      inserted.push(entry);
    }
  }
  const delta = ledgerBalanceAfterImport(0, inserted);
  const statementBalance = Number(parsed.closingBalanceCents);
  let previous = openingLedgerBalanceCents;
  if (delta !== 0 || Number.isFinite(statementBalance)) {
    const balanceRow = await run(`SELECT ledger_balance_cents FROM settings WHERE id = 1`);
    const stored = Number(balanceRow.rows?.[0]?.ledger_balance_cents);
    if (Number.isFinite(stored)) previous = stored;
  }
  const appBalance = previous + delta;
  if (delta !== 0) {
    await run(`UPDATE settings SET ledger_balance_cents = ledger_balance_cents + $1 WHERE id = 1`, [
      delta,
    ]);
  }
  const notice = ledgerBalanceNotice(appBalance, statementBalance);
  await rememberImportedStatement(run, parsed);
  return {
    added,
    duplicate: false,
    notice,
    appBalanceCents: appBalance,
    statementBalanceCents: Number.isFinite(statementBalance) ? statementBalance : null,
  };
}
