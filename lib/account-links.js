import { headers } from "next/headers"
import { areaLevel } from "./access"
import { loadAccounts } from "./board"

export async function requestOrigin() {
  const headerStore = await headers()
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host")
  const proto =
    headerStore.get("x-forwarded-proto") ??
    (host?.startsWith("localhost") ? "http" : "https")
  return `${proto}://${host}`
}

export async function accountLinks() {
  const accounts = await loadAccounts()
  return accounts.filter((account) => account.join_link !== true).map((account) => ({
    id: account.id,
    name: account.name,
    roleLabel: account.role_label,
    canWrite: account.can_write,
    membersAccess: account.members_access === "read" || account.members_access === "write"
      ? account.members_access
      : "none",
    documentsAccess: areaLevel(account, "documents_access") === "write" ? "write" : "read",
    changesAccess: areaLevel(account, "changes_access") === "none" ? "none" : "read",
    mailsAccess: areaLevel(account, "mails_access") === "write" ? "write" : "read",
    emailsAccess: areaLevel(account, "emails_access") === "none" ? "none" : "read",
    statsAccess: areaLevel(account, "stats_access") === "none" ? "none" : "read",
    hasVoted: account.has_voted,
    tokenActive: account.token_active,
    joinLink: account.join_link === true,
  }))
}
