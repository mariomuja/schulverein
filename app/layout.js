import { headers } from 'next/headers';
import AppUpdate from '../components/AppUpdate';
import JoinImpressum from '../components/JoinImpressum';
import ComposeMailProvider from '../components/ComposeMailProvider';
import MailboxProvider from '../components/MailboxProvider';
import SiteHeader from '../components/SiteHeader';
import { canReadSentMails } from '../lib/access';
import { getBoardChromeUser } from '../lib/auth';
import { joinCopy, joinLanguage } from '../lib/join-i18n.mjs';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import '@fontsource/patrick-hand/latin-400.css';
import '@fontsource/patrick-hand/latin-ext-400.css';
import './globals.css';

export const metadata = {
  metadataBase: new URL('https://schulverein.vercel.app'),
  title: 'Förderanträge · Schulverein Gymnasium Heidberg',
  description: 'Abstimmung über Förderanträge des Schulvereins des Gymnasiums Heidberg e.V.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  appleWebApp: {
    capable: true,
    title: 'Schulverein',
    statusBarStyle: 'default',
  },
  icons: { icon: '/logo.png', apple: '/logo.png' },
};

export const dynamic = 'force-dynamic';

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
};

export default async function RootLayout({ children }) {
  const headerList = await headers();
  const onJoinPage = headerList.get('x-join-page') === '1';
  const joinForm = headerList.get('x-join-form') === '1';
  const lang = joinLanguage(onJoinPage ? headerList.get('x-join-lang') : 'de');
  const copy = joinCopy(lang);
  const user = onJoinPage ? null : await getBoardChromeUser();
  const emails = Boolean(user && canReadSentMails(user));

  return (
    <html lang="de" translate={joinForm ? 'no' : undefined}>
      <body className="d-flex flex-column min-vh-100 bg-light">
        <AppUpdate />
        <MailboxProvider enabled={emails}>
          <ComposeMailProvider enabled={emails}>
            <SiteHeader />
            <main className="container-xl px-3 py-3 py-md-4 flex-grow-1">{children}</main>
            <footer className="site-footer text-center text-secondary bg-white border-top">
              <div>Schulverein des Gymnasiums Heidberg e.V.</div>
              <div>
                <a className="link-secondary" href="mailto:schulverein@gymnasium-heidberg.de">
                  schulverein@gymnasium-heidberg.de
                </a>
              </div>
              <JoinImpressum copy={copy} lang={lang} />
            </footer>
          </ComposeMailProvider>
        </MailboxProvider>
      </body>
    </html>
  );
}
