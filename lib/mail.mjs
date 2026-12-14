import net from 'net';
import tls from 'tls';
import { randomBytes } from 'crypto';
import { logMail } from './db.js';
import { hideIbans } from './iban.mjs';
import { clubName } from './mail-templates.mjs';
import { reportFailure } from './failure.js';
import { composeTextGap } from './mail-compose.mjs';
import { syncSentMailbox } from './sent-mail.mjs';

const emailPattern = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

function oneLine(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

function quotedName(value) {
  const name = oneLine(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${name}"`;
}

function quotedPrintable(text) {
  const normalized = String(text).replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
  const lines = [];
  for (const source of normalized.split('\r\n')) {
    const bytes = [...Buffer.from(source, 'utf8')];
    let encoded = '';
    bytes.forEach((byte, index) => {
      const plain = byte >= 33 && byte <= 126 && byte !== 61;
      const keepSpace = byte === 32 && index !== bytes.length - 1;
      const piece =
        plain || keepSpace
          ? String.fromCharCode(byte)
          : `=${byte.toString(16).toUpperCase().padStart(2, '0')}`;
      if (encoded.length + piece.length > 75) {
        lines.push(`${encoded}=`);
        encoded = '';
      }
      encoded += piece;
    });
    lines.push(encoded);
  }
  return lines.join('\r\n');
}

function attachmentFile(attachment) {
  if (!attachment?.content) return null;
  const filename = oneLine(attachment.filename).replace(/["\\]/g, '') || 'Anhang';
  const contentType = oneLine(attachment.contentType) || 'application/octet-stream';
  const encoded = attachment.content
    .toString('base64')
    .replace(/.{1,76}/g, '$&\r\n')
    .trim();
  return { filename, contentType, encoded };
}

function mailAttachments(message) {
  if (Array.isArray(message.attachments) && message.attachments.length) {
    return message.attachments.map(attachmentFile).filter(Boolean);
  }
  const single = attachmentFile(message.attachment);
  return single ? [single] : [];
}

function textPart(text) {
  return [
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    quotedPrintable(text),
  ];
}

function htmlPart(html) {
  return [
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    quotedPrintable(html),
  ];
}

function alternativeBody(text, html) {
  const boundary = `----schulverein-alt-${randomBytes(12).toString('hex')}`;
  return [
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    ...textPart(text),
    `--${boundary}`,
    ...htmlPart(html),
    `--${boundary}--`,
    '',
  ];
}

function mailBody({ from, to, cc, subject, text, html, attachment, attachments }) {
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;
  const headers = [`From: ${quotedName(clubName)} <${from}>`, `To: ${to}`];
  if (cc) headers.push(`Cc: ${cc}`);
  headers.push(
    `Subject: ${encodedSubject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${randomBytes(16).toString('hex')}@schulverein.vercel.app>`,
    'MIME-Version: 1.0'
  );
  const htmlBody = String(html ?? '').trim();
  const files = mailAttachments({ attachment, attachments });
  if (!files.length && !htmlBody) {
    return [...headers, ...textPart(text)].join('\r\n').replace(/^\./gm, '..');
  }
  if (!files.length && htmlBody) {
    return [...headers, ...alternativeBody(text, htmlBody)].join('\r\n').replace(/^\./gm, '..');
  }
  const boundary = `----schulverein-${randomBytes(16).toString('hex')}`;
  const parts = [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
  ];
  if (htmlBody) parts.push(...alternativeBody(text, htmlBody));
  else parts.push(...textPart(text));
  for (const file of files) {
    parts.push(
      `--${boundary}`,
      `Content-Type: ${file.contentType}`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${file.filename}"`,
      '',
      file.encoded
    );
  }
  parts.push(`--${boundary}--`, '');
  return parts.join('\r\n').replace(/^\./gm, '..');
}

function smtpTimeout(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function cleanDetail(value) {
  return hideIbans(
    String(value ?? '')
      .replace(/[\u0000-\u001f]+/g, ' ') // eslint-disable-line no-control-regex
      .replace(/\s+/g, ' ')
      .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[mail]')
  ).slice(0, 160);
}

function copyAddress(message, recipient) {
  const copy = oneLine(message.cc);
  if (!emailPattern.test(copy)) return '';
  if (copy.toLocaleLowerCase('de') === recipient.toLocaleLowerCase('de')) return '';
  return copy;
}

function maskRecipient(value) {
  const email = oneLine(value);
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1) return '-';
  return `${email.slice(0, 1)}***@${email.slice(at + 1).toLowerCase()}`.slice(0, 80);
}

function transientCode(code) {
  const value = String(code ?? '');
  if (value === 'timeout' || value === 'socket') return true;
  if (
    [
      'ECONNRESET',
      'ETIMEDOUT',
      'ECONNREFUSED',
      'EPIPE',
      'ENOTFOUND',
      'EAI_AGAIN',
      'ECONNABORTED',
    ].includes(value)
  ) {
    return true;
  }
  const number = Number(value);
  return number === 421 || number === 450 || number === 451 || number === 452;
}

function mailError(stage, code, detail) {
  const smtpCode = String(code || '-').slice(0, 15);
  const error = new Error(
    [stage, smtpCode, cleanDetail(detail)].filter(Boolean).join(' ').slice(0, 180)
  );
  error.code = smtpCode;
  error.stage = stage;
  error.retry = transientCode(smtpCode) || stage === 'connect' || stage === 'starttls';
  return error;
}

function readReply(socket, stage, timeoutMs = smtpTimeout('MAIL_REPLY_TIMEOUT_MS', 12000)) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let buffer = '';
    const timer = setTimeout(
      () => finish(() => reject(mailError(stage, 'timeout', 'keine antwort'))),
      timeoutMs
    );
    function onData(chunk) {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/).filter((line) => line.length > 0);
      const last = lines[lines.length - 1];
      if (!last || last.length < 4 || last[3] === '-') return;
      const code = Number(last.slice(0, 3));
      if (!Number.isInteger(code)) {
        finish(() => reject(mailError(stage, 'antwort', 'unlesbar')));
        return;
      }
      finish(() => resolve({ code, text: cleanDetail(lines.join(' ')) }));
    }
    function onError(error) {
      finish(() =>
        reject(mailError(stage, error?.code || 'socket', error?.message || 'verbindung'))
      );
    }
    function finish(done) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.off('data', onData);
      socket.off('error', onError);
      done();
    }
    socket.on('data', onData);
    socket.on('error', onError);
  });
}

