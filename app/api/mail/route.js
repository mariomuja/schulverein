import { mailApiAuthorized } from '../../../lib/mail-api-auth.mjs';
import { reportFailure } from '../../../lib/failure.js';
import { inboxLimit, readInbox } from '../../../lib/inbox.mjs';
import { sendComposedMail } from '../../../lib/mail.mjs';
import { parseMailAddresses } from '../../../lib/mail-compose.mjs';
import {
  deleteImapMessage,
  findSentSubjectsMatching,
  purgeSentMailsBySubject,
  purgeSentMailsMatching,
  readSentMailbox,
  sentMailLimit,
} from '../../../lib/sent-mail.mjs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function missing() {
  return new Response(null, {
    status: 404,
    headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

function json(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function folderOf(value) {
  const folder = String(value ?? '')
    .trim()
    .toLowerCase();
  if (folder === 'inbox' || folder === 'posteingang') return 'inbox';
  if (folder === 'sent' || folder === 'gesendet') return 'sent';
  return '';
}

export async function GET(request) {
  if (!(await mailApiAuthorized(request.headers.get('authorization')))) return missing();
  const url = new URL(request.url);
  const folder = folderOf(url.searchParams.get('folder') || 'sent');
  if (!folder) return json({ ok: false, error: 'folder' }, 400);
  const match = String(url.searchParams.get('match') ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 200);
  try {
    if (folder === 'inbox') {
      const loaded = await readInbox(inboxLimit(url.searchParams.get('limit')));
      return json({ ok: !loaded.error, folder, ...loaded });
    }
    if (match) {
      const found = await findSentSubjectsMatching(
        match,
        sentMailLimit(url.searchParams.get('limit') || 200)
      );
      return json({ ok: !found.error, folder, match, ...found });
    }
    const loaded = await readSentMailbox(sentMailLimit(url.searchParams.get('limit')));
    return json({ ok: !loaded.error, folder, ...loaded });
  } catch (error) {
    await reportFailure('mail api abruf', error);
    return json({ ok: false, error: 'abruf' }, 500);
  }
}

export async function POST(request) {
  if (!(await mailApiAuthorized(request.headers.get('authorization')))) return missing();
  const body = await readJson(request);
  if (!body || typeof body !== 'object') return json({ ok: false, error: 'angaben' }, 400);
  const to = parseMailAddresses(body.to);
  const cc = parseMailAddresses(body.cc);
  const bcc = parseMailAddresses(body.bcc);
  const subject = String(body.subject ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 200);
  const text = String(body.text ?? body.body ?? '').trim();
  if (!to.length || !subject || !text) return json({ ok: false, error: 'angaben' }, 400);
  try {
    const sent = await sendComposedMail({
      to,
      cc,
      bcc,
      subject,
      text,
      purpose: 'mail-api',
    });
    if (!sent) return json({ ok: false, error: 'versand' }, 502);
    return json({ ok: true });
  } catch (error) {
    await reportFailure('mail api versand', error);
    return json({ ok: false, error: 'versand' }, 500);
  }
}

export async function DELETE(request) {
  if (!(await mailApiAuthorized(request.headers.get('authorization')))) return missing();
  const body = await readJson(request);
  if (!body || typeof body !== 'object') return json({ ok: false, error: 'angaben' }, 400);

  const match = String(body.match ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 200);
  const subject = String(body.subject ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 200);
  try {
    if (match) {
      const result = await purgeSentMailsMatching(match);
      if (result.error) return json({ ok: false, ...result }, 502);
      return json({ ok: true, ...result });
    }
    if (subject) {
      const result = await purgeSentMailsBySubject(subject);
      if (result.error) return json({ ok: false, ...result }, 502);
      return json({ ok: true, ...result });
    }
    const folder = folderOf(body.folder);
    const uid = Number(body.uid ?? body.id);
    if (!folder || !Number.isInteger(uid) || uid < 1) {
      return json({ ok: false, error: 'angaben' }, 400);
    }
    const result = await deleteImapMessage(folder, uid);
    if (!result.ok) return json({ ok: false, ...result }, 502);
    return json({ ok: true, ...result });
  } catch (error) {
    await reportFailure('mail api loeschen', error);
    return json({ ok: false, error: 'loeschen' }, 500);
  }
}

export function HEAD() {
  return missing();
}

export function OPTIONS() {
  return missing();
}

export function PUT() {
  return missing();
}

export function PATCH() {
  return missing();
}
