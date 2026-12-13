import {
  ledgerBalanceAfterImport,
  ledgerBalanceNotice,
  openingLedgerBalanceCents,
} from './ledger-view.mjs';

export const alreadyImportedMessage = 'Dieser Kontoauszug wurde bereits importiert.';

export function planStatementImport({ known = false, matched = new Set(), entries = [] }) {
  const rows = Array.isArray(entries) ? entries : [];
  if (known) return { duplicate: true, entries: [] };
  const fresh = rows.filter((entry) => !matched.has(entry.entryKey));
  if (rows.length > 0 && fresh.length === 0) return { duplicate: true, entries: [] };
  return { duplicate: false, entries: fresh };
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
    if (statementKey) {
      await run(
        `INSERT INTO imported_statements (statement_key) VALUES ($1) ON CONFLICT (statement_key) DO NOTHING`,
        [statementKey]
      );
    }
    return { added: 0, duplicate: true };
  }
  let added = 0;
  const inserted = [];
  for (const entry of plan.entries) {
    const result = await run(
      `INSERT INTO ledger_entries (kind, booked_on, purpose, amount_cents, entry_key, account_number)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (entry_key) DO NOTHING`,
      [
        entry.kind,
        entry.bookedOn,
        entry.purpose,
        entry.amountCents,
        entry.entryKey,
        String(parsed.accountNumber ?? ''),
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
  if (statementKey) {
    await run(
      `INSERT INTO imported_statements (statement_key) VALUES ($1) ON CONFLICT (statement_key) DO NOTHING`,
      [statementKey]
    );
  }
  return {
    added,
    duplicate: false,
    notice,
    appBalanceCents: appBalance,
    statementBalanceCents: Number.isFinite(statementBalance) ? statementBalance : null,
  };
}
