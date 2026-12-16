import tls from 'node:tls';
import { revalidatePath } from 'next/cache';
import { query } from './db.js';
import { reportFailure } from './failure.js';
import { JOIN_FAILURE_MAIL_SUBJECT, isJoinFailureNoticeSubject } from './join-failure-notice.mjs';
import { formatGermanDateTime } from './money.js';

export function imapHost() {
  const configured = String(process.env.MAIL_IMAP_HOST ?? '').trim();
  if (configured) return configured;
  const smtp = String(process.env.MAIL_HOST ?? '')
    .trim()
    .toLowerCase();
  if (!smtp) return '';
  if (smtp.includes('gmail.com')) return 'imap.gmail.com';
  return `imap.${smtp.replace(/^(smtp|mail)\./, '')}`;
}

export function imapQuote(value) {
  return `"${String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')}"`;
}

export function decodeMimeWords(value) {
  const text = String(value ?? '');
  if (!text.includes('=?')) return text.trim();
  return text
    .replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (_, charset, encoding, data) => {
      const label = String(charset).toLowerCase() === 'iso-8859-1' ? 'latin1' : 'utf8';
      if (String(encoding).toUpperCase() === 'B')
        return Buffer.from(data, 'base64').toString(label);
      const expanded = String(data).replace(/_/g, ' ');
      const bytes = [];
      for (let index = 0; index < expanded.length; index += 1) {
        if (
          expanded[index] === '=' &&
          /^[0-9A-Fa-f]{2}/.test(expanded.slice(index + 1, index + 3))
        ) {
          bytes.push(parseInt(expanded.slice(index + 1, index + 3), 16));
          index += 2;
        } else bytes.push(expanded.charCodeAt(index) & 0xff);
      }
      return Buffer.from(bytes).toString(label);
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function decodeTransfer(text, encoding) {
  const value = String(text ?? '').replace(/\r\n/g, '\n');
  const kind = String(encoding ?? '').toLowerCase();
  if (kind === 'base64')
    return Buffer.from(value.replace(/\s/g, ''), 'base64').toString('utf8').trim();
  if (kind === 'quoted-printable') {
    const stripped = value.replace(/=\n/g, '');
    const bytes = [];
    for (let index = 0; index < stripped.length; index += 1) {
      if (stripped[index] === '=' && /^[0-9A-Fa-f]{2}/.test(stripped.slice(index + 1, index + 3))) {
        bytes.push(parseInt(stripped.slice(index + 1, index + 3), 16));
        index += 2;
      } else bytes.push(stripped.charCodeAt(index) & 0xff);
    }
    return Buffer.from(bytes).toString('utf8').trim();
  }
  return value.trim();
}

export function parseImapList(input) {
  let index = 0;
  const text = String(input ?? '');
  const skip = () => {
    while (text[index] === ' ') index += 1;
  };
  const parse = () => {
    skip();
    const char = text[index];
    if (char === '(') {
      index += 1;
      const items = [];
      while (index < text.length && text[index] !== ')') {
        items.push(parse());
        skip();
      }
      if (text[index] === ')') index += 1;
      return items;
    }
    if (char === '"') {
      index += 1;
      let value = '';
      while (index < text.length && text[index] !== '"') {
        if (text[index] === '\\' && index + 1 < text.length) {
          value += text[index + 1];
          index += 2;
          continue;
        }
        value += text[index];
        index += 1;
      }
      if (text[index] === '"') index += 1;
      return value;
    }
    if (
      text.slice(index, index + 3).toUpperCase() === 'NIL' &&
      !/[A-Za-z0-9_]/.test(text[index + 3] ?? '')
    ) {
      index += 3;
      return null;
    }
    let value = '';
    while (
      index < text.length &&
      text[index] !== ' ' &&
      text[index] !== ')' &&
      text[index] !== '('
    ) {
      value += text[index];
      index += 1;
    }
    if (/^\d+$/.test(value)) return Number(value);
    return value;
  };
  return parse();
}

export function readHeaders(raw) {
  const headers = {};
  const unfolded = String(raw ?? '').replace(/\r?\n[ \t]+/g, ' ');
  for (const line of unfolded.split(/\r?\n/)) {
    const match = line.match(/^([^:]+):\s*(.*)$/);
    if (match) headers[match[1].toLowerCase()] = match[2];
  }
  return headers;
}

export function textFromPart(raw, encoding) {
  const source = String(raw ?? '').replace(/\r\n/g, '\n');
  const splitAt = source.indexOf('\n\n');
  const head = splitAt >= 0 ? source.slice(0, splitAt) : '';
  if (splitAt >= 0 && /^[\w-]+:/m.test(head)) {
    const headers = readHeaders(head);
    const body = source.slice(splitAt + 2);
    const type = headers['content-type'] ?? '';
    const boundary = /boundary="?([^";\s]+)"?/i.exec(type)?.[1] ?? '';
    if (boundary) {
      let html = '';
      for (const piece of body.split(`--${boundary}`)) {
        const part = piece.replace(/^\n/, '');
        if (!part.trim() || part.trim() === '--') continue;
        const nestedHead = part.split('\n\n')[0];
        const nestedType = /content-type:\s*([^\n]+)/i.exec(nestedHead)?.[1] ?? '';
        const nested = textFromPart(part, '');
        if (/text\/plain/i.test(nestedType) && nested) return nested;
        if (!html && /text\/html/i.test(nestedType)) html = nested;
      }
      return html;
    }
    const decoded = decodeTransfer(body, headers['content-transfer-encoding'] || encoding);
    if (/text\/html/i.test(type))
      return decoded
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return decoded;
  }
  return decodeTransfer(source, encoding);
}

