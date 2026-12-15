'use client';

import { createContext, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadMailbox } from '../app/(board)/emails/load.js';
import { clearStoredMailbox, storedMailbox, writeStoredMailbox } from '../lib/mailbox-store.js';
import { mailboxTask, resetMailboxTask, settleMailbox } from '../lib/mailbox-task.js';
import { mailWindow } from '../lib/mailbox-view.mjs';

export const MailboxContext = createContext(null);

const failedFolder = { mails: [], more: false, error: 'abruf' };

export default function MailboxProvider({ enabled = false, initial, children }) {
  const [snapshot, setSnapshot] = useState(initial ?? null);
  const [pending, setPending] = useState(false);
  const alive = useRef(true);

  useEffect(
    () => () => {
      alive.current = false;
    },
    []
  );

  const request = useCallback((sentLimit = 5, inboxLimit = 5, fresh = false) => {
    const sent = mailWindow(sentLimit);
    const inbox = mailWindow(inboxLimit);
    if (fresh) {
      resetMailboxTask();
      clearStoredMailbox();
    }
    setPending(true);
    settleMailbox(
      mailboxTask(() => loadMailbox(sent, inbox), `${sent}:${inbox}`),
      () => alive.current,
      (result) => {
        const next = { ...result, sentCount: sent, inboxCount: inbox };
        writeStoredMailbox(next);
        setSnapshot(next);
        setPending(false);
      },
      { sent: failedFolder, inbox: failedFolder }
    );
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    function refresh() {
      request(snapshot?.sentCount ?? 5, snapshot?.inboxCount ?? 5, true);
    }
    window.addEventListener('sv-mailbox-refresh', refresh);
    return () => window.removeEventListener('sv-mailbox-refresh', refresh);
  }, [enabled, request, snapshot?.inboxCount, snapshot?.sentCount]);

  useLayoutEffect(() => {
    if (initial || !enabled) return undefined;
    alive.current = true;
    const remembered = storedMailbox();
    if (remembered) {
      // Cached-Mailbox-Snapshot aus localStorage nach dem Mount übernehmen.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSnapshot(remembered);
      return undefined;
    }
    request(5, 5, false);
    return undefined;
  }, [enabled, initial, request]);

  const reload = (sentLimit = 5, inboxLimit = 5, fresh = true) => {
    request(sentLimit, inboxLimit, fresh);
  };

  const dismiss = (folder, id) => {
    setSnapshot((current) => {
      const key = folder === 'inbox' ? 'inbox' : 'sent';
      const mails = current?.[key]?.mails;
      if (!Array.isArray(mails)) return current;
      const next = {
        ...current,
        [key]: {
          ...current[key],
          mails: mails.filter((mail) => String(mail.id) !== String(id)),
        },
      };
      writeStoredMailbox(next);
      return next;
    });
  };

  return (
    <MailboxContext.Provider value={{ snapshot, reload, pending, dismiss }}>
      {children}
    </MailboxContext.Provider>
  );
}
