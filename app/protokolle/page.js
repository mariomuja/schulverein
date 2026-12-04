import { redirect } from "next/navigation"
import Protocols from "../../components/Protocols"
import SectionTabs from "../../components/SectionTabs"
import { canWriteProtocols } from "../../lib/access"
import { boardUser } from "../../lib/auth"
import { query } from "../../lib/db"
import { maxProtocols } from "../../lib/receipts"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Protokolle · Schulverein Gymnasium Heidberg",
}

const hints = {
  recht: "Dafür fehlt die Berechtigung.",
  datei: `Das Protokoll konnte nicht gespeichert werden. Erlaubt sind Fotos und PDF bis 4 MB, höchstens ${maxProtocols} Dateien.`,
}

export default async function ProtocolsPage({ searchParams }) {
  const user = await boardUser()
  if (!user) redirect("/")
  const params = await searchParams
  const hintKey = Array.isArray(params?.hinweis) ? params.hinweis[0] : params?.hinweis
  const hint = hints[hintKey] ?? ""
  const { rows } = await query(
    `SELECT id, file_name
     FROM meeting_protocols
     ORDER BY uploaded_at DESC, id DESC`,
  )
  const files = rows.map((row) => ({ id: row.id, name: row.file_name }))

  return (
    <>
      <SectionTabs active="protokolle" />
      <h1 className="h4">Protokolle</h1>
      <p>Fotos und PDF der Protokolle der Mitgliederversammlung.</p>
      {hint ? (
        <div className="alert alert-warning" role="alert">
          {hint}
        </div>
      ) : null}
      {files.length === 0 ? <p className="text-secondary">Noch kein Protokoll.</p> : null}
      <Protocols files={files} canChange={canWriteProtocols(user)} />
    </>
  )
}
