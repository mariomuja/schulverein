import { redirect } from 'next/navigation';
import LedgerPanel from '../../../components/LedgerPanel';
import { canReadLedger, canWriteLedger, openBoardPath } from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import {
  listLedgerEntries,
  listStatementBalanceRows,
  listStatementFiles,
  readLedgerAccountBalances,
} from '../../../lib/ledger.mjs';
import { listApprovedApplicationYears } from '../../../lib/finanzamt-bericht.mjs';
import { statementBalanceNotices } from '../../../lib/statement-gaps.mjs';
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
  const [entries, files, balances, applicationYears, balanceRows] = await Promise.all([
    listLedgerEntries(),
    listStatementFiles(),
    readLedgerAccountBalances(),
    listApprovedApplicationYears(),
    listStatementBalanceRows(),
  ]);
  const summaries = ledgerSummaryLines(balances);
  const notice = ledgerBalanceNotice(params?.saldoApp, params?.saldoAuszug);
  const requestedAccount = Array.isArray(params?.konto) ? params.konto[0] : params?.konto;
  const hint = Array.isArray(params?.hinweis) ? params.hinweis[0] : params?.hinweis;
  const reportHint =
    hint === 'bericht-jahre'
      ? 'Bitte mindestens ein Jahr mit Kontobuchungen oder Förderanträgen wählen.'
      : '';
  return (
    <LedgerPanel
      entries={entries}
      files={files}
      summaries={summaries}
      initialNotice={notice}
      selectedAccount={requestedAccount ?? ''}
      canWrite={canWriteLedger(user)}
      reportHint={reportHint}
      applicationYears={applicationYears}
      statementNotices={statementBalanceNotices(balanceRows)}
    />
  );
}
