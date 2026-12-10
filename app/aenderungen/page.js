import Link from "next/link"
import { redirect } from "next/navigation"
import SectionTabs from "../../components/SectionTabs"
import { canReadChanges, canReadMembers } from "../../lib/access"
import { boardUser } from "../../lib/auth"
import { changeLimit, listChanges } from "../../lib/changes"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Änderungen · Schulverein Gymnasium Heidberg",
}

export default async function ChangesPage({ searchParams } = {}) {
  const user = await boardUser()
  if (!user || !canReadChanges(user)) redirect("/")
  const params = searchParams ? await searchParams : {}
  const requested = Array.isArray(params.anzahl) ? params.anzahl[0] : params.anzahl
  const visible = changeLimit(requested)
  const changes = await listChanges({ includeMembers: canReadMembers(user) })
  const shown = changes.slice(0, visible)
  const next = changeLimit(visible + 10)
  const moreHref = changes.length > visible && next > visible ? `/aenderungen?anzahl=${next}` : ""

  return (
    <>
      <SectionTabs active="aenderungen" />
      <p>Hier werden alle Änderungen an Mitgliedern, Förderanträgen und Protokollen chronologisch aufgeführt.</p>
      {shown.length === 0 ? (
        <p className="text-secondary">Bisher sind keine Änderungen verzeichnet.</p>
      ) : (
        <>
          <ul className="list-group small">
            {shown.map((change) => (
              <li className="list-group-item" key={change.id}>
                <div className="text-secondary">
                  <time dateTime={change.at}>{change.when}</time>
                </div>
                <div>{change.text}</div>
              </li>
            ))}
          </ul>
          {moreHref ? (
            <p className="mb-0 mt-2">
              <Link href={moreHref}>Weitere Änderungen laden</Link>
            </p>
          ) : null}
        </>
      )}
    </>
  )
}