function parameterName(params) {
  if (!Array.isArray(params)) return '';
  for (let index = 0; index < params.length - 1; index += 2) {
    const key = String(params[index] ?? '').toUpperCase();
    if ((key === 'NAME' || key === 'FILENAME') && params[index + 1])
      return String(params[index + 1]);
  }
  return '';
}

function dispositionName(part) {
  for (const item of part) {
    if (!Array.isArray(item)) continue;
    const kind = String(item[0] ?? '').toUpperCase();
    if (kind === 'ATTACHMENT' || kind === 'INLINE') return parameterName(item[1]);
  }
  return '';
}

function walkStructure(part, path, found) {
  if (!Array.isArray(part) || part.length === 0) return;
  if (Array.isArray(part[0])) {
    let index = 0;
    for (const child of part) {
      if (!Array.isArray(child)) break;
      index += 1;
      walkStructure(child, path ? `${path}.${index}` : String(index), found);
    }
    return;
  }
  const type = String(part[0] ?? '').toUpperCase();
  const subtype = String(part[1] ?? '').toUpperCase();
  const name = parameterName(part[2]) || dispositionName(part);
  if (name) found.attachments.push(decodeMimeWords(name));
  if (name || type !== 'TEXT') return;
  const chosen = { path: path || '1', encoding: String(part[5] ?? '7bit') };
  if (subtype === 'PLAIN' && !found.plain) found.plain = chosen;
  else if (subtype === 'HTML' && !found.html) found.html = chosen;
}

export function describeStructure(structure) {
  const found = { plain: null, html: null, attachments: [] };
  walkStructure(structure, '', found);
  const chosen = found.plain ?? found.html;
  return {
    textPath: chosen?.path ?? '',
    encoding: chosen?.encoding ?? '7bit',
    attachments: found.attachments,
  };
}

function mailboxToken(line) {
  const quoted = String(line ?? '').match(/"([^"]*)"\s*$/);
  if (quoted) return quoted[1];
  const plain = String(line ?? '').match(/\s(\S+)\s*$/);
  return plain ? plain[1] : '';
}

export function sentMailboxName(lines) {
  let fallback = '';
  for (const line of Array.isArray(lines) ? lines : []) {
    const mailbox = mailboxToken(line);
    if (!mailbox) continue;
    if (/\\Sent\b/i.test(line)) return mailbox;
    if (!fallback && /sent|gesendet/i.test(mailbox)) fallback = mailbox;
  }
  return fallback;
}

export function mailboxExists(lines) {
  for (const line of Array.isArray(lines) ? lines : []) {
    const match = String(line).match(/(?:^|\s)(\d+) EXISTS\b/i);
    if (match) return Number(match[1]);
  }
  return 0;
}

function uidFromFetch(line) {
  const match = String(line).match(/\bUID (\d+)/);
  return match ? Number(match[1]) : 0;
}

