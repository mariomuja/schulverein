import { redirect } from "next/navigation"
import LedgerPanel from "../../../components/LedgerPanel"
import { canReadLedger, openBoardPath } from "../../../lib/access"
import { boardUser } from "../../../lib/auth"
import { listLedgerEntries } from "../../../lib/ledger.mjs"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export const metadata = {
  title: "Einnahmen & Ausgaben · Schulverein Gymnasium Heidberg",
}

export default async function LedgerPage() {
  const user = await boardUser()
  if (!user || !canReadLedger(user)) redirect(openBoardPath(user) || "/")
  const entries = await listLedgerEntries()
  return <LedgerPanel entries={entries} />
}
