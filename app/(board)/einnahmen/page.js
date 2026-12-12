import { redirect } from "next/navigation"
import ApplicationFold from "../../../components/ApplicationFold"
import LedgerPanel from "../../../components/LedgerPanel"
import StatementFiles from "../../../components/StatementFiles"
import { canReadLedger, openBoardPath } from "../../../lib/access"
import { boardUser } from "../../../lib/auth"
import { listLedgerEntries, listStatementFiles, readLedgerBalanceCents } from "../../../lib/ledger.mjs"
import { ledgerSummaryLines } from "../../../lib/ledger-view.mjs"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export const metadata = {
  title: "Einnahmen & Ausgaben · Schulverein Gymnasium Heidberg",
}

export default async function LedgerPage() {
  const user = await boardUser()
  if (!user || !canReadLedger(user)) redirect(openBoardPath(user) || "/")
  const entries = await listLedgerEntries()
  const files = await listStatementFiles()
  const summaries = ledgerSummaryLines(await readLedgerBalanceCents())
  return (
    <>
      <ApplicationFold title="Kontoauszüge">
        <StatementFiles files={files} />
      </ApplicationFold>
      <LedgerPanel entries={entries} summaries={summaries} />
    </>
  )
}
