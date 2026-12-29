import { canModerateChat } from './access';
import { query } from './db';
import { reportFailure } from './failure';
import { decryptMember, encryptMember } from './member-secret';
import { givenName } from './names';
import {
  chatCreatedAt,
  chatTime,
  cleanChatText,
  mentionRecipients,
  onlineNotice,
} from './chat-text';

export {
  arrivedNames,
  chatMentionParts,
  chatNoticeLine,
  chatCreatedAt,
  chatMessageTtlMs,
  chatTime,
  cleanChatText,
  freshChatMessages,
  freshChatNotices,
  mentionRecipients,
  mentionedUsers,
  onlineNotice,
  onlineRoster,
  typingLine,
} from './chat-text';

export async function touchPresence(userId) {
  await query(
    `INSERT INTO presence (user_id, seen_at)
     VALUES ($1, NOW())
     ON CONFLICT (user_id) DO UPDATE SET seen_at = NOW()`,
    [userId]
  );
}

export async function markTyping(userId) {
  await query(
    `INSERT INTO presence (user_id, seen_at, typing_at)
     VALUES ($1, NOW(), NOW())
     ON CONFLICT (user_id) DO UPDATE SET seen_at = NOW(), typing_at = NOW()`,
    [userId]
  );
}

export async function clearTyping(userId) {
  await query(`UPDATE presence SET typing_at = NULL WHERE user_id = $1`, [userId]);
}

export async function listTyping(userId) {
  const { rows } = await query(
    `/* chat tippt */
     SELECT u.name
     FROM presence p
     JOIN users u ON u.id = p.user_id
     WHERE p.user_id <> $1
       AND p.typing_at > NOW() - INTERVAL '3 seconds'
       AND u.join_link IS NOT TRUE
     ORDER BY u.name`,
    [userId]
  );
  return rows.map((row) => givenName(row.name)).filter(Boolean);
}

export async function listMentionNames() {
  const { rows } = await query(
    `/* chat vornamen */
     SELECT u.name
     FROM users u
     WHERE u.join_link IS NOT TRUE
     ORDER BY u.name`
  );
  const names = [];
  const seen = new Set();
  for (const row of rows) {
    const name = givenName(row.name);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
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
    [userId]
  );
  return rows.map((row) => ({ id: row.id, name: givenName(row.name) }));
}

export async function purgeExpiredChatMessages() {
  const result = await query(
    `DELETE FROM chat_messages WHERE created_at < NOW() - INTERVAL '5 minutes'`
  );
  return Number(result.rowCount ?? 0);
}

export async function chatRevision() {
  const messages = await query(
    `SELECT COALESCE(MAX(id), 0)::int AS n, COUNT(*)::int AS c
     FROM chat_messages
     WHERE created_at > NOW() - INTERVAL '5 minutes'`
  );
  const presence = await query(
    `SELECT COALESCE(EXTRACT(EPOCH FROM MAX(seen_at))::bigint, 0) AS n FROM presence`
  );
  return `${messages.rows[0]?.n ?? 0}-${messages.rows[0]?.c ?? 0}-${presence.rows[0]?.n ?? 0}`;
}

export async function listChatMessages(beforeId = null, limit = 50, afterId = null) {
  const cap = Math.min(100, Math.max(1, Number(limit) || 50));
  let sql = `
    /* chat nachrichten */
     SELECT c.id, c.user_id, u.name, c.body, c.created_at
     FROM chat_messages c
     JOIN users u ON u.id = c.user_id
     WHERE c.created_at > NOW() - INTERVAL '5 minutes'
  `;
  const params = [];
  if (afterId != null) {
    sql += ` AND c.id > $${params.length + 1}`;
    params.push(afterId);
    sql += ` ORDER BY c.id ASC LIMIT $${params.length + 1}`;
    params.push(cap);
  } else {
    if (beforeId != null) {
      sql += ` AND c.id < $${params.length + 1}`;
      params.push(beforeId);
    }
    sql += ` ORDER BY c.id DESC LIMIT $${params.length + 1}`;
    params.push(cap);
  }

  const { rows } = await query(sql, params);
  const ordered = afterId != null ? rows : [...rows].reverse();
  const messages = [];
  for (const row of ordered) {
    try {
      const data = decryptMember(row.body);
      const text = cleanChatText(data?.text);
      if (!text) continue;
      messages.push({
        id: row.id,
        userId: row.user_id,
        name: givenName(row.name),
        at: chatTime(row.created_at),
        createdAt: chatCreatedAt(row.created_at),
        text,
      });
    } catch (error) {
      await reportFailure('chat lesen', error);
    }
  }
  return messages;
}

