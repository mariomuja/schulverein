import { redirect } from 'next/navigation';
import LedgerPanel from '../../../components/LedgerPanel';
import { canReadLedger, canWriteLedger, openBoardPath } from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import {
  listApprovedApplicationsInYears,
  yearsWithLedgerBookings,
} from '../../../lib/finanzamt-bericht.mjs';
import {
  listLedgerEntries,
  listStatementFiles,
  readLedgerAccountBalances,
} from '../../../lib/ledger.mjs';
import { ledgerBalanceNotice, ledgerSummaryLines } from '../../../lib/ledger-view.mjs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const metadata = {
  title: 'Einnahmen & Ausgaben · Schulverein Gymnasium Heidberg',
};

export default async function LedgerPage({ searchParams }) {
  const user = await boardUser();
  if (!user || !canReadLedger(user)) redirect(openBoardPath(user) || '/');
  const params = await searchParams;
  const entries = await listLedgerEntries();
  const files = await listStatementFiles();
  const balances = await readLedgerAccountBalances();
  const summaries = ledgerSummaryLines(balances);
  const bookingYears = yearsWithLedgerBookings(entries);
  const applications = await listApprovedApplicationsInYears(bookingYears);
  const notice = ledgerBalanceNotice(params?.saldoApp, params?.saldoAuszug);
  const requestedAccount = Array.isArray(params?.konto) ? params.konto[0] : params?.konto;
  const hint = Array.isArray(params?.hinweis) ? params.hinweis[0] : params?.hinweis;
  const reportHint =
    hint === 'bericht-jahre'
      ? 'Bitte mindestens ein Jahr mit importierten Kontobuchungen wählen.'
      : '';
  return (
    <LedgerPanel
      entries={entries}
      files={files}
      summaries={summaries}
      balances={balances}
      applications={applications}
      initialNotice={notice}
      selectedAccount={requestedAccount ?? ''}
      canWrite={canWriteLedger(user)}
      reportHint={reportHint}
    />
  );
}