export async function fetchRecent(session, mailbox, size) {
  const selected = await session.command(`SELECT ${imapQuote(mailbox)}`);
  const exists = mailboxExists(selected);
  const count = Math.min(size, exists);
  if (count < 1) return { messages: [], more: false };
  const start = exists - count + 1;
  const fetched = await session.command(
    `FETCH ${start}:${exists} (UID BODY.PEEK[HEADER] BODYSTRUCTURE BODY.PEEK[1])`
  );
  const messages = [];
  for (const line of fetched) {
    if (!String(line).includes('FETCH')) continue;
    const uid = uidFromFetch(line);
    if (!uid) continue;
    messages.push(messageFromFetch(uid, [line], mailbox));
  }
  return { messages, more: exists > size };
}

export function searchUids(lines) {
  const source = Array.isArray(lines) ? lines : [];
  const row = source.find((line) => String(line).toUpperCase().includes('SEARCH'));
  if (!row) return [];
  return String(row)
    .split(/\s+/)
    .map(Number)
    .filter((uid) => Number.isInteger(uid) && uid > 0);
}

function sectionText(source, name) {
  const text = String(source);
  const match = text.match(new RegExp(`BODY\\[${name}\\] \\{(\\d+)\\}\\r\\n`, 'i'));
  if (!match) return '';
  const start = match.index + match[0].length;
  const offset = Buffer.byteLength(text.slice(0, start));
  return Buffer.from(text)
    .subarray(offset, offset + Number(match[1]))
    .toString('utf8');
}

function mailText(value) {
  return String(value ?? '').replace(/\r?\n\)$/, '');
}

function structureFrom(source) {
  const marker = 'BODYSTRUCTURE (';
  const at = String(source).toUpperCase().indexOf(marker);
  if (at < 0) return null;
  return parseImapList(String(source).slice(at + 'BODYSTRUCTURE '.length));
}

export function messageFromFetch(uid, lines, mailbox) {
  const source = (Array.isArray(lines) ? lines : []).join('\n');
  if (!source.includes('FETCH')) return null;
  const headers = readHeaders(sectionText(source, 'HEADER'));
  const described = describeStructure(structureFrom(source));
  const sentAt = headers.date ? new Date(headers.date) : null;
  return {
    mailbox: String(mailbox ?? ''),
    uid: Number(uid),
    messageId: decodeMimeWords(headers['message-id'] ?? '').slice(0, 500),
    sentAt: sentAt && !Number.isNaN(sentAt.getTime()) ? sentAt.toISOString() : null,
    subject: decodeMimeWords(headers.subject ?? '').slice(0, 500),
    sender: decodeMimeWords(headers.from ?? '').slice(0, 500),
    recipient: decodeMimeWords(headers.to ?? '').slice(0, 2000),
    copyTo: decodeMimeWords(headers.cc ?? '').slice(0, 2000),
    body: textFromPart(sectionText(source, '1'), described.encoding).slice(0, 100000),
    attachments: described.attachments,
  };
}

export function createImapSession(socket) {
  let buffer = Buffer.alloc(0);
  let pending = 0;
  let current = '';
  const lines = [];
  let waiter = null;
  let failed = null;
  let tag = 0;

  const wake = () => {
    if (!waiter) return;
    const resolve = waiter;
    waiter = null;
    resolve();
  };

  const consume = () => {
    while (true) {
      if (pending > 0) {
        if (buffer.length < pending) return;
        current += buffer.subarray(0, pending).toString('utf8');
        buffer = buffer.subarray(pending);
        pending = 0;
        continue;
      }
      const end = buffer.indexOf('\r\n');
      if (end < 0) return;
      const line = buffer.subarray(0, end).toString('utf8');
      buffer = buffer.subarray(end + 2);
      const literal = line.match(/\{(\d+)\}$/);
      if (literal) {
        current += `${line}\r\n`;
        pending = Number(literal[1]);
        continue;
      }
      lines.push(current + line);
      current = '';
      wake();
    }
  };

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))]);
    consume();
  });
  socket.on('error', (error) => {
    failed = error;
    wake();
  });
  socket.on('end', () => {
    failed = failed ?? new Error('Verbindung beendet');
    wake();
  });

  return {
    async line() {
      if (!lines.length && !failed) {
        await new Promise((resolve) => {
          waiter = resolve;
        });
      }
      if (lines.length) return lines.shift();
      throw failed;
    },
    write(text) {
      socket.write(text);
    },
    async command(text) {
      tag += 1;
      const id = `A${tag}`;
      this.write(`${id} ${text}\r\n`);
      const untagged = [];
      while (true) {
        const line = await this.line();
        if (line.startsWith(`${id} `)) {
          if (!/\bOK\b/i.test(line)) throw new Error(line);
          return untagged;
        }
        untagged.push(line);
      }
    },
  };
}

