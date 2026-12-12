import { query } from "./db"
import { reportFailure } from "./failure"
import { decryptMember, encryptMember } from "./member-secret"
import { givenName } from "./names"
import { chatTime, cleanChatText, onlineNotice } from "./chat-text"

export { arrivedNames, chatTime, cleanChatText, freshChatNotices, onlineNotice, onlineRoster } from "./chat-text"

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
        userId: row.user_id,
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

export async function removeChatMessage(id) {
  await query(`DELETE FROM chat_messages WHERE id = $1`, [id])
}

export async function chatSnapshot(user, text, deleteId) {
  await touchPresence(user.id)
  if (deleteId != null) await removeChatMessage(deleteId)
  else if (text != null) await addChatMessage(user.id, text)
  const online = await listOnline(user.id)
  const messages = await listChatMessages()
  return {
    self: givenName(user.name),
    selfId: user.id,
    online,
    notice: onlineNotice(online.map((person) => person.name)),
    messages,
  }
}
