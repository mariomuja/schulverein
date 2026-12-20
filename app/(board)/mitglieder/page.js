import Link from 'next/link';
import { redirect } from 'next/navigation';
import InvitationDialog from '../../../components/InvitationDialog';
import MemberForm from '../../../components/MemberForm';
import MembersList from '../../../components/MembersList';
import SepaDownload from '../../../components/SepaDownload';
import {
  canEditMembers,
  canExportSepa,
  canInviteAssembly,
  canReadMembers,
  canSendMemberMail,
} from '../../../lib/access';
import { boardUser } from '../../../lib/auth';
import {
  compareMembers,
  familyLetter,
  getMember,
  memberDirectory,
  withoutBankData,
} from '../../../lib/members';
import { mandatePhotoNames } from '../../../lib/member-mandate.mjs';
import { countInvitationRecipients } from '../../../lib/invitation';
import { clubName, renderMail } from '../../../lib/mail-templates.mjs';
import { listMailTemplates } from '../../../lib/outgoing-mail';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const metadata = {
  title: 'Mitglieder · Schulverein Gymnasium Heidberg',
};

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function listedMember(member, photos) {
  return {
    id: member.id,
    memberNumber: member.memberNumber ?? '',
    familyName: member.familyName ?? '',
    givenName: member.givenName ?? '',
    accountHolder: member.accountHolder ?? '',
    email: member.email ?? '',
    contributionCents: member.contributionCents ?? null,
    joinedOn: member.joinedOn ?? '',
    letter: member.letter ?? '',
    unreadable: Boolean(member.unreadable),
    draft: Boolean(member.draft),
    pending: Boolean(member.pending),
    confirmationNote: member.confirmationNote ?? '',
    mandateProof: Boolean(member.mandateProof),
    mandatePhoto: photos.has(member.id),
    mandatePhotoName: photos.get(member.id) ?? '',
  };
}

