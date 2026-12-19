import { Suspense } from 'react';
import Image from 'next/image';
import { cookies, headers } from 'next/headers';
import { logout } from '../app/actions';
import { canAdministerUsers, isJoinAccount } from '../lib/access';
import { getBoardChromeUser, getJoinUser } from '../lib/auth';
import { accountLinks } from '../lib/account-links';
import { listTokenChanges } from '../lib/changes';
import BoardChat from './BoardChat';
import TokenReminder from './TokenReminder';
import UserAdmin from './UserAdmin';

export default async function SiteHeader() {
  const onJoinPage = (await headers()).get('x-join-page') === '1';
  const joinUser = await getJoinUser();
  if (onJoinPage || isJoinAccount(joinUser)) {
    return (
      <header className="bg-white border-bottom">
        <div className="container-fluid px-3 py-2 py-md-3">
          <Image
            className="logo"
            src="/logo.png"
            alt="Schulverein des Gymnasiums Heidberg"
            width={220}
            height={64}
            priority
          />
        </div>
      </header>
    );
  }
  const user = await getBoardChromeUser();
  const jar = await cookies();
  const showTokenHint = jar.get('sv_token_hint')?.value === '1';
  const accounts = user ? await accountLinks() : [];
  const canAdminister = canAdministerUsers(user);
  const visibleAccounts = canAdminister
    ? accounts
    : accounts.filter((account) => account.id === user.id);
  const tokenChanges = user ? await listTokenChanges(canAdminister ? {} : { name: user.name }) : [];

  return (
    <header className="bg-white border-bottom">
      <div className="container-fluid px-3 py-2 py-md-3 d-flex align-items-center justify-content-between gap-3">
        <Image
          className="logo"
          src="/logo.png"
          alt="Schulverein des Gymnasiums Heidberg"
          width={220}
          height={64}
          priority
        />
        {user ? (
          <div className="d-flex align-items-center gap-2">
            <BoardChat />
            <form action={logout}>
              <button className="logout-btn" type="submit">
                Abmelden
              </button>
            </form>
            <Suspense fallback={null}>
              <UserAdmin
                accounts={visibleAccounts}
                canAdminister={canAdminister}
                currentUserId={user.id}
                tokenChanges={tokenChanges}
              />
            </Suspense>
          </div>
        ) : null}
      </div>
      {showTokenHint ? <TokenReminder /> : null}
    </header>
  );
}
