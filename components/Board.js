import Link from "next/link"
import { canManageApplications } from "../lib/access"
import { boardHref, limitClosed } from "../lib/list-query"
import SectionTabs from "./SectionTabs"
import ApplicationCards from "./ApplicationCards"
import ApplicationsTable from "./ApplicationsTable"
import DateSort from "./DateSort"
import NewApplication from "./NewApplication"
import PdfExportButton from "./PdfExportButton"

const hints = {
  recht: "Dafür fehlt die Berechtigung.",
  datum: "Bitte ein gültiges Datum wählen.",
  antrag: "Der Antrag konnte nicht gespeichert werden. Bitte alle Felder prüfen.",
  adresse: "Beim Antragsteller muss eine gültige E-Mail-Adresse stehen.",
  geschlossen: "Die Abstimmung ist abgeschlossen. Die Stimme kann nicht mehr geändert werden.",
  beschlossen:
    "Die Mehrheit hat zugestimmt. Der Antragsteller ist informiert, dass der Verein die Kosten trägt. Die Stimme kann nicht mehr geändert werden.",
  schatzmeister: "Nur der Schatzmeister kann die Abstimmung abschließen.",
  benutzer: "Der Benutzer konnte nicht gespeichert werden. Bitte Name und Rolle prüfen.",
  stimme: "Dieser Benutzer hat bereits abgestimmt und kann nicht entfernt werden.",
  stimmen: "Dieser Förderantrag hat bereits Stimmen und kann nicht entfernt werden.",
  geaendert: "Eine abgeschlossene Abstimmung kann nicht mehr geändert werden.",
  betrag:
    "Ein genehmigter Antrag kann nur auf einen geringeren Höchstbetrag geändert werden, solange die Abstimmung nicht abgeschlossen ist.",
  versiegelt:
    "Eine abgeschlossene Abstimmung bleibt festgeschrieben und kann nicht wieder geöffnet werden.",
  ohnebeleg: "Die Abstimmung kann erst abgeschlossen werden, wenn ein Beleg hinterlegt ist.",
  zeitraum:
    "Das Datum der Kassenprüfung kann nur auf einen späteren Tag gesetzt werden.",
  beleg:
    "Der Beleg konnte nicht gespeichert werden. Erlaubt sind Fotos und PDF bis 4 MB, höchstens 12 Dateien je Antrag.",
}

const filters = [
  { id: "", label: "Alle" },
  { id: "offen", label: "Offen" },
  { id: "abgeschlossen", label: "Abgeschlossen" },
  { id: "genehmigt", label: "Genehmigt" },
]

function matchesFilter(application, filter) {
  if (filter === "offen") return !application.voting_closed
  if (filter === "abgeschlossen") return application.voting_closed
  if (filter === "genehmigt") return application.approved
  return true
}

function ExportLinks({ sort, primary = false }) {
  const className = primary
    ? "btn btn-sm btn-primary d-inline-flex align-items-center gap-1"
    : "btn btn-sm btn-outline-secondary export-btn d-inline-flex align-items-center"
  return (
    <>
      <PdfExportButton
        className={className}
        label="CSV"
        title="Förderanträge als CSV"
        action="/export"
        submitLabel="CSV herunterladen"
        sort={sort}
      />
      <PdfExportButton className={className} />
    </>
  )
}

export default function Board({ user, data, hinweis, sort, filter = "", editId = null, closedCount = 10 }) {
  const message = hints[hinweis]
  const filtered = data.applications.filter((application) => matchesFilter(application, filter))
  const limited = limitClosed(filtered, closedCount, { sort, filter })
  const applications = limited.applications
  const moreHref = limited.moreHref

  return (
    <>
      <SectionTabs active="antraege" />

      {message ? (
        <div className="alert alert-warning" role="status">
          {message}
        </div>
      ) : null}

      <div className="board-toolbar d-flex flex-column align-items-start gap-2">
        <div className="d-flex flex-wrap gap-2 d-xl-none">
          <ExportLinks sort={sort} />
        </div>

        <div className="board-actions">
          <div className="board-filters d-flex flex-wrap gap-2" role="group" aria-label="Förderanträge filtern">
            {filters.map((entry) => {
              const active = entry.id === filter
              return (
                <Link
                  key={entry.id || "alle"}
                  className={`btn btn-sm ${active ? "btn-secondary" : "btn-outline-secondary"}`}
                  href={boardHref({ sort, filter: entry.id })}
                  aria-current={active ? "page" : undefined}
                >
                  {entry.label}
                </Link>
              )
            })}
          </div>
          <div className="board-divider d-xl-none" role="separator" />
          <div className="d-none d-xl-flex flex-wrap align-items-center gap-2 ms-xl-auto">
            <ExportLinks sort={sort} primary />
          </div>
          <DateSort sort={sort} filter={filter} className="date-sort-mobile d-xl-none" />
          {canManageApplications(user) ? (
            <NewApplication
              className="board-new-application"
              sort={sort}
              filter={filter}
              openOnError={!editId && (hinweis === "antrag" || hinweis === "adresse")}
            />
          ) : null}
        </div>
      </div>

      {applications.length === 0 ? (
        <p className="text-secondary">Keine Förderanträge in dieser Ansicht.</p>
      ) : (
      <>
      <div className="d-none d-xl-block">
        <ApplicationsTable
          applications={applications}
          writers={data.writers}
          user={user}
          sort={sort}
          filter={filter}
          editId={hinweis === "antrag" || hinweis === "adresse" ? editId : null}
        />
      </div>

      <div className="d-xl-none">
        <ApplicationCards
          applications={applications}
          user={user}
          sort={sort}
          filter={filter}
          editId={hinweis === "antrag" || hinweis === "adresse" ? editId : null}
        />
      </div>
      {moreHref ? (
        <p className="mb-0 mt-2">
          <Link href={moreHref}>Weitere Anträge laden</Link>
        </p>
      ) : null}
      </>
      )}
    </>
  )
}
