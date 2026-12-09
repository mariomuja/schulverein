import { redirect } from "next/navigation"
import InvitationDialog from "../../components/InvitationDialog"
import MemberForm from "../../components/MemberForm"
import MembersList from "../../components/MembersList"
import SectionTabs from "../../components/SectionTabs"
import SepaDownload from "../../components/SepaDownload"
import { canEditMembers, canInviteAssembly, canReadMembers } from "../../lib/access"
import { boardUser } from "../../lib/auth"
import { compareMembers, familyLetter, getMember, listDeletedMembers, listMembers, listPendingJoins, nextMemberNumber, withoutBankData } from "../../lib/members"
import { invitationContext } from "../../lib/invitation"
import { clubName, renderMail } from "../../lib/mail-templates.mjs"
import { getMailTemplate } from "../../lib/outgoing-mail"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export const metadata = {
  title: "Mitglieder · Schulverein Gymnasium Heidberg",
}

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("")

function listedMember(member) {
  return {
    id: member.id,
    memberNumber: member.memberNumber ?? "",
    familyName: member.familyName ?? "",
    givenName: member.givenName ?? "",
    accountHolder: member.accountHolder ?? "",
    email: member.email ?? "",
    contributionCents: member.contributionCents ?? null,
    joinedOn: member.joinedOn ?? "",
    letter: member.letter ?? "",
    unreadable: Boolean(member.unreadable),
    draft: Boolean(member.draft),
    pending: Boolean(member.pending),
    confirmationNote: member.confirmationNote ?? "",
  }
}

function filled(value) {
  return String(value ?? "").trim() !== ""
}

function usedMemberFields(members) {
  return {
    memberNumber: members.some((member) => filled(member.memberNumber)),
    joinedOn: members.some((member) => filled(member.joinedOn)),
    email: members.some((member) => filled(member.email)),
    contribution: members.some((member) => member.contributionCents),
    bic: members.some((member) => member.bicStored),
    bankName: members.some((member) => filled(member.bankName)),
    iban: members.some((member) => member.ibanStored),
    accountHolder: members.some((member) => filled(member.accountHolder)),
  }
}

export default async function MembersPage({ searchParams }) {
  const user = await boardUser()
  if (!user) redirect("/")
  const editor = canEditMembers(user)
  const reader = canReadMembers(user)
  if (!reader) redirect("/statistik")
  const params = await searchParams
  const hinweis = Array.isArray(params.hinweis) ? params.hinweis[0] : params.hinweis
  const requested = Array.isArray(params.buchstabe) ? params.buchstabe[0] : params.buchstabe
  const letter = familyLetter(requested)
  const members = await listMembers()
  const directory = [...members, ...(await listPendingJoins())].sort(compareMembers)
  let deletedMembers = []
  let editing = null
  if (editor) {
    deletedMembers = await listDeletedMembers()
    const editId = Number(Array.isArray(params.bearbeiten) ? params.bearbeiten[0] : params.bearbeiten)
    if (Number.isInteger(editId) && editId > 0) editing = withoutBankData(await getMember(editId))
  }
  const invitation = canInviteAssembly(user) ? await invitationContext() : null
  const debitNotice = await getMailTemplate("vorankuendigung")
  const debitValues = { Verein: clubName }
  const present = new Set(directory.map((member) => member.letter).filter(Boolean))
  const waiting = (member) => member.draft || member.pending
  const shown = [
    ...directory.filter(waiting),
    ...directory.filter((member) => !waiting(member) && (!letter || member.letter === letter)),
  ]

  return (
    <>
      <SectionTabs active="mitglieder" />
      {hinweis === "mitglied" ? (
        <div className="alert alert-warning" role="status">
          Das Mitglied konnte nicht gespeichert werden. Bitte Kontoinhaber und Beitrag prüfen.
        </div>
      ) : null}
      {hinweis === "zustellung" ? (
        <div className="alert alert-warning" role="status">
          Die Bestätigungsmail konnte nicht zugestellt werden. Der Hinweis steht beim Mitglied.
        </div>
      ) : null}
      {hinweis === "austritt-mail" ? (
        <div className="alert alert-warning" role="status">
          Das Mitglied ist ausgetreten. Die Austrittsbestätigung konnte nicht zugestellt werden.
        </div>
      ) : null}
      {hinweis === "keine-mail" ? (
        <div className="alert alert-warning" role="status">
          Das Mitglied ist ausgetreten. Es ist keine E-Mail-Adresse gespeichert, deshalb wurde keine Bestätigung gesendet.
        </div>
      ) : null}
      {hinweis === "schluessel" ? (
        <div className="alert alert-warning" role="status">
          Die Angaben konnten nicht verschlüsselt gespeichert werden.
        </div>
      ) : null}
      {hinweis === "link" ? (
        <div className="alert alert-warning" role="status">
          Der Bestätigungslink wurde erneut verschickt.
        </div>
      ) : null}
      {hinweis === "bestaetigung" ? (
        <div className="alert alert-warning" role="status">
          Der Bestätigungslink konnte nicht erneut verschickt werden.
        </div>
      ) : null}
      {hinweis === "rate" ? (
        <div className="alert alert-warning" role="status">
          Der Bestätigungslink wurde schon mehrmals verschickt. Bitte später noch einmal versuchen.
        </div>
      ) : null}
      {editor || reader ? (
        <div className="d-flex flex-wrap gap-2 mb-3">
          {editor ? (
            <MemberForm
              letter={letter}
              usedFields={usedMemberFields(members)}
              nextNumber={await nextMemberNumber()}
            />
          ) : null}
          {reader ? (
            <>
              <a className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1" href="/mitglieder/emails">
                <i className="bi bi-download" aria-hidden="true" />
                eMails
              </a>
              <SepaDownload
                subject={renderMail(debitNotice.subject, debitValues)}
                body={renderMail(debitNotice.body, debitValues)}
              />
            </>
          ) : null}
        </div>
      ) : null}
      <nav className="d-flex flex-wrap gap-1 mb-3" aria-label="Mitglieder filtern">
            <a
              className={`btn btn-sm ${letter ? "btn-outline-secondary" : "btn-secondary"}`}
              href="/mitglieder"
              aria-current={letter ? undefined : "page"}
            >
              Alle
            </a>
            {alphabet.map((entry) => (
              present.has(entry) ? (
                <a
                  key={entry}
                  className={`btn btn-sm ${letter === entry ? "btn-secondary" : "btn-outline-secondary"}`}
                  href={`/mitglieder?buchstabe=${entry}`}
                  aria-current={letter === entry ? "page" : undefined}
                >
                  {entry}
                </a>
              ) : (
                <button key={entry} className="btn btn-sm btn-outline-secondary" type="button" disabled>
                  {entry}
                </button>
              )
            ))}
          </nav>
          {invitation ? (
            <div className="mb-3">
              <InvitationDialog
                subject={invitation.subject}
                body={invitation.body}
                recipientCount={invitation.recipientCount}
              />
            </div>
          ) : null}
          <MembersList members={shown.map(listedMember)} deletedMembers={deletedMembers} letter={letter} canEdit={editor} />
          {editing ? <MemberForm key={editing.id} member={editing} letter={letter} /> : null}
    </>
  )
}
