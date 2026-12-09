import { formatGermanDateTime } from "../lib/money"

export default function CloseControl({ application }) {
  if (!application.voting_closed) return null
  return (
    <div className="seal-meta">
      Festgeschrieben
      {application.sealedAt ? (
        <span className="d-block">{formatGermanDateTime(application.sealedAt)}</span>
      ) : null}
      {application.sealedByName ? (
        <span className="d-block">von {application.sealedByName}</span>
      ) : null}
      {application.proofOk === false ? (
        <span className="d-block">Prüfcode passt nicht zur Stimmenliste.</span>
      ) : null}
    </div>
  )
}
