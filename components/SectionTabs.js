import { headers } from 'next/headers';
import ChatGreeting from './ChatGreeting';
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
import { getUser } from '../lib/auth';
import { givenName } from '../lib/names';

export default async function SectionTabs({ active }) {
  const user = await getUser();
  const onJoinPage = (await headers()).get('x-join-page') === '1';
  let freshMails = 0;
  if (user) {
    const arrived = await noteAppUse(user.id);
    if (!onJoinPage && canReadSentMails(user)) freshMails = arrived;
  }

  return (
    <>
      {onJoinPage ? null : <div id="sv-chat-message-notice" />}
      {user ? <ChatGreeting name={givenName(user.name)} /> : null}
      {onJoinPage ? null : <NewApplicationNotice />}
      {onJoinPage ? null : <OnlineArrivalNotice />}
      {freshMails > 0 ? <SentMailNotice count={freshMails} /> : null}
      <SectionTabBar
        active={active}
        tabs={sectionTabs.filter((tab) => {
          if (tab.id === 'mitglieder') return canReadMembers(user);
          if (tab.id === 'antraege') return !user || canReadApplications(user);
          if (tab.id === 'dokumente') return !user || canReadDocuments(user);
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