export async function addChatMessage(userId, text) {
  const inserted = await query(
    `INSERT INTO chat_messages (user_id, body) VALUES ($1, $2) RETURNING id`,
    [userId, encryptMember({ text })]
  );
  const messageId = inserted.rows[0]?.id;
  if (messageId) await rememberMentions(userId, messageId, text);
}

async function rememberMentions(senderId, messageId, text) {
  const { rows } = await query(
    `/* chat namen */
     SELECT u.id, u.name
     FROM users u
     WHERE u.join_link IS NOT TRUE
       AND u.id <> $1
       AND NOT EXISTS (
         SELECT 1 FROM presence p
         WHERE p.user_id = u.id
           AND p.seen_at > NOW() - INTERVAL '20 seconds'
       )`,
    [senderId]
  );
  const people = rows.map((row) => ({ id: row.id, name: givenName(row.name) }));
  for (const person of mentionRecipients(text, people, senderId)) {
    await query(
      `INSERT INTO chat_mentions (user_id, message_id, sender_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, message_id) DO NOTHING`,
      [person.id, messageId, senderId]
    );
  }
}

export async function takeChatMentions(userId) {
  const { rows } = await query(
    `/* chat erwaehnungen */
     WITH due AS (
       DELETE FROM chat_mentions
       WHERE user_id = $1
       RETURNING id, sender_id
     )
     SELECT due.id, u.name
     FROM due
     JOIN users u ON u.id = due.sender_id
     ORDER BY due.id`,
    [userId]
  );
  const names = [];
  const seen = new Set();
  for (const row of rows) {
    const name = givenName(row.name);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

export async function removeChatMessage(id, user) {
  const found = await query(
    `/* chat loeschen */
     SELECT user_id FROM chat_messages WHERE id = $1`,
    [id]
  );
  const owner = found.rows[0]?.user_id;
  if (owner == null) return false;
  if (Number(owner) !== Number(user?.id) && !canModerateChat(user)) return false;
  await query(`DELETE FROM chat_messages WHERE id = $1`, [id]);
  return true;
}

export async function chatSnapshot(user, text, deleteId, options = {}) {
  await touchPresence(user.id);
  await purgeExpiredChatMessages();
  if (deleteId != null) await removeChatMessage(deleteId, user);
  else if (text != null) {
    await addChatMessage(user.id, text);
    await clearTyping(user.id);
  }
  const revision = await chatRevision();
  const match = String(options.ifNoneMatch ?? '')
    .trim()
    .replace(/^W\//, '')
    .replaceAll('"', '');
  if (match && match === revision && text == null && deleteId == null && options.afterId == null) {
    return { unchanged: true, revision };
  }
  const delta = options.afterId != null;
  const online = await listOnline(user.id);
  const messages = await listChatMessages(options.beforeId, options.limit, options.afterId);
  const mentions = options.deliverMentions ? await takeChatMentions(user.id) : [];
  const typing = await listTyping(user.id);
  const names = await listMentionNames();
  return {
    self: givenName(user.name),
    selfId: user.id,
    canModerate: canModerateChat(user),
    online,
    notice: onlineNotice(online.map((person) => person.name)),
    messages,
    mentions,
    typing,
    names,
    revision,
    delta,
  };
}
