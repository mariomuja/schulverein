import { notFound, redirect } from 'next/navigation';
import ClearOpenAttempt from '../../../components/ClearOpenAttempt';
import EstablishSession from '../../../components/EstablishSession';
import { isJoinAccount, isMembersAdmin } from '../../../lib/access';
import { getJoinUser, getUser } from '../../../lib/auth';
import { isJoinLoginToken, tokenMatchesSession, tokenPattern } from '../../../lib/login';
import { HomeScreen } from '../page';
import { joinShareMetadata } from '../../../lib/join-share.mjs';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { token } = await params;
  if (await isJoinLoginToken(token)) {
    const share = joinShareMetadata('de');
    return {
      ...share,
      title: { absolute: share.title },
      robots: { index: false, follow: false },
    };
  }
  return { title: 'Förderanträge · Schulverein Gymnasium Heidberg' };
}

export default async function TokenPage({ params, searchParams }) {
  const { token } = await params;
  if (!tokenPattern.test(token ?? '')) notFound();
  if (await isJoinLoginToken(token)) redirect('/beitritt');
  const joinUser = await getJoinUser();
  if (isJoinAccount(joinUser) && (await tokenMatchesSession(joinUser, token))) {
    redirect('/beitritt');
  }
  const user = await getUser();
  if (!(await tokenMatchesSession(user, token))) {
    return <EstablishSession token={token} />;
  }
  if (isMembersAdmin(user)) redirect('/mitglieder');

  return (
    <>
      <ClearOpenAttempt />
      <HomeScreen searchParams={searchParams} />
    </>
  );
}
