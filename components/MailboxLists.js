'use client';

import { useContext, useEffect } from 'react';
import { deleteMailboxMail } from '../app/(board)/emails/load.js';
import { emailsHref, mailboxSlice } from '../lib/mailbox-view.mjs';
import SentMailList from './SentMailList';
import { useComposeMail } from './ComposeMailProvider';
import { MailboxContext } from './MailboxProvider';

function removeMail(mailbox, folder) {
  return async (mail) => {
    const result = await deleteMailboxMail(folder, mail.id);
    if (result?.ok) mailbox.dismiss(folder, mail.id);
    return result ?? { ok: false, error: 'loeschen' };
  };
}

function RefreshButton({ mailbox, sentCount, inboxCount }) {
  const compose = useComposeMail();
  if (!mailbox) return null;
  return (
    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
      <span className="text-body">Gesendete Mails</span>
      <div className="d-flex align-items-center gap-2">
        <button
          className="btn btn-outline-secondary btn-sm py-0 px-2 small"
          type="button"
          onClick={() => compose?.openNew?.()}
        >
          Neue Mail
        </button>
        <button
          className="btn btn-outline-secondary btn-sm py-0 px-2 small"
          type="button"
          onClick={() => mailbox.reload(sentCount, inboxCount, true)}
          disabled={mailbox.pending}
        >
          Aktualisieren
        </button>
      </div>
    </div>
  );
}

export default function MailboxLists({ sentCount = 5, inboxCount = 5 }) {
  const mailbox = useContext(MailboxContext);
  const snapshot = mailbox?.snapshot;
  const pending = Boolean(mailbox?.pending);

  useEffect(() => {
    if (!mailbox || !snapshot || pending) return undefined;
    if (!Number.isInteger(snapshot.sentCount) || !Number.isInteger(snapshot.inboxCount))
      return undefined;
    const sentNeed = sentCount > snapshot.sentCount && Boolean(snapshot.sent?.more);
    const inboxNeed = inboxCount > snapshot.inboxCount && Boolean(snapshot.inbox?.more);
    if (!sentNeed && !inboxNeed) return undefined;
    mailbox.reload(
      sentNeed ? sentCount : snapshot.sentCount,
      inboxNeed ? inboxCount : snapshot.inboxCount,
      false
    );
    return undefined;
  }, [mailbox, snapshot, pending, sentCount, inboxCount]);

  if (!snapshot) {
    return (
      <>
        <RefreshButton mailbox={mailbox} sentCount={sentCount} inboxCount={inboxCount} />
        <p className="text-secondary mb-0">Die Mails werden abgerufen.</p>
      </>
    );
  }
  const sent = mailboxSlice(snapshot.sent, sentCount);
  const inbox = mailboxSlice(snapshot.inbox, inboxCount);
  const sentHref = sent.more ? emailsHref(sent.next, inboxCount) : '';
  const inboxHref = inbox.more ? emailsHref(sentCount, inbox.next) : '';

  return (
    <>
      <RefreshButton mailbox={mailbox} sentCount={sentCount} inboxCount={inboxCount} />
      {sent.error === 'abruf' ? (
        <div className="alert alert-warning" role="status">
          Die gesendeten Mails konnten gerade nicht abgerufen werden.
        </div>
      ) : null}
      {sent.error === 'konfiguration' ? (
        <div className="alert alert-warning" role="status">
          Gesendete Mails können noch nicht abgerufen werden.
        </div>
      ) : null}
      <SentMailList
        mails={sent.mails}
        moreHref={sentHref}
        caption=""
        onDelete={removeMail(mailbox, 'sent')}
      />
      {inbox.error === 'abruf' ? (
        <div className="alert alert-warning mt-4" role="status">
          Der Posteingang konnte gerade nicht abgerufen werden.
        </div>
      ) : null}
      {inbox.error === 'konfiguration' ? (
        <div className="alert alert-warning mt-4" role="status">
          Der Posteingang kann noch nicht abgerufen werden.
        </div>
      ) : null}
      <div className="mt-4">
        <SentMailList
          mails={inbox.mails}
          moreHref={inboxHref}
          caption="Posteingang"
          emptyText="Im Posteingang liegen keine Mails."
          whenLabel="Empfangen"
          onDelete={removeMail(mailbox, 'inbox')}
        />
      </div>
    </>
  );
}
