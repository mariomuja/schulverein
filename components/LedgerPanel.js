'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { importStatement } from '../app/(board)/einnahmen/actions';
import ApplicationFold from './ApplicationFold';
import StatementFiles from './StatementFiles';
import { alreadyImportedMessage } from '../lib/ledger-import.mjs';
import { statementsForAccount } from '../lib/statement-account.mjs';
import {
  initialLedgerAccount,
  ledgerAccountLabel,
  ledgerAmountLabel,
  ledgerDateLabel,
  ledgerMatches,
  ledgerPurposeLabel,
  ledgerSummaries,
  selectedLedgerAccount,
  sortLedgerEntries,
} from '../lib/ledger-view.mjs';

const dateWidth = 90;
const amountWidth = 112;

function toggleSort(sort, key) {
  if (sort.key === key) return { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: 'asc' };
}

function SortHeading({ label, column, sort, onSort, edge = '', width }) {
  const active = sort.key === column;
  const mark = active ? (sort.dir === 'asc' ? '↑' : '↓') : '↕';
  const direction = !active ? 'nicht sortiert' : sort.dir === 'asc' ? 'aufsteigend' : 'absteigend';
  const pad = edge === 'date' ? 'ps-1 pe-0' : edge === 'amount' ? 'ps-1 pe-1' : 'ps-1 pe-1';
  const align = edge === 'amount' ? 'text-end' : 'text-start';
  return (
    <th
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      scope="col"
      className="p-0"
      style={width ? { width } : undefined}
    >
      <button
        type="button"
        className={`btn btn-link text-body text-decoration-none fw-semibold w-100 ${align} ${pad}`}
        style={{ minHeight: '44px', fontSize: '0.8125rem' }}
        onClick={() => onSort(column)}
      >
        {label} <span aria-hidden="true">{mark}</span>
        <span className="visually-hidden">{direction}. Zum Sortieren tippen.</span>
      </button>
    </th>
  );
}

