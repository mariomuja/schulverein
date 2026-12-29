'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import { importStatement, updateStatementNumber } from '../app/(board)/einnahmen/actions';
import ApplicationFold from './ApplicationFold';
import Dialog from './Dialog';
import { FilePreview } from './StoredFiles';
import { useClientMounted } from './useClientMounted';
import { alreadyImportedMessage } from '../lib/ledger-import.mjs';
import {
  defaultBerichtYears,
  isRetiredLedgerDate,
  offeredLedgerYears,
  unionBerichtYears,
  yearsWithLedgerBookings,
} from '../lib/finanzamt-bericht-years.mjs';
import { buildKstAnleitung, ledgerYearResultLines } from '../lib/kst-anleitung.mjs';
import { cashAuditCertificate } from '../lib/kassenpruefung.mjs';
import { buildKassenpruefungPdf } from '../lib/kassenpruefung-pdf.js';
import { donationReceipt } from '../lib/spenden-bescheinigung.mjs';
import { buildSpendenbescheinigungPdf } from '../lib/spenden-bescheinigung-pdf.js';
import {
  statementCatalog,
  statementFileFor,
  statementYearFromName,
} from '../lib/statement-account.mjs';
import {
  closedSparkontoAccount,
  closedSparkontoNotice,
  compareLedgerAccounts,
  initialLedgerAccount,
  ledgerAccountLabel,
  ledgerAmountLabel,
  ledgerBalanceDateLabel,
  ledgerDateLabel,
  ledgerMatches,
  ledgerPurposeLabel,
  ledgerSummaries,
  ledgerSummaryLinesForYear,
  selectedLedgerAccount,
  sortLedgerEntries,
  statementNumberLabel,
} from '../lib/ledger-view.mjs';

const dateWidth = 84;
const statementWidth = 64;
const amountWidth = 100;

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

function StatementNumberInput({ entry, stored, onSave }) {
  const [value, setValue] = useState(stored);
  const label = `Auszug Nr ${ledgerDateLabel(entry.bookedOn)} ${ledgerPurposeLabel(entry.purpose)}`;
  return (
    <input
      aria-label={label}
      className="ledger-statement-input"
      value={value}
      inputMode="text"
      autoComplete="off"
      spellCheck={false}
      style={{
        fontSize: '0.8125rem',
        border: 'none',
        outline: 'none',
        boxShadow: 'none',
        backgroundColor: 'transparent',
        padding: 0,
      }}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => {
        const next = value.trim();
        if (next === stored) return;
        if (next && !/^\d{1,3}\/\d{4}$/.test(next)) {
          onSave(entry.id, next, false);
          return;
        }
        onSave(entry.id, next, true);
      }}
    />
  );
}

function StatementNumberField({ entry, canWrite, onSave, file, onOpen }) {
  const stored = statementNumberLabel(entry.statementNumber);
  if (file) {
    return (
      <button
        type="button"
        className="btn btn-link p-0 text-decoration-none"
        style={{ fontSize: 'inherit', lineHeight: 'inherit', textDecoration: 'none' }}
        aria-label={`Auszug ${stored} anzeigen`}
        onClick={() => onOpen(file)}
      >
        {stored}
      </button>
    );
  }
  if (!canWrite) return stored;
  return (
    <StatementNumberInput
      key={`${entry.id}:${stored}`}
      entry={entry}
      stored={stored}
      onSave={onSave}
    />
  );
}

