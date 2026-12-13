import { headers } from 'next/headers';
import AppUpdate from '../components/AppUpdate';
import JoinImpressum from '../components/JoinImpressum';
import ComposeMailProvider from '../components/ComposeMailProvider';
import MailboxProvider from '../components/MailboxProvider';
import SiteHeader from '../components/SiteHeader';
import { canReadSentMails } from '../lib/access';
import { getUser } from '../lib/auth';
import { joinCopy, joinLanguage } from '../lib/join-i18n.mjs';
import './globals.css';

export const metadata = {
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
  const user = onJoinPage ? null : await getUser();
  const emails = Boolean(user && canReadSentMails(user));

  return (
    <html lang="de" translate={joinForm ? 'no' : undefined}>
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css"
          integrity="sha384-yEPZ7jP9S0QKiUQ0m3jjsO4ProIW7wvR9gXkI7JOGa2XVsw53Yke2bsdkBbjmmiX"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.13.2/font/bootstrap-icons.min.css"
          integrity="sha384-nWN3KqaaVcbEsCjLSV+2jMjh62Iny/+mN3srM8TZeM8N6aj7eDl5wwYggjAJ4/sJ"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/@fontsource/patrick-hand@5.2.8/latin-400.css"
          integrity="sha384-bRv4Og6LOuoVz7IEU6hF9pVk7wTVhKPRODGWOxDww6VELTsApNMantCE1dpI9z8V"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/@fontsource/patrick-hand@5.2.8/latin-ext-400.css"
          integrity="sha384-E7oC7PxoElnHcxC+Mk4hiV7kI9/uSoSp1c305D1oRApfD4GElAGsm9E33eg6AMib"
          crossOrigin="anonymous"
        />
      </head>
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