async function talk(socket, line, accepted, stage) {
  const pending = readReply(socket, stage);
  if (line != null) socket.write(`${line}\r\n`);
  const reply = await pending;
  if (!accepted.includes(reply.code)) throw mailError(stage, String(reply.code), reply.text);
  return reply;
}

function openSocket(host, port) {
  return new Promise((resolve, reject) => {
    const secure = port === 465;
    const socket = secure
      ? tls.connect({ host, port, servername: host })
      : net.connect({ host, port });
    const timer = setTimeout(
      () => {
        socket.destroy();
        reject(mailError('connect', 'timeout', 'keine verbindung'));
      },
      smtpTimeout('MAIL_CONNECT_TIMEOUT_MS', 12000)
    );
    socket.once('error', (error) => {
      clearTimeout(timer);
      reject(mailError('connect', error?.code || 'socket', error?.message || 'verbindung'));
    });
    socket.once(secure ? 'secureConnect' : 'connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
  });
}

function upgrade(socket, host) {
  return new Promise((resolve, reject) => {
    const secure = tls.connect({ socket, servername: host });
    const timer = setTimeout(
      () => {
        secure.destroy();
        reject(mailError('starttls', 'timeout', 'keine verbindung'));
      },
      smtpTimeout('MAIL_CONNECT_TIMEOUT_MS', 12000)
    );
    secure.once('error', (error) => {
      clearTimeout(timer);
      reject(mailError('starttls', error?.code || 'socket', error?.message || 'verbindung'));
    });
    secure.once('secureConnect', () => {
      clearTimeout(timer);
      resolve(secure);
    });
  });
}

function writeAll(socket, data) {
  return new Promise((resolve, reject) => {
    socket.write(data, 'utf8', (error) =>
      error
        ? reject(mailError('data', error.code || 'write', error.message || 'schreiben'))
        : resolve()
    );
  });
}

function mailConfig() {
  const host = String(process.env.MAIL_HOST ?? '').trim();
  const user = String(process.env.MAIL_USER ?? '').trim();
  const password = String(process.env.MAIL_PASSWORD ?? '');
  const from = String(process.env.MAIL_FROM ?? user).trim();
  const port = Number(process.env.MAIL_PORT || 587);
  if (!host || !user || !password || !emailPattern.test(from)) return null;
  return { host, user, password, from, port };
}

function purposeOf(messages) {
  const purpose = messages.find((message) => message?.purpose)?.purpose;
  return String(purpose ?? 'mail');
}

async function noteMail(entry) {
  await logMail({
    purpose: entry.purpose,
    outcome: entry.outcome,
    stage: entry.stage,
    smtpCode: entry.smtpCode,
    detail: cleanDetail(entry.detail),
    recipientMask: entry.recipientMask,
  });
}

async function deliver(messages) {
  const config = mailConfig();
  const purpose = purposeOf(messages);
  const results = [];
  if (!config) {
    await noteMail({
      purpose,
      outcome: 'konfiguration',
      stage: 'config',
      smtpCode: '-',
      detail: 'Der Mailserver ist nicht eingerichtet.',
      recipientMask: '-',
    });
    return messages.map(() => ({ ok: false, retry: false }));
  }
  let socket;
  let connectionRetry = false;
  try {
    socket = await openSocket(config.host, config.port);
    await talk(socket, null, [220], 'greeting');
    await talk(socket, 'EHLO schulverein.vercel.app', [250], 'ehlo');
    let channel = socket;
    if (config.port !== 465) {
      await talk(socket, 'STARTTLS', [220], 'starttls');
      channel = await upgrade(socket, config.host);
      await talk(channel, 'EHLO schulverein.vercel.app', [250], 'ehlo');
    }
    await talk(channel, 'AUTH LOGIN', [334], 'auth');
    await talk(channel, Buffer.from(config.user, 'utf8').toString('base64'), [334], 'auth');
    await talk(channel, Buffer.from(config.password, 'utf8').toString('base64'), [235], 'auth');
    for (const message of messages) {
      const composed = Array.isArray(message.rcpts) && message.rcpts.length > 0;
      const recipient = composed ? oneLine(message.rcpts[0]) : oneLine(message.to);
      const subject = oneLine(message.subject).slice(0, 200);
      const text = String(message.text ?? '');
      const html = String(message.html ?? '');
      const messagePurpose = String(message.purpose ?? purpose);
      const rcpts = composed
        ? message.rcpts.filter((entry) => emailPattern.test(oneLine(entry)))
        : [recipient];
      if (!rcpts.length || !subject || !text.trim()) {
        await noteMail({
          purpose: messagePurpose,
          outcome: 'angaben',
          stage: 'empfaenger',
          smtpCode: '-',
          detail: 'Empfänger, Betreff oder Text fehlt.',
          recipientMask: maskRecipient(recipient),
        });
        results.push({ ok: false, retry: false });
        continue;
      }
      if (!composed && !emailPattern.test(recipient)) {
        await noteMail({
          purpose: messagePurpose,
          outcome: 'angaben',
          stage: 'empfaenger',
          smtpCode: '-',
          detail: 'Empfänger, Betreff oder Text fehlt.',
          recipientMask: maskRecipient(recipient),
        });
        results.push({ ok: false, retry: false });
        continue;
      }
      try {
        const copy = composed ? '' : copyAddress(message, recipient);
        await talk(channel, `MAIL FROM:<${config.from}>`, [250], 'mail');
        for (const address of rcpts) {
          await talk(channel, `RCPT TO:<${oneLine(address)}>`, [250, 251], 'rcpt');
        }
        if (copy) await talk(channel, `RCPT TO:<${copy}>`, [250, 251], 'rcpt');
        await talk(channel, 'DATA', [354], 'data');
        const accepted = readReply(channel, 'data', smtpTimeout('MAIL_DATA_TIMEOUT_MS', 60000));
        await writeAll(
          channel,
          `${mailBody({
            from: config.from,
            to: composed ? oneLine(message.toHeader) : recipient,
            cc: composed ? oneLine(message.ccHeader) : copy,
            subject,
            text,
            html,
            attachment: message.attachment,
            attachments: message.attachments,
          })}\r\n.\r\n`
        );
        const reply = await accepted;
        if (reply.code !== 250) throw mailError('data', String(reply.code), reply.text);
        await noteMail({
          purpose: messagePurpose,
          outcome: 'angenommen',
          stage: 'data',
          smtpCode: '250',
          detail: reply.text,
          recipientMask: maskRecipient(recipient),
        });
        results.push({ ok: true, retry: false });
      } catch (error) {
        await reportFailure('mail senden', error);
        await noteMail({
          purpose: messagePurpose,
          outcome: 'abgelehnt',
          stage: error.stage,
          smtpCode: error.code,
          detail: error.message,
          recipientMask: maskRecipient(recipient),
        });
        results.push({ ok: false, retry: Boolean(error.retry) });
        try {
          await talk(channel, 'RSET', [250], 'reset');
        } catch (resetError) {
          await reportFailure('mail verbindung', resetError);
          connectionRetry = Boolean(resetError.retry);
          break;
        }
      }
    }
    await talk(channel, 'QUIT', [221, 250], 'quit').catch(() => {});
    channel.destroy();
  } catch (error) {
    await reportFailure('mail verbindung', error);
    await noteMail({
      purpose,
      outcome: 'verbindung',
      stage: error.stage,
      smtpCode: error.code,
      detail: error.message,
      recipientMask: '-',
    });
    connectionRetry = Boolean(error.retry);
    socket?.destroy();
  }
  while (results.length < messages.length) results.push({ ok: false, retry: connectionRetry });
  return results;
}

async function rememberSent(flags) {
  if (flags.some(Boolean)) {
    try {
      await syncSentMailbox();
    } catch (error) {
      await reportFailure('gesendete mails', error);
    }
  }
  return flags;
}

export async function sendPlainMails(messages) {
  const list = Array.isArray(messages) ? messages : [];
  if (list.length === 0) return [];
  const first = await deliver(list);
  const pending = [];
  const indexes = [];
  first.forEach((item, index) => {
    if (!item.ok && item.retry) {
      pending.push(list[index]);
      indexes.push(index);
    }
  });
  if (pending.length === 0) return rememberSent(first.map((item) => item.ok));
  const second = await deliver(pending);
  second.forEach((item, index) => {
    first[indexes[index]] = { ok: item.ok, retry: false };
  });
  return rememberSent(first.map((item) => item.ok));
}

export async function sendPlainMail(message) {
  const [sent] = await sendPlainMails([message]);
  return Boolean(sent);
}

export async function sendComposedMail({
  to,
  cc,
  bcc,
  subject,
  text,
  attachments,
  purpose = 'board',
}) {
  if (composeTextGap(subject, text)) return false;
  const toList = (to ?? []).filter((entry) => emailPattern.test(oneLine(entry)));
  if (!toList.length) return false;
  const ccList = (cc ?? []).filter((entry) => emailPattern.test(oneLine(entry)));
  const bccList = (bcc ?? []).filter((entry) => emailPattern.test(oneLine(entry)));
  const seen = new Set();
  const rcpts = [];
  for (const list of [toList, ccList, bccList]) {
    for (const address of list) {
      const key = address.toLocaleLowerCase('de');
      if (seen.has(key)) continue;
      seen.add(key);
      rcpts.push(address);
    }
  }
  const [sent] = await sendPlainMails([
    {
      purpose,
      to: toList[0],
      subject: oneLine(subject),
      text: String(text ?? ''),
      rcpts,
      toHeader: toList.join(', '),
      ccHeader: ccList.join(', '),
      attachments,
    },
  ]);
  return Boolean(sent);
}
