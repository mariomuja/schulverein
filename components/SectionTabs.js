import { headers } from "next/headers"
import ChatGreeting from "./ChatGreeting"
import CourageBox from "./CourageBox"
import NewApplicationNotice from "./NewApplicationNotice"
import OnlineArrivalNotice from "./OnlineArrivalNotice"
import SectionTabLink from "./SectionTabLink"
import SentMailNotice from "./SentMailNotice"
import { noteAppUse } from "../lib/app-use"
import { canReadApplications, canReadChanges, canReadDocuments, canReadMails, canReadMembers, canReadSentMails, canReadStats } from "../lib/access"
import { getUser } from "../lib/auth"
import { givenName } from "../lib/names"

const tabs = [
  { id: "mitglieder", href: "/mitglieder", label: "Mitglieder" },
  { id: "antraege", href: "/", label: "Förderanträge" },
  { id: "dokumente", href: "/dokumente", label: "Dokumente" },
  { id: "aenderungen", href: "/aenderungen", label: "Änderungen" },
  { id: "vorlagen", href: "/vorlagen", label: "Vorlagen" },
  { id: "emails", href: "/emails", label: "eMails" },
  { id: "statistik", href: "/statistik", label: "Statistik" },
]

export default async function SectionTabs({ active }) {
  const user = await getUser()
  const onJoinPage = (await headers()).get("x-join-page") === "1"
  let freshMails = 0
  if (user) {
    const arrived = await noteAppUse(user.id)
    if (!onJoinPage && canReadSentMails(user)) freshMails = arrived
  }

  return (
    <>
      {onJoinPage ? null : <div id="sv-chat-message-notice" />}
      {user ? <ChatGreeting name={givenName(user.name)} /> : null}
      <CourageBox />
      {onJoinPage ? null : <NewApplicationNotice />}
      {onJoinPage ? null : <OnlineArrivalNotice />}
      {freshMails > 0 ? <SentMailNotice count={freshMails} /> : null}
      <ul className="nav nav-tabs flex-wrap mb-3">
        {tabs.filter((tab) => {
          if (tab.id === "mitglieder") return canReadMembers(user)
          if (tab.id === "antraege") return !user || canReadApplications(user)
          if (tab.id === "dokumente") return !user || canReadDocuments(user)
          if (tab.id === "vorlagen") return canReadMails(user)
          if (tab.id === "emails") return canReadSentMails(user)
          if (tab.id === "aenderungen") return canReadChanges(user)
          if (tab.id === "statistik") return canReadStats(user)
          return true
        }).map((tab) => (
          <li className="nav-item" key={tab.id}>
            <SectionTabLink
              className={`nav-link${active === tab.id ? " active" : ""}`}
              href={tab.href}
              current={active === tab.id}
            >
              {tab.label}
            </SectionTabLink>
          </li>
        ))}
      </ul>
    </>
  )
}
