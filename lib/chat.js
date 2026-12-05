import { query } from "./db"
import { reportFailure } from "./failure"
import { decryptMember, encryptMember } from "./member-secret"
import { givenName } from "./names"

export function cleanChatText(value) {
  const text = String(value ?? "").replace(/\r\n/g, "\n").trim()
  if (!text || text.length > 500) return ""
  return text
}

export function arrivedNames(previous, online) {
  const people = Array.isArray(online) ? online : []
  const known = people.map((person) => (person ? person.id : undefined))
  if (!Array.isArray(previous)) return { known, names: [] }
  const seen = new Set(previous)
  const names = []
  for (const person of people) {
    const name = String(person && person.name != null ? person.name : "").trim()
    const id = person ? person.id : undefined
    if (!name || seen.has(id)) continue
    seen.add(id)
    names.push(name)
  }
  return { known, names }
}

export function onlineRoster(selfName, others) {
  const names = []
  const you = String(selfName ?? "").trim()
  if (you) names.push(`${you} (du)`)
  for (const person of Array.isArray(others) ? others : []) {
    const name = String(person && person.name != null ? person.name : "").trim()
    if (name) names.push(name)
  }
  return names.join(", ")
}

export function onlineNotice(names) {
  const list = names.filter(Boolean)
  if (list.length === 0) return ""
  if (list.length === 1) return `${list[0]} ist online.`
  if (list.length === 2) return `${list[0]} und ${list[1]} sind online.`
  return `${list.slice(0, -1).join(", ")} und ${list.at(-1)} sind online.`
}

export function chatTime(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}

export async function touchPresence(userId) {
  await query(
    `INSERT INTO presence (user_id, seen_at)
     VALUES ($1, NOW())
     ON CONFLICT (user_id) DO UPDATE SET seen_at = NOW()`,
    [userId],
  )
}

export async function listOnline(userId) {
  const { rows } = await query(
    `/* chat anwesend */
     SELECT u.id, u.name
     FROM presence p
     JOIN users u ON u.id = p.user_id
     WHERE p.user_id <> $1
       AND p.seen_at > NOW() - INTERVAL '20 seconds'
       AND u.join_link IS NOT TRUE
     ORDER BY u.name`,
    [userId],
  )
  return rows.map((row) => ({ id: row.id, name: givenName(row.name) }))
}

export async function listChatMessages() {
  const { rows } = await query(
    `/* chat nachrichten */
     SELECT c.id, u.name, c.body, c.created_at
     FROM chat_messages c
     JOIN users u ON u.id = c.user_id
     ORDER BY c.id DESC
     LIMIT 80`,
  )
  const messages = []
  for (const row of [...rows].reverse()) {
    try {
      const data = decryptMember(row.body)
      const text = cleanChatText(data?.text)
      if (!text) continue
      messages.push({
        id: row.id,
        name: givenName(row.name),
        at: chatTime(row.created_at),
        text,
      })
    } catch (error) {
      await reportFailure("chat lesen", error)
    }
  }
  return messages
}

export async function addChatMessage(userId, text) {
  await query(
    `INSERT INTO chat_messages (user_id, body) VALUES ($1, $2)`,
    [userId, encryptMember({ text })],
  )
}

export async function chatSnapshot(user, text) {
  await touchPresence(user.id)
  if (text != null) await addChatMessage(user.id, text)
  const online = await listOnline(user.id)
  const messages = await listChatMessages()
  return {
    self: givenName(user.name),
    online,
    notice: onlineNotice(online.map((person) => person.name)),
    messages,
  }
}
