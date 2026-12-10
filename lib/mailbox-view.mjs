import { sentMailLimit } from "./sent-mail.mjs"

export const mailboxHold = 1000

export function emailsHref(sentCount, inboxCount) {
  const params = new URLSearchParams()
  if (sentCount > 5) params.set("anzahl", String(sentCount))
  if (inboxCount > 5) params.set("eingang", String(inboxCount))
  const query = params.toString()
  return query ? `/emails?${query}` : "/emails"
}

export function mailboxSlice(folder, count) {
  const visible = sentMailLimit(count)
  const mails = Array.isArray(folder?.mails) ? folder.mails : []
  const next = sentMailLimit(visible + 5)
  const more = (mails.length > visible || Boolean(folder?.more)) && next > visible
  return {
    mails: mails.slice(0, visible),
    more,
    next,
    error: String(folder?.error ?? ""),
  }
}