function presentMail(message) {
  return {
    id: message.uid,
    sentAt: formatGermanDateTime(message.sentAt),
    subject: message.subject,
    sender: message.sender,
    recipient: message.recipient,
    copyTo: message.copyTo,
    body: mailText(message.body),
    attachments: message.attachments,
  };
}

function stamp(message) {
  const time = Date.parse(message.sentAt ?? '');
  return Number.isFinite(time) ? time : 0;
}

function byNewest(left, right) {
  const delta = stamp(right) - stamp(left);
  if (delta !== 0) return delta;
  return right.uid - left.uid;
}

export async function pullSent(session, user, password, known) {
  const seen = known instanceof Set ? known : new Set();
  const greeting = await session.line();
  if (!greeting || !/\bOK\b/i.test(greeting)) throw new Error('IMAP-Begrüßung fehlt');
  await session.command(`LOGIN ${imapQuote(user)} ${imapQuote(password)}`);
  const mailbox = sentMailboxName(await session.command('LIST "" "*"'));
  if (!mailbox) throw new Error('Gesendet-Ordner fehlt');
  await session.command(`SELECT ${imapQuote(mailbox)}`);
  const uids = searchUids(await session.command('UID SEARCH ALL'))
    .filter((uid) => !seen.has(uid))
    .slice(-50);
  const messages = [];
  for (const uid of uids) {
    const fetched = await session.command(
      `UID FETCH ${uid} (BODY.PEEK[HEADER] BODYSTRUCTURE BODY.PEEK[1])`
    );
    const message = messageFromFetch(uid, fetched, mailbox);
    if (message) messages.push(message);
  }
  try {
    await session.command('LOGOUT');
  } catch {
    // Der Ordner ist bereits gelesen.
  }
  return messages;
}

export function openImap(host) {
  const port = Number(process.env.MAIL_IMAP_PORT || 993);
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port, servername: host }, () => resolve(socket));
    socket.once('error', reject);
  });
}

