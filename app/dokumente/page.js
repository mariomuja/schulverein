import { redirect } from "next/navigation"
import DocumentSort from "../../components/DocumentSort"
import Protocols from "../../components/Protocols"
import SectionTabs from "../../components/SectionTabs"
import { canReadDocuments, canWriteProtocols, openBoardPath } from "../../lib/access"
import { boardUser } from "../../lib/auth"
import { query } from "../../lib/db"
import { compareDocuments, documentSort } from "../../lib/list-query"
import { maxProtocols } from "../../lib/receipts"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Dokumente · Schulverein Gymnasium Heidberg",
}

const hints = {
  recht: "Dafür fehlt die Berechtigung.",
  datei: `Das Protokoll konnte nicht gespeichert werden. Erlaubt sind Fotos und PDF bis 4 MB, höchstens ${maxProtocols} Dateien.`,
}

export default async function DocumentsPage({ searchParams }) {
  const user = await boardUser()
  if (!user) redirect("/")
  if (!canReadDocuments(user)) redirect(openBoardPath(user) || "/")
  const params = await searchParams
  const hintKey = Array.isArray(params?.hinweis) ? params.hinweis[0] : params?.hinweis
  const hint = hints[hintKey] ?? ""
  const sort = documentSort(params?.sort)
  const { rows } = await query(
    `SELECT id, file_name
     FROM meeting_protocols`,
  )
  const files = rows
    .map((row) => ({ id: row.id, name: row.file_name }))
    .sort((left, right) => compareDocuments(left, right, sort))

  return (
    <>
      <SectionTabs active="dokumente" />
      <h1 className="h4">Dokumente</h1>
      <p>Fotos und PDF wichtiger Dokumente.</p>
      {hint ? (
        <div className="alert alert-warning" role="alert">
          {hint}
        </div>
      ) : null}
      <div className="mb-2">
        <DocumentSort sort={sort} />
      </div>
      {files.length === 0 ? <p className="text-secondary">Noch kein Protokoll.</p> : null}
      <Protocols files={files} sort={sort} canChange={canWriteProtocols(user)} />
    </>
  )
}
