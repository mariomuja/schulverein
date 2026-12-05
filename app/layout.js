import { cookies, headers } from "next/headers"
import JoinImpressum from "../components/JoinImpressum"
import SiteHeader from "../components/SiteHeader"
import { joinCopy, joinLanguage } from "../lib/join-i18n.mjs"
import "./globals.css"

export const metadata = {
  title: "Förderanträge · Schulverein Gymnasium Heidberg",
  description:
    "Abstimmung über Förderanträge des Schulvereins des Gymnasiums Heidberg e.V.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  appleWebApp: {
    capable: true,
    title: "Schulverein",
    statusBarStyle: "default",
  },
  icons: { icon: "/logo.png", apple: "/logo.png" },
}

export const dynamic = "force-dynamic"

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
}

export default async function RootLayout({ children }) {
  const headerList = await headers()
  const onJoinPage = headerList.get("x-join-page") === "1"
  const joinForm = headerList.get("x-join-form") === "1"
  const joinSession = Boolean((await cookies()).get("sv_join")?.value)
  const joinFooter = onJoinPage || joinSession
  const lang = joinLanguage(onJoinPage ? headerList.get("x-join-lang") : "de")
  const copy = joinCopy(lang)

  return (
    <html lang="de" translate={joinForm ? "no" : undefined}>
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.13.2/font/bootstrap-icons.min.css"
        />
      </head>
      <body className="d-flex flex-column min-vh-100 bg-light">
        <SiteHeader />
        <main className="container-xl px-3 py-3 py-md-4 flex-grow-1">
          {children}
        </main>
        <footer className="site-footer text-center text-secondary bg-white border-top">
          {joinFooter ? (
            <div>Schulverein des Gymnasiums Heidberg e.V.</div>
          ) : (
            <>
              <div className="d-none d-md-block">
                Schulverein des Gymnasiums Heidberg e.V. | Fritz-Schumacher-Allee
                200 | 22417 Hamburg
              </div>
              <div className="d-md-none">
                <div>Schulverein des Gymnasiums Heidberg e.V.</div>
                <div>Fritz-Schumacher-Allee 200, 22417 Hamburg</div>
              </div>
            </>
          )}
          <div>
            <a
              className="link-secondary"
              href="mailto:schulverein@gymnasium-heidberg.de"
            >
              schulverein@gymnasium-heidberg.de
            </a>
          </div>
          <JoinImpressum copy={copy} lang={lang} />
        </footer>
      </body>
    </html>
  )
}
