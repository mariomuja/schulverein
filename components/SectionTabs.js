import { headers } from "next/headers"
import NewApplicationNotice from "./NewApplicationNotice"
import SectionTabLink from "./SectionTabLink"
import { canReadMembers } from "../lib/access"
import { getUser } from "../lib/auth"
import { givenName } from "../lib/names"

const tabs = [
  { id: "mitglieder", href: "/mitglieder", label: "Mitglieder" },
  { id: "antraege", href: "/", label: "Förderanträge" },
  { id: "protokolle", href: "/protokolle", label: "Dokumente" },
  { id: "aenderungen", href: "/aenderungen", label: "Änderungen" },
  { id: "vorlagen", href: "/vorlagen", label: "eMail Vorlagen" },
  { id: "statistik", href: "/statistik", label: "Statistik" },
]

export default async function SectionTabs({ active }) {
  const user = await getUser()
  const onJoinPage = (await headers()).get("x-join-page") === "1"

  return (
    <>
      {user ? (
        <p className="mb-2 small text-secondary">
          {givenName(user.name)}
          {user.role_label ? ` · ${user.role_label}` : ""}
        </p>
      ) : null}
      {onJoinPage ? null : <NewApplicationNotice />}
      <ul className="nav nav-tabs flex-wrap mb-3">
        {tabs.filter((tab) => (tab.id !== "mitglieder" && tab.id !== "vorlagen") || canReadMembers(user)).map((tab) => (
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
