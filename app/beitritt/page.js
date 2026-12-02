import { redirect } from "next/navigation"
import JoinFeedback from "../../components/JoinFeedback"
import JoinForm from "../../components/JoinForm"
import { isJoinAccount } from "../../lib/access"
import { getUser } from "../../lib/auth"
import { listRecentApprovedApplications } from "../../lib/board"
import { joinFormQrSvg } from "../../lib/form-qr"
import { issueJoinForm } from "../../lib/join"
import { turnstileSiteKey } from "../../lib/turnstile"

function fullDate(isoDate) {
  const [year, month, day] = String(isoDate ?? "").split("T")[0].split("-")
  if (!year || !month || !day) return ""
  return `${day}.${month}.${year}`
}

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Mitglied werden · Schulverein Gymnasium Heidberg",
}

const sentText =
  "Wir haben eine E-Mail an die angegebene Adresse geschickt. Öffne den Link darin. Dort bestätigst du die Adresse und das Lastschriftmandat und siehst deine Rechte. Der Link gilt 48 Stunden. Schau auch im Spam-Ordner nach."

const legalBasis = [
  "§ 675j Abs. 1 BGB: Eine Zahlung ist nur wirksam, wenn der Zahler zugestimmt hat.",
  "§ 675f Abs. 3 Satz 2 BGB: Diese Zustimmung kann gegenüber der eigenen Bank oder gegenüber dem Zahlungsempfänger erklärt werden. Beim SEPA-Lastschriftverfahren wird sie dem Verein erteilt. Der Verein gibt den Einzug danach an seine Bank weiter.",
  "Artikel 5 der Verordnung (EU) Nr. 260/2012: Der Zahler muss dem Zahlungsempfänger die Erlaubnis zur Abbuchung erteilen. Der Verein bewahrt das Mandat auf, solange es gebraucht wird, und danach noch so lange, wie Rückgaben möglich sind.",
]

export async function JoinScreen({ searchParams }) {
  const params = await searchParams
  const hint = Array.isArray(params.hinweis) ? params.hinweis[0] : params.hinweis
  const sent = hint === "gesendet"
  const ticket = sent ? null : await issueJoinForm()

  const showForm = !sent && ticket && !ticket.limited
  const recent = showForm ? await listRecentApprovedApplications(10) : []
  const formQr = showForm ? await joinFormQrSvg() : ""

  return (
    <>
      <h1 className="h4 mb-3">Ich möchte Mitglied im Schulverein des Gymnasiums Heidberg e.V. in Hamburg werden.</h1>
      <p className="join-intro">
        Fülle das Formular aus. Danach schicken wir dir eine E-Mail. Mit dem
        Link in der Mail bestätigst du deine Mail-Adresse und erlaubst uns, den Mitgliedsbetrag vom
        angegebenen Konto einzuziehen.
      </p>
      <p className="join-intro">
        Der Schutz Eurer Daten ist uns sehr wichtig. Alles wird verschlüsselt abgelegt und nur die
        Mitgliederverwaltung des Schulvereins kann darauf zugreifen.
      </p>
      {sent ? (
        <div className="alert alert-success" role="status">
          {sentText}
        </div>
      ) : null}
      {!sent && ticket?.limited ? (
        <div className="alert alert-warning" role="alert">
          Es wurden zu viele Anfragen gesendet. Bitte versuche es später erneut.
        </div>
      ) : null}
      {showForm ? (
        <>
          <section className="join-intro mb-3" aria-labelledby="mitgliedschaft-bedeutung">
            <h2 className="h6 mb-2" id="mitgliedschaft-bedeutung">
              Was bedeutet die Mitgliedschaft im Schulverein?
            </h2>
            <p className="mb-0">
              Du unterstützt den Schulverein mit einem kleinen finanziellen Beitrag, den du selbst
              festlegst und den wir jährlich von deinem Konto abbuchen. Alle Kinder profitieren von
              diesem Geld, von dem z.B. Workshops, Bastel-Materialien oder Instrumente bezahlt werden.
              Die Mitgliedschaft im
              Schulverein verpflichtet nicht zur Teilnahme an unseren Versammlungen oder zur Übernahme
              irgendwelcher Aufgaben.
            </p>
          </section>
          <div className="row g-4 join-layout">
          <div className="col-12 col-xl-7 join-form-col">
            <JoinForm ticket={ticket} siteKey={turnstileSiteKey()} />
          </div>
          <div className="col-12 col-xl-5 join-side-col">
            <JoinFeedback>
              {recent.length > 0 ? (
                <section className="mb-3" aria-labelledby="schulverein-arbeit">
                  <h2 className="h6 mb-2" id="schulverein-arbeit">Was finanziert der Schulverein?</h2>
                  <table className="table table-sm table-borderless join-funding mb-0">
                    <caption className="visually-hidden">Die letzten Förderanträge</caption>
                    <thead className="visually-hidden">
                      <tr>
                        <th scope="col">Datum</th>
                        <th scope="col">Zweck</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((entry) => (
                        <tr key={entry.id}>
                          <td className="text-nowrap align-top ps-0">{fullDate(entry.application_date)}</td>
                          <td className="purpose align-top">{entry.purpose}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              ) : null}
              <aside className="mb-0">
                <details className="legal-basis alert alert-warning mb-0">
                  <summary className="h6 mb-0">Rechtliche Grundlagen</summary>
                  <div className="mt-3">
                    {legalBasis.map((text, index) => (
                      <p className={index === legalBasis.length - 1 ? "mb-0" : "mb-2"} key={text}>
                        {text}
                      </p>
                    ))}
                  </div>
                </details>
              </aside>
            </JoinFeedback>
          </div>
          </div>
        </>
      ) : null}
      {formQr ? (
        <div className="text-center mt-4">
          <h2 className="h6 mb-3">Zum Anzeigen dieses Formulars scanne diesen Code</h2>
          <a className="qr-download" href="/beitritt/plakat" download="werde-mitglied.pdf">
            <span className="join-qr" aria-hidden="true" dangerouslySetInnerHTML={{ __html: formQr }} />
            <span>PDF herunterladen</span>
          </a>
        </div>
      ) : null}
      <p className="text-center mt-4 mb-0">
        <a className="flyer-download" href="/Flyer_2026.pdf?v=4" download="flyer_2026.pdf">
          <img src="/flyer-2026.png?v=3" alt="" width="560" height="396" />
          <span>Flyer herunterladen</span>
        </a>
      </p>
    </>
  )
}

export default async function JoinPage({ searchParams }) {
  const user = await getUser()
  if (!isJoinAccount(user)) redirect("/")
  return <JoinScreen searchParams={searchParams} />
}