export default async function MembersPage({ searchParams }) {
  const user = await boardUser();
  if (!user) redirect('/');
  const editor = canEditMembers(user);
  const reader = canReadMembers(user);
  const exportSepa = canExportSepa(user);
  const sendMemberMail = canSendMemberMail(user);
  if (!reader) redirect('/statistik');
  const params = await searchParams;
  const hinweis = Array.isArray(params.hinweis) ? params.hinweis[0] : params.hinweis;
  const requested = Array.isArray(params.buchstabe) ? params.buchstabe[0] : params.buchstabe;
  const letter = familyLetter(requested);
  const editId = Number(
    Array.isArray(params.bearbeiten) ? params.bearbeiten[0] : params.bearbeiten
  );
  const [directory, templates, editingRow, photos] = await Promise.all([
    memberDirectory({ deleted: editor }),
    listMailTemplates(),
    editor && Number.isInteger(editId) && editId > 0 ? getMember(editId) : null,
    exportSepa ? mandatePhotoNames() : Promise.resolve(new Map()),
  ]);
  const members = directory.members;
  const deletedMembers = editor ? directory.deleted : [];
  const editing = withoutBankData(editingRow);
  const shownDirectory = [...members, ...directory.pending].sort(compareMembers);
  const assembly = templates.find((template) => template.id === 'versammlung');
  const invitation =
    canInviteAssembly(user) && assembly
      ? {
          subject: assembly.subject,
          body: assembly.body,
          recipientCount: countInvitationRecipients(members),
        }
      : null;
  const debitNotice = templates.find((template) => template.id === 'vorankuendigung');
  const debitValues = { Verein: clubName };
  const present = new Set(shownDirectory.map((member) => member.letter).filter(Boolean));
  const waiting = (member) => member.draft || member.pending;
  const shown = [
    ...shownDirectory.filter(waiting),
    ...shownDirectory.filter((member) => !waiting(member) && (!letter || member.letter === letter)),
  ];

  return (
    <>
      {hinweis === 'mandat' ? (
        <div className="alert alert-warning" role="status">
          Die Beitrittserklärung konnte nicht gespeichert werden. Bitte ein Foto der Erklärung
          wählen.
        </div>
      ) : null}
      {hinweis === 'mitglied' ? (
        <div className="alert alert-warning" role="status">
          Das Mitglied konnte nicht gespeichert werden. Bitte Kontoinhaber und Beitrag prüfen.
        </div>
      ) : null}
      {hinweis === 'zustellung' ? (
        <div className="alert alert-warning" role="status">
          Die Bestätigungsmail konnte nicht zugestellt werden. Der Hinweis steht beim Mitglied.
        </div>
      ) : null}
      {hinweis === 'austritt-mail' ? (
        <div className="alert alert-warning" role="status">
          Das Mitglied ist ausgetreten. Die Austrittsbestätigung konnte nicht zugestellt werden.
        </div>
      ) : null}
      {hinweis === 'keine-mail' ? (
        <div className="alert alert-warning" role="status">
          Das Mitglied ist ausgetreten. Es ist keine E-Mail-Adresse gespeichert, deshalb wurde keine
          Bestätigung gesendet.
        </div>
      ) : null}
      {hinweis === 'schluessel' ? (
        <div className="alert alert-warning" role="status">
          Die Angaben konnten nicht verschlüsselt gespeichert werden.
        </div>
      ) : null}
      {hinweis === 'link' ? (
        <div className="alert alert-warning" role="status">
          Der Bestätigungslink wurde erneut verschickt.
        </div>
      ) : null}
      {hinweis === 'bestaetigung' ? (
        <div className="alert alert-warning" role="status">
          Der Bestätigungslink konnte nicht erneut verschickt werden.
        </div>
      ) : null}
      {hinweis === 'rate' ? (
        <div className="alert alert-warning" role="status">
          Der Bestätigungslink wurde schon mehrmals verschickt. Bitte später noch einmal versuchen.
        </div>
      ) : null}
      {hinweis === 'vorankuendigung' ? (
        <div className="alert alert-warning" role="status">
          Die SEPA-Liste gibt es erst, nachdem die Vorankündigung in diesem Jahr gesendet wurde.
        </div>
      ) : null}
      {editor || reader || invitation ? (
        <div className="d-flex flex-wrap gap-2 mb-3">
          {editor ? (
            <Link className="btn btn-sm btn-primary" href="/beitritt">
              Neues Mitglied
            </Link>
          ) : null}
          {invitation ? (
            <InvitationDialog
              subject={invitation.subject}
              body={invitation.body}
              recipientCount={invitation.recipientCount}
            />
          ) : null}
          {exportSepa || sendMemberMail ? (
            <SepaDownload
              subject={renderMail(debitNotice.subject, debitValues)}
              body={renderMail(debitNotice.body, debitValues)}
              canExport={exportSepa}
              canSend={sendMemberMail}
            />
          ) : null}
        </div>
      ) : null}
      <nav className="d-flex flex-wrap gap-1 mb-3" aria-label="Mitglieder filtern">
        <Link
          className={`btn btn-sm ${letter ? 'btn-outline-secondary' : 'btn-secondary'}`}
          href="/mitglieder"
          aria-current={letter ? undefined : 'page'}
        >
          Alle
        </Link>
        {alphabet.map((entry) =>
          present.has(entry) ? (
            <Link
              key={entry}
              className={`btn btn-sm ${letter === entry ? 'btn-secondary' : 'btn-outline-secondary'}`}
              href={`/mitglieder?buchstabe=${entry}`}
              aria-current={letter === entry ? 'page' : undefined}
            >
              {entry}
            </Link>
          ) : (
            <button key={entry} className="btn btn-sm btn-outline-secondary" type="button" disabled>
              {entry}
            </button>
          )
        )}
      </nav>
      <MembersList
        members={shown.map((member) => listedMember(member, photos))}
        deletedMembers={deletedMembers}
        letter={letter}
        canEdit={editor}
        canMandate={exportSepa}
      />
      {editing ? <MemberForm key={editing.id} member={editing} letter={letter} /> : null}
    </>
  );
}