function LedgerTable({ title, rows, sort, onSort }) {
  const sorted = sortLedgerEntries(rows, sort.key, sort.dir);
  return (
    <section className="mb-4">
      <h2 className="h5 mt-3">{title}</h2>
      <table
        className="table table-sm table-striped bg-white mb-0 ledger-table"
        style={{ fontSize: '0.8125rem' }}
      >
        <colgroup>
          <col style={{ width: dateWidth }} />
          <col />
          <col style={{ width: amountWidth }} />
        </colgroup>
        <thead>
          <tr>
            <SortHeading
              label="Datum"
              column="date"
              sort={sort}
              onSort={onSort}
              edge="date"
              width={dateWidth}
            />
            <SortHeading
              label="Verwendungszweck"
              column="purpose"
              sort={sort}
              onSort={onSort}
              edge="purpose"
            />
            <SortHeading
              label="Betrag"
              column="amount"
              sort={sort}
              onSort={onSort}
              edge="amount"
              width={amountWidth}
            />
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={3} className="text-secondary">
                Keine passenden Buchungen.
              </td>
            </tr>
          ) : (
            sorted.map((entry) => (
              <tr key={entry.id}>
                <td className="text-nowrap ledger-date">{ledgerDateLabel(entry.bookedOn)}</td>
                <td className="text-break ledger-purpose">{ledgerPurposeLabel(entry.purpose)}</td>
                <td className="text-nowrap text-end ledger-amount">
                  {ledgerAmountLabel(entry.amountCents)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </section>
  );
}

export default function LedgerPanel({
  entries,
  files = [],
  summaries = ledgerSummaries,
  initialNotice = '',
  selectedAccount = '',
  canWrite = false,
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const accounts = [...new Set(entries.map((entry) => entry.accountNumber).filter(Boolean))].sort(
    (left, right) => left.localeCompare(right, 'de', { numeric: true })
  );
  const accountKey = accounts.join('\n');
  const [account, setAccount] = useState(() => selectedLedgerAccount(accounts, selectedAccount));
  const [query, setQuery] = useState('');
  const [incomeSort, setIncomeSort] = useState({ key: 'date', dir: 'desc' });
  const [expenseSort, setExpenseSort] = useState({ key: 'date', dir: 'desc' });
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState(initialNotice);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const list = accountKey ? accountKey.split('\n') : [];
    const requested = String(selectedAccount ?? '').trim();
    // Auswahl wird aus URL-/Kontenbestand abgeleitet; kein Render-Sync-Zweck.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAccount((current) => {
      if (requested && list.includes(requested)) return requested;
      if (current && list.includes(current)) return current;
      return initialLedgerAccount(list);
    });
  }, [accountKey, selectedAccount]);

  function rememberAccount(next) {
    setAccount(next);
    const params = new URLSearchParams(searchParams?.toString?.() ?? '');
    if (next) params.set('konto', next);
    else params.delete('konto');
    const text = params.toString();
    router.replace(text ? `/einnahmen?${text}` : '/einnahmen', { scroll: false });
  }
  const visible = entries.filter(
    (entry) => entry.accountNumber === account && ledgerMatches(entry, query)
  );
  const income = visible.filter((entry) => entry.kind === 'income');
  const expenses = visible.filter((entry) => entry.kind === 'expense');

  async function onFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPending(true);
    setMessage('Der Kontoauszug wird gelesen.');
    const data = new FormData();
    data.set('statement', file);
    try {
      const result = await importStatement(data);
      if (result?.duplicate) {
        setMessage(alreadyImportedMessage);
        setNotice('');
      } else if (result?.error) {
        setMessage(result.error);
        setNotice('');
      } else if (result?.added === 1) setMessage('1 Buchung ergänzt.');
      else if (result?.added) setMessage(`${result.added} Buchungen ergänzt.`);
      else setMessage('Keine neuen Buchungen.');
      if (!result?.duplicate && !result?.error) setNotice(result?.notice || '');
      if (result?.accountNumber) rememberAccount(result.accountNumber);
      router.refresh();
    } catch {
      setMessage('Der Kontoauszug konnte nicht gespeichert werden.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="d-flex flex-row align-items-stretch gap-2 mb-3">
        {canWrite ? (
          <label
            className="btn btn-outline-primary d-inline-flex align-items-center justify-content-center px-2 mb-0 flex-fill"
            style={{ fontSize: '0.875rem', minHeight: '44px' }}
          >
            Kontoauszug importieren
            <input
              className="visually-hidden"
              type="file"
              accept="application/pdf,.pdf"
              disabled={pending}
              onChange={onFile}
            />
          </label>
        ) : null}
        <Link
          className="btn btn-outline-primary d-inline-flex align-items-center justify-content-center gap-2 px-2 flex-fill"
          style={{ fontSize: '0.875rem', minHeight: '44px' }}
          href="/einnahmen/bericht"
        >
          <i className="bi bi-download" aria-hidden="true" />
          Bericht herunterladen
        </Link>
      </div>
      <div className="mb-3">
        {summaries.map((line) => {
          const splitAt = line.lastIndexOf(' (');
          const head = splitAt >= 0 ? line.slice(0, splitAt) : line;
          const tail = splitAt >= 0 ? line.slice(splitAt + 1) : '';
          return (
            <p className="mb-1" key={line}>
              {head}
              {tail ? (
                <>
                  <span className="d-none d-sm-inline"> </span>
                  <span className="d-block d-sm-inline">{tail}</span>
                </>
              ) : null}
            </p>
          );
        })}
      </div>
      <div className="d-flex align-items-center gap-2 mb-3">
        <label className="form-label mb-0 text-nowrap" htmlFor="ledger-account">
          Konto:
        </label>
        <select
          id="ledger-account"
          className="form-select flex-grow-1 min-w-0"
          style={{ minHeight: '44px' }}
          value={account}
          onChange={(event) => rememberAccount(event.target.value)}
        >
          {accounts.map((number) => (
            <option key={number} value={number}>
              {ledgerAccountLabel(number)}
            </option>
          ))}
        </select>
      </div>
      <div className="d-flex align-items-center gap-2 mb-3">
        <label className="form-label mb-0 text-nowrap" htmlFor="ledger-search">
          Suche
        </label>
        <input
          id="ledger-search"
          className="form-control flex-grow-1 min-w-0"
          style={{ minHeight: '44px' }}
          type="search"
          value={query}
          autoComplete="off"
          placeholder="Datum, Verwendungszweck oder Betrag"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {message ? (
        <p className="small text-secondary" role="status">
          {message}
        </p>
      ) : null}
      {notice ? (
        <div className="alert alert-warning" role="status">
          {notice}
        </div>
      ) : null}
      <LedgerTable
        title="Einnahmen"
        rows={income}
        sort={incomeSort}
        onSort={(column) => setIncomeSort((current) => toggleSort(current, column))}
      />
      <LedgerTable
        title="Ausgaben"
        rows={expenses}
        sort={expenseSort}
        onSort={(column) => setExpenseSort((current) => toggleSort(current, column))}
      />
      <ApplicationFold title="Kontoauszüge">
        <StatementFiles files={statementsForAccount(files, account)} canChange={canWrite} />
      </ApplicationFold>
    </>
  );
}
