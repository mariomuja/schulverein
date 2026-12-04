import { redirect } from "next/navigation"
import SectionTabs from "../../components/SectionTabs"
import { canReadChanges, canReadMembers } from "../../lib/access"
import { boardUser } from "../../lib/auth"
import { listChanges } from "../../lib/changes"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Änderungen · Schulverein Gymnasium Heidberg",
}

export default async function ChangesPage() {
  const user = await boardUser()
  if (!user || !canReadChanges(user)) redirect("/")
  const changes = await listChanges({ includeMembers: canReadMembers(user) })

  return (
    <>
      <SectionTabs active="aenderungen" />
      <p>Hier werden alle Änderungen an Mitgliedern, Förderanträgen und Protokollen chronologisch aufgeführt.</p>
      {changes.length === 0 ? (
        <p className="text-secondary">Bisher sind keine Änderungen verzeichnet.</p>
      ) : (
        <ul className="list-group">
          {changes.map((change) => (
            <li className="list-group-item" key={change.id}>
              <div className="small text-secondary">
                <time dateTime={change.at}>{change.when}</time>
              </div>
              <div>{change.text}</div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