function parseAttachments(value) {
  if (Array.isArray(value)) return value.map((item) => String(item)).filter(Boolean);
  try {
    const parsed = JSON.parse(String(value ?? '[]'));
    return Array.isArray(parsed) ? parsed.map((item) => String(item)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function sentMailLimit(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 5) return 5;
  return Math.min(count, 1000);
}

export async function deleteImapMessage(folder, uid, open = openImap) {
  const place = folder === 'inbox' ? 'inbox' : folder === 'sent' ? 'sent' : '';
  const target = Number(uid);
  if (!place || !Number.isInteger(target) || target < 1) return { ok: false, error: 'ungueltig' };
  const user = String(process.env.MAIL_USER ?? '').trim();
  const password = String(process.env.MAIL_PASSWORD ?? '');
  const host = imapHost();
  if (!user || !password || !host) return { ok: false, error: 'konfiguration' };
  let socket;
  try {
    socket = await open(host);
    const session = createImapSession(socket);
    const greeting = await session.line();
    if (!greeting || !/\bOK\b/i.test(greeting)) throw new Error('IMAP-Begrüßung fehlt');
    await session.command(`LOGIN ${imapQuote(user)} ${imapQuote(password)}`);
    let mailbox = 'INBOX';
    if (place === 'sent') {
      mailbox = sentMailboxName(await session.command('LIST "" "*"'));
      if (!mailbox) throw new Error('Gesendet-Ordner fehlt');
    }
    await session.command(`SELECT ${imapQuote(mailbox)}`);
    await session.command(`UID STORE ${target} +FLAGS.SILENT (\\Deleted)`);
    try {
      await session.command(`UID EXPUNGE ${target}`);
    } catch {
      await session.command('EXPUNGE');
    }
    try {
      await session.command('LOGOUT');
    } catch {
      // Die Mail ist bereits gelöscht.
    }
    if (place === 'sent') {
      try {
        await query(`UPDATE sent_mails SET hidden = TRUE WHERE mailbox = $1 AND uid = $2`, [
          mailbox,
          target,
        ]);
      } catch (error) {
        await reportFailure('gesendete mails', error);
      }
    }
    return { ok: true, error: '' };
  } catch (error) {
    await reportFailure(place === 'inbox' ? 'posteingang' : 'gesendete mails', error);
    return { ok: false, error: 'loeschen' };
  } finally {
    if (typeof socket?.end === 'function') socket.end();
  }
}

export async function readSentMailbox(limit = 10, open = openImap) {
  const size = sentMailLimit(limit);
  const user = String(process.env.MAIL_USER ?? '').trim();
  const password = String(process.env.MAIL_PASSWORD ?? '');
  const host = imapHost();
  if (!user || !password || !host) return { mails: [], more: false, error: 'konfiguration' };
  let socket;
  try {
    socket = await open(host);
    const session = createImapSession(socket);
    const greeting = await session.line();
    if (!greeting || !/\bOK\b/i.test(greeting)) throw new Error('IMAP-Begrüßung fehlt');
    await session.command(`LOGIN ${imapQuote(user)} ${imapQuote(password)}`);
    const mailbox = sentMailboxName(await session.command('LIST "" "*"'));
    if (!mailbox) throw new Error('Gesendet-Ordner fehlt');
    // Over-fetch so self-notify failure mails can be skipped without emptying the page.
    const window = Math.min(Math.max(size + 50, size), 1000);
    const { messages, more: rawMore } = await fetchRecent(session, mailbox, window);
    try {
      await session.command('LOGOUT');
    } catch {
      // Der Ordner ist bereits gelesen.
    }
    const visible = messages
      .filter((message) => message && !isJoinFailureNoticeSubject(message.subject))
      .sort(byNewest);
    return {
      mails: visible.slice(0, size).map(presentMail),
      more: visible.length > size || rawMore,
      error: '',
    };
  } catch (error) {
    await reportFailure('gesendete mails', error);
    return { mails: [], more: false, error: 'abruf' };
  } finally {
    if (typeof socket?.end === 'function') socket.end();
  }
}

export async function listSentMails(limit = 10) {
  const size = sentMailLimit(limit);
  try {
    const result = await query(
      `SELECT id, sent_at, subject, sender, recipient, copy_to, body, attachments
       FROM sent_mails
       WHERE NOT hidden
         AND NOT (
           trim(coalesce(subject, '')) = $2
           OR trim(coalesce(subject, '')) LIKE $2 || ';%'
         )
       ORDER BY sent_at DESC NULLS LAST, id DESC
       LIMIT $1`,
      [size + 1, JOIN_FAILURE_MAIL_SUBJECT]
    );
    return {
      mails: result.rows.slice(0, size).map((row) => ({
        id: row.id,
        sentAt: formatGermanDateTime(row.sent_at),
        subject: row.subject ?? '',
        sender: row.sender ?? '',
        recipient: row.recipient ?? '',
        copyTo: row.copy_to ?? '',
        body: mailText(row.body),
        attachments: parseAttachments(row.attachments),
      })),
      more: result.rows.length > size,
    };
  } catch (error) {
    await reportFailure('gesendete mails', error);
    return { mails: [], more: false };
  }
}

async function knownUids() {
  const result = await query('SELECT uid FROM sent_mails');
  return new Set(result.rows.map((row) => Number(row.uid)));
}

async function storeSent(message) {
  const hidden = isJoinFailureNoticeSubject(message.subject);
  await query(
    `INSERT INTO sent_mails (
      mailbox, uid, message_id, sent_at, subject, sender, recipient, copy_to, body, attachments, hidden
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    ON CONFLICT (mailbox, uid) DO UPDATE SET
      message_id = EXCLUDED.message_id,
      sent_at = EXCLUDED.sent_at,
      subject = EXCLUDED.subject,
      sender = EXCLUDED.sender,
      recipient = EXCLUDED.recipient,
      copy_to = EXCLUDED.copy_to,
      body = EXCLUDED.body,
      attachments = EXCLUDED.attachments,
      hidden = EXCLUDED.hidden OR sent_mails.hidden`,
    [
      message.mailbox,
      message.uid,
      message.messageId,
      message.sentAt,
      message.subject,
      message.sender,
      message.recipient,
      message.copyTo,
      message.body,
      JSON.stringify(message.attachments),
      hidden,
    ]
  );
}

export async function syncSentMailbox(open = openImap) {
  const user = String(process.env.MAIL_USER ?? '').trim();
  const password = String(process.env.MAIL_PASSWORD ?? '');
  const host = imapHost();
  if (!user || !password || !host) return { stored: 0, error: 'konfiguration' };
  let socket;
  try {
    socket = await open(host);
    const messages = await pullSent(createImapSession(socket), user, password, await knownUids());
    for (const message of messages) await storeSent(message);
    if (messages.length > 0) revalidatePath('/emails');
    return { stored: messages.length, error: '' };
  } catch (error) {
    await reportFailure('gesendete mails', error);
    return { stored: 0, error: 'abruf' };
  } finally {
    if (typeof socket?.end === 'function') socket.end();
  }
}

/**
 * Lists distinct subjects in the recent Sent window that contain `match`
 * (case-insensitive). Used by the mail API before a subject purge.
 */
export async function findSentSubjectsMatching(match, limit = 200, open = openImap) {
  const needle = String(match ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .toLocaleLowerCase('de');
  if (!needle) return { subjects: [], error: '' };
  const loaded = await readSentMailbox(limit, open);
  if (loaded.error) return { subjects: [], error: loaded.error };
  const counts = new Map();
  for (const mail of loaded.mails) {
    const subject = String(mail.subject ?? '');
    if (!subject.toLocaleLowerCase('de').includes(needle)) continue;
    counts.set(subject, (counts.get(subject) ?? 0) + 1);
  }
  return {
    subjects: [...counts.entries()].map(([subject, count]) => ({ subject, count })),
    error: '',
  };
}

/**
 * Finds Sent subjects containing `match`, then deletes each via IMAP SUBJECT search.
 */
export async function purgeSentMailsMatching(match, open = openImap) {
  const found = await findSentSubjectsMatching(match, 500, open);
  if (found.error) return { deleted: 0, subjects: [], error: found.error };
  let deleted = 0;
  const subjects = [];
  for (const row of found.subjects) {
    const result = await purgeSentMailsBySubject(row.subject, open);
    deleted += Number(result.deleted ?? 0);
    subjects.push({ subject: row.subject, deleted: result.deleted, error: result.error });
    if (result.error) return { deleted, subjects, error: result.error };
  }
  return { deleted, subjects, error: '' };
}

/**
 * Deletes Sent-folder messages whose subject matches (IMAP SUBJECT search)
 * and hides matching rows in sent_mails. Used to clear invitation spam
 * after a failed per-recipient send.
 */
export async function purgeSentMailsBySubject(subject, open = openImap) {
  const needle = String(subject ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 200);
  if (!needle) return { deleted: 0, error: '' };
  const user = String(process.env.MAIL_USER ?? '').trim();
  const password = String(process.env.MAIL_PASSWORD ?? '');
  const host = imapHost();
  if (!user || !password || !host) return { deleted: 0, error: 'konfiguration' };
  let socket;
  let deleted = 0;
  try {
    socket = await open(host);
    const session = createImapSession(socket);
    const greeting = await session.line();
    if (!greeting || !/\bOK\b/i.test(greeting)) throw new Error('IMAP-Begrüßung fehlt');
    await session.command(`LOGIN ${imapQuote(user)} ${imapQuote(password)}`);
    const mailbox = sentMailboxName(await session.command('LIST "" "*"'));
    if (!mailbox) throw new Error('Gesendet-Ordner fehlt');
    await session.command(`SELECT ${imapQuote(mailbox)}`);
    const quoted = needle.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const uids = searchUids(await session.command(`UID SEARCH SUBJECT "${quoted}"`));
    if (uids.length > 0) {
      const list = uids.join(',');
      await session.command(`UID STORE ${list} +FLAGS.SILENT (\\Deleted)`);
      try {
        await session.command('EXPUNGE');
      } catch {
        // Ordner ist bereits bereinigt.
      }
      deleted = uids.length;
    }
    try {
      await session.command('LOGOUT');
    } catch {
      // Verbindung wird geschlossen.
    }
    await query(
      `UPDATE sent_mails
       SET hidden = TRUE
       WHERE NOT hidden
         AND (
           trim(coalesce(subject, '')) = $1
           OR trim(coalesce(subject, '')) LIKE $1 || ';%'
         )`,
      [needle]
    );
    if (deleted > 0) revalidatePath('/emails');
    return { deleted, error: '' };
  } catch (error) {
    await reportFailure('gesendete mails', error);
    return { deleted, error: 'loeschen' };
  } finally {
    if (typeof socket?.end === 'function') socket.end();
  }
}
