import { redirect } from "next/navigation"
import InvitationDialog from "../../components/InvitationDialog"
import MemberForm from "../../components/MemberForm"
import MembersList from "../../components/MembersList"
import SectionTabs from "../../components/SectionTabs"
import SepaDownload from "../../components/SepaDownload"
import { setJoinDuplicateCheck } from "../actions"
import { canEditMembers, canInviteAssembly, canReadMembers } from "../../lib/access"
import { boardUser } from "../../lib/auth"
import { joinDuplicateCheckEnabled } from "../../lib/join-check"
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
  const filter = Array.isArray(params.filter) ? params.filter[0] : params.filter
  const unconfirmed = filter === "email"
  const letter = unconfirmed ? "" : familyLetter(requested)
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
  const duplicateCheck = editor ? await joinDuplicateCheckEnabled() : true
  const debitNotice = await getMailTemplate("vorankuendigung")
  const debitValues = { Verein: clubName }
  const present = new Set(directory.map((member) => member.letter).filter(Boolean))
  const shown = unconfirmed
    ? directory.filter((member) => member.draft || member.pending)
    : letter
      ? directory.filter((member) => member.letter === letter)
      : directory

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
      {editor ? (
        <form action={setJoinDuplicateCheck} className="d-flex flex-wrap align-items-center gap-2 mb-3">
          <p className="mb-0 small">
            {duplicateCheck
              ? "Eine bereits gespeicherte E-Mail, IBAN oder ein bereits gespeicherter Kontoinhaber lehnt den Beitritt ab."
              : "E-Mail, IBAN und Kontoinhaber werden beim Beitritt nicht auf vorhandene Einträge geprüft."}
          </p>
          <input type="hidden" name="enabled" value={duplicateCheck ? "0" : "1"} />
          <button className="btn btn-sm btn-outline-secondary" type="submit">
            {duplicateCheck ? "Prüfung ausschalten" : "Prüfung einschalten"}
          </button>
        </form>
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
              className={`btn btn-sm ${letter || unconfirmed ? "btn-outline-secondary" : "btn-secondary"}`}
              href="/mitglieder"
              aria-current={letter || unconfirmed ? undefined : "page"}
            >
              Alle
            </a>
            <a
              className={`btn btn-sm ${unconfirmed ? "btn-secondary" : "btn-outline-secondary"}`}
              href="/mitglieder?filter=email"
              aria-current={unconfirmed ? "page" : undefined}
            >
              nicht bestätigte Mail-Adresse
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
          <MembersList members={shown.map(listedMember)} deletedMembers={deletedMembers} letter={letter} unconfirmed={unconfirmed} canEdit={editor} />
          {editing ? <MemberForm key={editing.id} member={editing} letter={letter} /> : null}
    </>
  )
}
