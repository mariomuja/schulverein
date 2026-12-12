import { redirect } from "next/navigation"
import ApplicationFold from "../../../components/ApplicationFold"
import LedgerPanel from "../../../components/LedgerPanel"
import StatementFiles from "../../../components/StatementFiles"
import { canReadLedger, openBoardPath } from "../../../lib/access"
import { boardUser } from "../../../lib/auth"
import { listLedgerEntries, listStatementFiles, readLedgerBalanceCents } from "../../../lib/ledger.mjs"
import { ledgerBalanceNotice, ledgerSummaryLines } from "../../../lib/ledger-view.mjs"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export const metadata = {
  title: "Einnahmen & Ausgaben · Schulverein Gymnasium Heidberg",
}

export default async function LedgerPage({ searchParams }) {
  const user = await boardUser()
  if (!user || !canReadLedger(user)) redirect(openBoardPath(user) || "/")
  const params = await searchParams
  const entries = await listLedgerEntries()
  const files = await listStatementFiles()
  const summaries = ledgerSummaryLines(await readLedgerBalanceCents())
  const notice = ledgerBalanceNotice(params?.saldoApp, params?.saldoAuszug)
  const requestedAccount = Array.isArray(params?.konto) ? params.konto[0] : params?.konto
  return (
    <>
      <LedgerPanel entries={entries} summaries={summaries} initialNotice={notice} selectedAccount={requestedAccount ?? ""} />
      <ApplicationFold title="Kontoauszüge">
        <StatementFiles files={files} />
      </ApplicationFold>
    </>
  )
}