function StatementCatalogList({ items, grouped, onOpen }) {
  if (items.length === 0) {
    return <p className="text-secondary mb-0">Keine Kontoauszüge.</p>;
  }
  const openStatement = (item) =>
    item.file ? (
      <button
        key={item.label}
        type="button"
        className="btn btn-link p-0 text-decoration-none text-start"
        style={{ fontSize: 'inherit', lineHeight: 'inherit', minHeight: '44px' }}
        aria-label={`Kontoauszug ${item.label} anzeigen`}
        onClick={() => onOpen(item.file)}
      >
        {item.label}
      </button>
    ) : (
      <span key={item.label} className="d-block py-2">
        {item.label}
      </span>
    );
  if (!grouped) return <div className="d-flex flex-column">{items.map(openStatement)}</div>;
  const groups = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (!last || last.year !== item.year) groups.push({ year: item.year, items: [item] });
    else last.items.push(item);
  }
  return (
    <div>
      {groups.map((group) => (
        <div key={group.year} className="mb-2">
          <p className="mb-1 fw-semibold">{group.year}</p>
          <div className="d-flex flex-column">{group.items.map(openStatement)}</div>
        </div>
      ))}
    </div>
  );
}

function LedgerTable({ title, rows, sort, onSort, canWrite, onStatement, files, onOpenStatement }) {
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
          <col style={{ width: statementWidth }} />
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
              label="Auszug Nr"
              column="statement"
              sort={sort}
              onSort={onSort}
              edge="statement"
              width={statementWidth}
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
              <td colSpan={4} className="text-secondary">
                Keine passenden Buchungen.
              </td>
            </tr>
          ) : (
            sorted.map((entry) => (
              <tr key={entry.id}>
                <td className="text-nowrap ledger-date">{ledgerDateLabel(entry.bookedOn)}</td>
                <td className="text-nowrap ledger-statement">
                  <StatementNumberField
                    entry={entry}
                    canWrite={canWrite}
                    onSave={onStatement}
                    file={statementFileFor(files, entry.accountNumber, entry.statementNumber)}
                    onOpen={onOpenStatement}
                  />
                </td>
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
  closings = null,
  initialNotice = '',
  selectedAccount = '',
  canWrite = false,
  reportHint = '',
  applicationYears = [],
  statementNotices = [],
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const titleId = useId();
  const mounted = useClientMounted();
  const accounts = [...new Set(entries.map((entry) => entry.accountNumber).filter(Boolean))].sort(
    compareLedgerAccounts
  );
  const accountKey = accounts.join('\n');
  const reportYears = useMemo(
    () => offeredLedgerYears(unionBerichtYears(yearsWithLedgerBookings(entries), applicationYears)),
    [entries, applicationYears]
  );
  const [account, setAccount] = useState(() => selectedLedgerAccount(accounts, selectedAccount));
  const [query, setQuery] = useState('');
  const [incomeSort, setIncomeSort] = useState({ key: 'date', dir: 'desc' });
  const [expenseSort, setExpenseSort] = useState({ key: 'date', dir: 'desc' });
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState(initialNotice);
  const [pending, setPending] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportPending, setReportPending] = useState(false);
  const [reportError, setReportError] = useState('');
  const [selectedYears, setSelectedYears] = useState(() => defaultBerichtYears(reportYears));
  const [kstOpen, setKstOpen] = useState(false);
  const [kstYears, setKstYears] = useState(() => defaultBerichtYears(reportYears));
  const [kstShown, setKstShown] = useState(false);
  const kstGuide = useMemo(
    () => (kstShown ? buildKstAnleitung(entries, kstYears) : null),
    [kstShown, entries, kstYears]
  );
  const [donationOpen, setDonationOpen] = useState(false);
  const [donationError, setDonationError] = useState('');
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [auditClarification, setAuditClarification] = useState('');
  const [ledgerYear, setLedgerYear] = useState('');
  const [statementPreview, setStatementPreview] = useState(null);
  const ledgerYears = useMemo(
    () =>
      offeredLedgerYears(
        unionBerichtYears(
          yearsWithLedgerBookings(entries),
          (Array.isArray(files) ? files : []).map((file) => statementYearFromName(file?.name))
        )
      ),
    [entries, files]
  );
  const activeLedgerYear = ledgerYears.includes(ledgerYear) ? ledgerYear : '';
  const listedStatements = useMemo(() => {
    const catalog = statementCatalog({ files, closings, entries, accountNumber: account });
    if (!activeLedgerYear) return catalog;
    return catalog.filter((item) => item.year === Number(activeLedgerYear));
  }, [files, closings, entries, account, activeLedgerYear]);
  const shownSummaries = useMemo(
    () =>
      Array.isArray(closings)
        ? ledgerSummaryLinesForYear(closings, activeLedgerYear, entries)
        : summaries,
    [closings, activeLedgerYear, entries, summaries]
  );
  const yearResultLines = useMemo(
    () => (activeLedgerYear ? ledgerYearResultLines(entries, activeLedgerYear) : []),
    [entries, activeLedgerYear]
  );

  function openReportDialog() {
    setKstOpen(false);
    setDonationOpen(false);
    setAuditOpen(false);
    setSelectedYears(defaultBerichtYears(reportYears));
    setReportError('');
    setReportPending(false);
    setReportOpen(true);
  }

  function openKstDialog() {
    setReportOpen(false);
    setDonationOpen(false);
    setAuditOpen(false);
    setKstYears(defaultBerichtYears(reportYears));
    setKstShown(false);
    setKstOpen(true);
  }

  function openDonationDialog() {
    setReportOpen(false);
    setKstOpen(false);
    setAuditOpen(false);
    setDonationError('');
    setDonationOpen(true);
  }

  function openAuditDialog() {
    setReportOpen(false);
    setKstOpen(false);
    setDonationOpen(false);
    setAuditError('');
    setAuditClarification('');
    setAuditOpen(true);
  }

  async function submitDonation(formData) {
    const result = donationReceipt(Object.fromEntries(formData.entries()));
    if (result.error) {
      setDonationError(result.error);
      return;
    }
    try {
      const bytes = await buildSpendenbescheinigungPdf(result.receipt);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Spendenbescheinigung.pdf';
      link.click();
      URL.revokeObjectURL(url);
      setDonationError('');
    } catch {
      setDonationError('Die Bescheinigung konnte nicht erstellt werden.');
    }
  }

  async function submitAudit(formData) {
    const result = cashAuditCertificate(Object.fromEntries(formData.entries()));
    if (result.error) {
      setAuditError(result.error);
      return;
    }
    try {
      const bytes = await buildKassenpruefungPdf(result.certificate);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Kassenprüfung.pdf';
      link.click();
      URL.revokeObjectURL(url);
      setAuditError('');
    } catch {
      setAuditError('Die Bescheinigung konnte nicht erstellt werden.');
    }
  }

  function closeKstDialog() {
    setKstOpen(false);
    setKstShown(false);
  }

  function closeReportDialog() {
    if (reportPending) return;
    setReportOpen(false);
    setReportError('');
  }

  function saveStatementNumber(id, statementNumber, valid) {
    if (!valid) {
      setMessage('Auszug Nr hat die Form 1/2025.');
      return;
    }
    setMessage('');
    updateStatementNumber(id, statementNumber)
      .then((result) => {
        if (result?.error) setMessage(result.error);
        else router.refresh();
      })
      .catch(() => setMessage('Die Auszug Nr konnte nicht gespeichert werden.'));
  }

  async function downloadBericht(event) {
    event.preventDefault();
    if (selectedYears.length === 0 || reportPending) return;
    setReportPending(true);
    setReportError('');
    try {
      const params = new URLSearchParams();
      for (const year of selectedYears) params.append('jahre', String(year));
      const response = await fetch(`/einnahmen/bericht?${params}`, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/pdf' },
      });
      const type = String(response.headers.get('content-type') || '').toLowerCase();
      if (!response.ok || !type.includes('pdf')) {
        throw new Error(
          response.url.includes('bericht-jahre')
            ? 'Bitte mindestens ein Jahr mit Kontobuchungen oder Förderanträgen wählen.'
            : 'Der Bericht konnte nicht erzeugt werden. Bitte erneut versuchen.'
        );
      }
      const blob = await response.blob();
      const disposition = response.headers.get('content-disposition') || '';
      const match = /filename="([^"]+)"/i.exec(disposition);
      const filename = match?.[1] || `Freistellung-Bericht-${selectedYears.join('-')}.pdf`;
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      setReportOpen(false);
      setReportError('');
      setMessage('Finanzamt-Bericht wurde heruntergeladen.');
    } catch (error) {
      setReportError(
        error instanceof Error && error.message
          ? error.message
          : 'Der Bericht konnte nicht heruntergeladen werden.'
      );
    } finally {
      setReportPending(false);
    }
  }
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
  const visible = entries.filter((entry) => {
    if (isRetiredLedgerDate(entry.bookedOn)) return false;
    if (entry.accountNumber !== account || !ledgerMatches(entry, query)) return false;
    if (!activeLedgerYear) return true;
    return String(entry.bookedOn || '').startsWith(`${activeLedgerYear}-`);
  });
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
      if (
        !result?.duplicate &&
        !result?.error &&
        Array.isArray(result?.skippedPages) &&
        result.skippedPages.length > 0
      ) {
        const pages = result.skippedPages.join(', ');
        setMessage(
          result?.added
            ? `${result.added === 1 ? '1 Buchung ergänzt' : `${result.added} Buchungen ergänzt`}. Seite ${pages} konnte nicht gelesen werden.`
            : `Seite ${pages} konnte nicht gelesen werden.`
        );
      }
      router.refresh();
    } catch {
      setMessage('Der Kontoauszug konnte nicht gespeichert werden.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="d-flex flex-column gap-2 mb-3">
        <div className="d-flex flex-row align-items-stretch gap-2">
          {canWrite ? (
            <label
              className={`btn btn-outline-primary d-inline-flex align-items-center justify-content-center px-2 mb-0 flex-fill${pending ? ' disabled' : ''}`}
              style={{ fontSize: '0.875rem', minHeight: '44px' }}
              aria-disabled={pending}
              aria-busy={pending}
            >
              {pending ? (
                <>
                  <span
                    className="spinner-border spinner-border-sm me-2"
                    role="status"
                    aria-hidden="true"
                  />
                  Kontoauszug wird gelesen …
                </>
              ) : (
                'Kontoauszug importieren'
              )}
              <input
                className="visually-hidden"
                type="file"
                accept="application/pdf,.pdf"
                disabled={pending}
                onChange={onFile}
              />
            </label>
          ) : null}
          <button
            type="button"
            className="btn btn-outline-primary d-inline-flex align-items-center justify-content-center gap-2 px-2 flex-fill"
            style={{ fontSize: '0.875rem', minHeight: '44px' }}
            onClick={openReportDialog}
            disabled={reportYears.length === 0}
          >
            <i className="bi bi-download" aria-hidden="true" />
            Bericht herunterladen
          </button>
        </div>
        <button
          type="button"
          className="btn btn-outline-primary w-100"
          style={{ fontSize: '0.875rem', minHeight: '44px' }}
          onClick={openKstDialog}
          disabled={reportYears.length === 0}
        >
          Anleitung für die Körperschaftssteuererklärung
        </button>
        <button
          type="button"
          className="btn btn-outline-primary w-100"
          style={{ fontSize: '0.875rem', minHeight: '44px' }}
          onClick={openDonationDialog}
        >
          Spendenbescheinigung
        </button>
        <button
          type="button"
          className="btn btn-outline-primary w-100"
          style={{ fontSize: '0.875rem', minHeight: '44px' }}
          onClick={openAuditDialog}
        >
          Bescheinigung über die Kassenprüfung
        </button>
      </div>
      {ledgerYears.length > 0 ? (
        <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Jahr">
          <button
            type="button"
            className={`btn btn-sm ${activeLedgerYear === '' ? 'btn-secondary' : 'btn-outline-secondary'}`}
            aria-pressed={activeLedgerYear === ''}
            onClick={() => setLedgerYear('')}
          >
            Alle
          </button>
          {ledgerYears.map((value) => (
            <button
              key={value}
              type="button"
              className={`btn btn-sm ${activeLedgerYear === value ? 'btn-secondary' : 'btn-outline-secondary'}`}
              aria-pressed={activeLedgerYear === value}
              onClick={() => setLedgerYear(value)}
            >
              {value}
            </button>
          ))}
        </div>
      ) : null}
      {reportHint || reportYears.length === 0 ? (
        <div className="alert alert-warning" role="status">
          {reportYears.length === 0
            ? 'Für den Finanzamt-Bericht fehlen Kontobuchungen und Förderanträge.'
            : reportHint}
        </div>
      ) : null}
      <div className="mb-3">
        {shownSummaries.map((line) => {
          const splitAt = line.lastIndexOf(' (');
          const head = splitAt >= 0 ? line.slice(0, splitAt) : line;
          const tail = splitAt >= 0 ? line.slice(splitAt + 1) : '';
          return (
            <p className="mb-1" key={line} style={{ fontSize: '0.8125rem' }}>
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
        {yearResultLines.length > 0 ? (
          <div className="mt-2">
            {yearResultLines.map((line) => (
              <p className="mb-1" key={line} style={{ fontSize: '0.8125rem' }}>
                {line}
              </p>
            ))}
          </div>
        ) : null}
      </div>
      <div className="mb-3">
        <label className="visually-hidden" htmlFor="ledger-account">
          Konto
        </label>
        <select
          id="ledger-account"
          className="form-select"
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
        <div className="mt-2">
          <ApplicationFold title="Kontoauszüge">
            <StatementCatalogList
              items={listedStatements}
              grouped={!activeLedgerYear}
              onOpen={setStatementPreview}
            />
          </ApplicationFold>
        </div>
        {account === closedSparkontoAccount ? (
          <div className="alert alert-warning mt-2 mb-0" role="status">
            {closedSparkontoNotice}
          </div>
        ) : null}
        {statementNotices
          .filter((notice) => notice.accountNumber === account)
          .map((notice) => (
            <div className="alert alert-warning mt-2 mb-0" role="status" key={notice.text}>
              <div>{notice.text}</div>
              {Array.isArray(notice.statements) && notice.statements.length > 0 ? (
                <div className="mt-2">
                  {notice.statements.map((row, index) => {
                    const openingDate = ledgerBalanceDateLabel(row.openingOn);
                    const closingDate = ledgerBalanceDateLabel(row.closingOn);
                    const opening = ledgerAmountLabel(row.openingCents);
                    const closing = ledgerAmountLabel(row.closingCents);
                    return (
                      <div
                        className="mt-2"
                        key={`${row.statementNumber}-${row.openingOn}-${row.closingOn}`}
                      >
                        <div>Auszug {row.statementNumber || 'ohne Nummer'}</div>
                        <div>
                          Anfang {index > 0 ? <strong>{opening}</strong> : opening}
                          {openingDate ? ` (${openingDate})` : ''}
                        </div>
                        <div>
                          Ende{' '}
                          {index < notice.statements.length - 1 ? (
                            <strong>{closing}</strong>
                          ) : (
                            closing
                          )}
                          {closingDate ? ` (${closingDate})` : ''}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ))}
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
          placeholder="Datum, Auszug Nr, Zweck, Betrag"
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
        canWrite={canWrite}
        onStatement={saveStatementNumber}
        files={files}
        onOpenStatement={setStatementPreview}
      />
      <LedgerTable
        title="Ausgaben"
        rows={expenses}
        sort={expenseSort}
        onSort={(column) => setExpenseSort((current) => toggleSort(current, column))}
        canWrite={canWrite}
        onStatement={saveStatementNumber}
        files={files}
        onOpenStatement={setStatementPreview}
      />
      {statementPreview ? (
        <FilePreview
          file={statementPreview}
          href={`/kontoauszug/${statementPreview.id}`}
          loupeHint="Zum Vergrößern mit der Maus über den Kontoauszug fahren."
          onClose={() => setStatementPreview(null)}
        />
      ) : null}
      {reportOpen && mounted
        ? createPortal(
            <Dialog
              onClose={closeReportDialog}
              titleId={titleId}
              className="modal-dialog"
              dismissable={!reportPending}
              closeOnEscape={!reportPending}
            >
              <form className="modal-content" onSubmit={downloadBericht}>
                <div className="modal-header">
                  <h2 className="modal-title h5" id={titleId}>
                    Finanzamt-Bericht
                  </h2>
                  <button
                    className="btn-close"
                    type="button"
                    aria-label="Schließen"
                    onClick={closeReportDialog}
                    disabled={reportPending}
                  />
                </div>
                <div className="modal-body">
                  <p className="mb-2">
                    Der PDF-Bericht begleitet die KSt-Erklärung: Rechtsgrundlagen absatzweise
                    (AO/KStG/GewStG), EÜR nach den Vereinskonten und Tätigkeitsbericht aus
                    genehmigten Förderanträgen.
                  </p>
                  {reportError ? (
                    <div className="alert alert-warning" role="alert">
                      {reportError}
                    </div>
                  ) : null}
                  {reportYears.length === 0 ? (
                    <p className="text-secondary mb-0">
                      Keine Jahre mit Buchungen oder Förderanträgen vorhanden.
                    </p>
                  ) : (
                    <fieldset className="mb-0" disabled={reportPending}>
                      <legend className="form-label fs-6">Berichtsjahre</legend>
                      <div className="d-flex flex-column gap-2">
                        {reportYears.map((year) => {
                          const id = `bericht-jahr-${year}`;
                          const checked = selectedYears.includes(year);
                          return (
                            <div className="form-check" key={year}>
                              <input
                                className="form-check-input"
                                type="checkbox"
                                id={id}
                                name="jahre"
                                value={year}
                                checked={checked}
                                onChange={() => {
                                  setSelectedYears((current) =>
                                    current.includes(year)
                                      ? current.filter((item) => item !== year)
                                      : [...current, year].sort((left, right) => right - left)
                                  );
                                }}
                              />
                              <label className="form-check-label" htmlFor={id}>
                                {year}
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    </fieldset>
                  )}
                </div>
                <div className="modal-footer">
                  <button
                    className="btn btn-primary"
                    type="submit"
                    style={{ fontSize: '0.875rem', minHeight: '44px' }}
                    disabled={selectedYears.length === 0 || reportPending}
                  >
                    {reportPending ? 'PDF wird erstellt …' : 'PDF herunterladen'}
                  </button>
                </div>
              </form>
            </Dialog>,
            document.body
          )
        : null}
      {kstOpen && mounted
        ? createPortal(
            <Dialog
              onClose={closeKstDialog}
              titleId={titleId}
              className="modal-dialog modal-dialog-scrollable"
            >
              <div className="modal-content">
                <div className="modal-header">
                  <h2 className="modal-title h5" id={titleId}>
                    Körperschaftsteuererklärung
                  </h2>
                  <button
                    className="btn-close"
                    type="button"
                    aria-label="Schließen"
                    onClick={closeKstDialog}
                  />
                </div>
                <div className="modal-body">
                  {kstGuide ? (
                    <>
                      <p className="mb-3">{kstGuide.intro}</p>
                      {kstGuide.fields.map((field) => (
                        <div className="border-bottom py-2" key={field.id}>
                          <p className="mb-1 fw-semibold">
                            {field.form}, Zeile {field.zeile}
                          </p>
                          <p className="mb-1">{field.label}</p>
                          <p className="mb-0">{field.value}</p>
                        </div>
                      ))}
                    </>
                  ) : (
                    <>
                      <p className="mb-2">
                        Jahre wie beim Bericht wählen. Die Anleitung nennt die Felder von KSt 1 und
                        Anlage Gem und die Beträge aus den Buchungen dieser Jahre.
                      </p>
                      <fieldset className="mb-0">
                        <legend className="form-label fs-6">Jahre</legend>
                        <div className="d-flex flex-column gap-2">
                          {reportYears.map((year) => {
                            const id = `kst-jahr-${year}`;
                            const checked = kstYears.includes(year);
                            return (
                              <div className="form-check" key={year}>
                                <input
                                  className="form-check-input"
                                  type="checkbox"
                                  id={id}
                                  value={year}
                                  checked={checked}
                                  onChange={() => {
                                    setKstYears((current) =>
                                      current.includes(year)
                                        ? current.filter((item) => item !== year)
                                        : [...current, year].sort((left, right) => right - left)
                                    );
                                  }}
                                />
                                <label className="form-check-label" htmlFor={id}>
                                  {year}
                                </label>
                              </div>
                            );
                          })}
                        </div>
                      </fieldset>
                    </>
                  )}
                </div>
                <div className="modal-footer">
                  {kstGuide ? (
                    <button
                      className="btn btn-outline-primary"
                      type="button"
                      style={{ fontSize: '0.875rem', minHeight: '44px' }}
                      onClick={() => setKstShown(false)}
                    >
                      Andere Jahre
                    </button>
                  ) : (
                    <button
                      className="btn btn-primary"
                      type="button"
                      style={{ fontSize: '0.875rem', minHeight: '44px' }}
                      disabled={kstYears.length === 0}
                      onClick={() => setKstShown(true)}
                    >
                      Anleitung anzeigen
                    </button>
                  )}
                </div>
              </div>
            </Dialog>,
            document.body
          )
        : null}
      {donationOpen && mounted
        ? createPortal(
            <Dialog
              onClose={() => setDonationOpen(false)}
              titleId={titleId}
              className="modal-dialog modal-dialog-scrollable"
            >
              <form
                className="modal-content"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitDonation(new FormData(event.currentTarget));
                }}
              >
                <div className="modal-header">
                  <h2 className="modal-title h5" id={titleId}>
                    Spendenbescheinigung
                  </h2>
                  <button
                    className="btn-close"
                    type="button"
                    aria-label="Schließen"
                    onClick={() => setDonationOpen(false)}
                  />
                </div>
                <div className="modal-body">
                  <p className="mb-3">
                    Muster für eine Geldzuwendung nach § 50 Abs. 1 EStDV. Verein, Anschrift und
                    Steuernummer sind eingetragen. Der Verzicht auf Erstattung von Aufwendungen ist
                    mit Nein angekreuzt.
                  </p>
                  {donationError ? (
                    <div className="alert alert-warning" role="alert">
                      {donationError}
                    </div>
                  ) : null}
                  <label className="form-label" htmlFor="donation-donor">
                    Name und Anschrift des Spenders
                  </label>
                  <textarea
                    className="form-control mb-3"
                    id="donation-donor"
                    name="donor"
                    rows={4}
                    required
                    style={{ minHeight: '88px' }}
                  />
                  <label className="form-label" htmlFor="donation-date">
                    Datum der Zuwendung
                  </label>
                  <input
                    className="form-control mb-3"
                    id="donation-date"
                    name="donatedOn"
                    type="date"
                    required
                    style={{ minHeight: '44px' }}
                  />
                  <label className="form-label" htmlFor="donation-purpose">
                    Verwendungszweck
                  </label>
                  <input
                    className="form-control mb-3"
                    id="donation-purpose"
                    name="purpose"
                    type="text"
                    required
                    style={{ minHeight: '44px' }}
                  />
                  <label className="form-label" htmlFor="donation-amount">
                    Betrag
                  </label>
                  <input
                    className="form-control mb-3"
                    id="donation-amount"
                    name="amount"
                    type="text"
                    inputMode="decimal"
                    placeholder="25,00"
                    required
                    style={{ minHeight: '44px' }}
                  />
                  <label className="form-label" htmlFor="donation-exempt">
                    Datum des Freistellungsbescheids
                  </label>
                  <input
                    className="form-control mb-3"
                    id="donation-exempt"
                    name="exemptOn"
                    type="date"
                    required
                    style={{ minHeight: '44px' }}
                  />
                  <label className="form-label" htmlFor="donation-period">
                    Letzter Veranlagungszeitraum
                  </label>
                  <input
                    className="form-control"
                    id="donation-period"
                    name="period"
                    type="text"
                    placeholder="2024"
                    required
                    style={{ minHeight: '44px' }}
                  />
                </div>
                <div className="modal-footer">
                  <button
                    className="btn btn-primary w-100"
                    type="submit"
                    style={{ fontSize: '0.875rem', minHeight: '44px' }}
                  >
                    Bescheinigung herunterladen
                  </button>
                </div>
              </form>
            </Dialog>,
            document.body
          )
        : null}
      {auditOpen && mounted
        ? createPortal(
            <Dialog
              onClose={() => setAuditOpen(false)}
              titleId={titleId}
              className="modal-dialog modal-dialog-scrollable"
            >
              <form
                className="modal-content"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitAudit(new FormData(event.currentTarget));
                }}
              >
                <div className="modal-header">
                  <h2 className="modal-title h5" id={titleId}>
                    Bescheinigung über die Kassenprüfung
                  </h2>
                  <button
                    className="btn-close"
                    type="button"
                    aria-label="Schließen"
                    onClick={() => setAuditOpen(false)}
                  />
                </div>
                <div className="modal-body">
                  <p className="mb-3">
                    Bescheinigung der Kassenprüfer eines eingetragenen Vereins. Maßstab ist die
                    Rechenschaft des Vorstands. Die Prüfer unterschreiben nach dem Ausdruck.
                  </p>
                  {auditError ? (
                    <div className="alert alert-warning" role="alert">
                      {auditError}
                    </div>
                  ) : null}
                  <label className="form-label" htmlFor="audit-date">
                    Datum der Prüfung
                  </label>
                  <input
                    className="form-control mb-3"
                    id="audit-date"
                    name="examinedOn"
                    type="date"
                    required
                    style={{ minHeight: '44px' }}
                  />
                  <label className="form-label" htmlFor="audit-names">
                    Kassenprüfer
                  </label>
                  <textarea
                    className="form-control mb-3"
                    id="audit-names"
                    name="auditors"
                    rows={3}
                    required
                    placeholder="Ein Name je Zeile"
                    style={{ minHeight: '88px' }}
                  />
                  <fieldset className="mb-0">
                    <legend className="form-label">Hat die Prüfung Klärungsbedarf ergeben?</legend>
                    <div className="d-flex flex-column gap-2">
                      <div
                        className="form-check d-flex align-items-center gap-2 mb-0"
                        style={{ minHeight: '44px' }}
                      >
                        <input
                          className="form-check-input mt-0"
                          type="radio"
                          name="clarification"
                          id="audit-no"
                          value="nein"
                          checked={auditClarification === 'nein'}
                          onChange={() => setAuditClarification('nein')}
                          style={{ width: '1.25rem', height: '1.25rem' }}
                        />
                        <label className="form-check-label" htmlFor="audit-no">
                          Nein
                        </label>
                      </div>
                      <div
                        className="form-check d-flex align-items-center gap-2 mb-0"
                        style={{ minHeight: '44px' }}
                      >
                        <input
                          className="form-check-input mt-0"
                          type="radio"
                          name="clarification"
                          id="audit-yes"
                          value="ja"
                          checked={auditClarification === 'ja'}
                          onChange={() => setAuditClarification('ja')}
                          style={{ width: '1.25rem', height: '1.25rem' }}
                        />
                        <label className="form-check-label" htmlFor="audit-yes">
                          Ja
                        </label>
                      </div>
                    </div>
                  </fieldset>
                  {auditClarification === 'ja' ? (
                    <>
                      <label className="form-label mt-3" htmlFor="audit-note">
                        Erläuterung
                      </label>
                      <textarea
                        className="form-control"
                        id="audit-note"
                        name="note"
                        rows={4}
                        required
                        style={{ minHeight: '88px' }}
                      />
                    </>
                  ) : null}
                </div>
                <div className="modal-footer">
                  <button
                    className="btn btn-primary w-100"
                    type="submit"
                    style={{ fontSize: '0.875rem', minHeight: '44px' }}
                  >
                    Bescheinigung herunterladen
                  </button>
                </div>
              </form>
            </Dialog>,
            document.body
          )
        : null}
    </>
  );
}
