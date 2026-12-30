import { headers } from 'next/headers';
import ChatGreeting from './ChatGreeting';
import DocumentNotice from './DocumentNotice';
import NewApplicationNotice from './NewApplicationNotice';
import OnlineArrivalNotice from './OnlineArrivalNotice';
import SectionTabBar from './SectionTabBar';
import SentMailNotice from './SentMailNotice';
import { sectionTabs } from './section-tabs';
import { noteAppUse } from '../lib/app-use';
import {
  canReadApplications,
  canReadChanges,
  canReadDocuments,
  canReadLedger,
  canReadBackup,
  canReadMails,
  canReadMembers,
  canReadSentMails,
  canReadStats,
} from '../lib/access';
import { getBoardChromeUser } from '../lib/auth';
import { pendingDocumentNotices } from '../lib/document-notice';
import { givenName } from '../lib/names';

export default async function SectionTabs({ active }) {
  const user = await getBoardChromeUser();
  if (!user) return null;
  const onJoinPage = (await headers()).get('x-join-page') === '1';
  let freshMails = 0;
  const arrived = await noteAppUse(user.id);
  if (!onJoinPage && canReadSentMails(user)) freshMails = arrived;
  const documentNotices = onJoinPage ? [] : await pendingDocumentNotices(user);

  return (
    <>
      {onJoinPage ? null : <div id="sv-chat-message-notice" />}
      <ChatGreeting name={givenName(user.name)} />
      {onJoinPage ? null : <NewApplicationNotice />}
      {onJoinPage ? null : <OnlineArrivalNotice />}
      {freshMails > 0 ? <SentMailNotice count={freshMails} /> : null}
      {documentNotices.length > 0 ? <DocumentNotice files={documentNotices} /> : null}
      <SectionTabBar
        active={active}
        tabs={sectionTabs.filter((tab) => {
          if (tab.id === 'mitglieder') return canReadMembers(user);
          if (tab.id === 'antraege') return canReadApplications(user);
          if (tab.id === 'dokumente') return canReadDocuments(user);
          if (tab.id === 'vorlagen') return canReadMails(user);
          if (tab.id === 'emails') return canReadSentMails(user);
          if (tab.id === 'aenderungen') return canReadChanges(user);
          if (tab.id === 'statistik') return canReadStats(user);
          if (tab.id === 'einnahmen') return canReadLedger(user);
          if (tab.id === 'backup') return canReadBackup(user);
          return true;
        })}
      />
    </>
  );
}
