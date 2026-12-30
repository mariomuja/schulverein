import { readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as invitation from '../lib/invitation.js';
import * as joinLib from '../lib/join.js';
import { encryptMember } from '../lib/member-secret.js';
import { proxy } from '../proxy.js';
import '../lib/db.js';
import { formData, redirected, resetAppState } from './helpers.js';

async function expectFlash(run, key) {
  const outcome = await redirected(run);
  const flash = globalThis.__next.cookies.get('sv_flash');
  expect(flash === key || String(outcome.url || '').includes(key)).toBe(true);
  return outcome;
}

vi.mock('../lib/mail.mjs', () => ({
  sendPlainMail: vi.fn(async () => true),
  sendPlainMails: vi.fn(async (list) => list.map(() => true)),
}));

const writer = {
  id: 1,
  name: 'Ada',
  role_label: 'Vorsitzende',
  can_write: true,
  is_treasurer: true,
  members_access: 'write',
  join_link: false,
};
const reader = {
  ...writer,
  id: 2,
  role_label: 'Beisitz',
  can_write: false,
  is_treasurer: false,
  members_access: 'read',
};
const guest = {
  ...writer,
  role_label: 'Kasse',
  can_write: false,
  is_treasurer: false,
  members_access: 'none',
};
const joinUser = {
  id: 10,
  name: 'Neues Mitglied',
  role_label: 'Beitrittslink',
  can_write: false,
  is_treasurer: false,
  members_access: 'none',
  join_link: true,
};

const state = {};

function blank() {
  Object.assign(state, {
    user: null,
    settingsDate: null,
    nonceCount: 0,
    memberRows: [],
    deletedRows: [],
    confirmedRows: [],
    eventRows: [],
    oneMember: [],
    file: null,
    recent: [],
    joinToken: false,
    tokenMatch: false,
    loginUser: null,
    loginCount: 1,
    tokenHint: false,
    joinRecorder: true,
    userLookup: { found: true, join_link: false, has_voted: false },
    updateRowCount: 1,
    deleteRowCount: 1,
    updateError: null,
    openApplication: true,
    voteClosed: false,
    sealed: false,
    previousDecision: null,
    fileCount: 0,
    receiptFile: true,
    sealApplication: true,
    failSql: '',
    failError: null,
    bank: null,
    mentionPeople: [],
    mentionNames: [],
    pendingMentions: [],
    typingPeople: [],
    accounts: [],
    writers: [{ id: 1, name: 'Ada', role_label: 'Vorsitzende' }],
    protocols: [],
  });
}

function rows(list, rowCount = list.length) {
  return { rows: list, rowCount };
}

function mutation(sql) {
  if (sql.includes('DELETE FROM application_files')) {
    return rows(
      state.deleteRowCount ? [{ application_id: 1, file_name: 'beleg.pdf' }] : [],
      state.deleteRowCount
    );
  }
  if (sql.includes('DELETE FROM applications')) return rows([], state.deleteRowCount);
  if (sql.includes('DELETE FROM users'))
    return rows(state.deleteRowCount ? [{ name: 'Bea' }] : [], state.deleteRowCount);
  if (sql.includes('login_token = NULL'))
    return rows(state.updateRowCount ? [{ name: 'Bea' }] : [], state.updateRowCount);
  if (sql.includes('login_token = $2'))
    return rows(
      state.updateRowCount ? [{ name: 'Bea', join_link: false }] : [],
      state.updateRowCount
    );
  if (sql.includes('SET can_write'))
    return rows(state.updateRowCount ? [{ name: 'Bea' }] : [], state.updateRowCount);
  if (sql.includes('UPDATE applications')) {
    return state.updateError
      ? { error: state.updateError, rows: [], rowCount: 0 }
      : rows([], state.updateRowCount);
  }
  if (sql.includes('deleted_at = NOW()')) return rows([], state.deleteRowCount);
  if (sql.includes('DELETE FROM members') && sql.includes('confirmed_at IS NULL')) {
    return rows([], state.purgeDraftCount ?? 1);
  }
  if (sql.includes('deleted_at = NULL')) return rows([], state.updateRowCount);
  if (sql.includes('SET payload = $2 WHERE id')) return rows([], state.updateRowCount);
  if (sql.includes('INSERT INTO members')) return rows([{ id: 4 }]);
  if (sql.includes('confirmation_note')) return rows([], state.updateRowCount);
  if (sql.includes('token_hint_pending'))
    return rows([{ login_count: state.loginCount, token_hint_pending: state.tokenHint }]);
  if (sql.includes('INSERT INTO users')) return rows([{ id: 4 }]);
  return rows([{ id: 4, name: 'Ada' }], 1);
}

function answer(sql) {
  if (state.failSql && sql.includes(state.failSql)) {
    throw Object.assign(new Error('db'), state.failError || {});
  }
  if (sql.includes('rate-limit') && sql.includes('COUNT')) return rows([{ cnt: 0 }]);
  if (sql.includes('rate-limit')) return rows([], 1);
  if (sql.includes('chat anwesend')) return rows(state.chatOnline ?? []);
  if (sql.includes('chat nachrichten')) return rows(state.chatMessages ?? []);
  if (sql.includes('chat loeschen')) return rows([{ user_id: state.chatOwner ?? state.user?.id }]);
  if (sql.includes('chat namen')) return rows(state.mentionPeople ?? []);
  if (sql.includes('chat vornamen')) return rows(state.mentionNames ?? []);
  if (sql.includes('chat tippt')) return rows(state.typingPeople ?? []);
  if (sql.includes('chat erwaehnungen')) {
    const due = state.pendingMentions ?? [];
    state.pendingMentions = [];
    return rows(due);
  }
  const lead = sql.trimStart();
  if (lead.startsWith('INSERT') || lead.startsWith('UPDATE') || lead.startsWith('DELETE'))
    return mutation(sql);
  if (sql.includes('FROM sessions')) return rows(state.user ? [state.user] : []);
  if (sql.includes('SELECT id, join_link FROM users WHERE login_token'))
    return rows(state.loginUser ? [state.loginUser] : []);
  if (sql.includes('SELECT join_link FROM users WHERE login_token'))
    return rows(state.joinToken ? [{ join_link: true }] : []);
  if (sql.includes('login_token = $2'))
    return rows(state.tokenMatch ? [{ id: state.user?.id ?? 1 }] : []);
  if (sql.includes('WHERE join_link = TRUE')) return rows(state.joinRecorder ? [joinUser] : []);
  if (sql.includes('has_voted')) return rows(state.userLookup.found ? [state.userLookup] : []);
  if (sql.includes('SELECT join_link FROM users'))
    return rows(state.userLookup.found ? [{ join_link: state.userLookup.join_link }] : []);
  if (sql.includes('SELECT id FROM users WHERE id'))
    return rows(state.userLookup.found ? [{ id: 2 }] : []);
  if (sql.includes('vote_yes_count')) {
    return rows([state.voteTally ?? { vote_yes_count: 0, vote_eligible_count: 0 }]);
  }
  if (sql.includes('FROM users u')) return rows(state.accounts);
  if (sql.includes('current_amount')) {
    return rows([
      state.currentAmount ?? { current_amount: 1000000, yes_count: 0, eligible_count: 1 },
    ]);
  }
  if (sql.includes('FROM users') && sql.includes('can_write')) return rows(state.writers);
  if (sql.includes('SELECT payload, deleted_at FROM members')) return rows(state.eventRows);
  if (sql.includes('confirmed_at IS NOT NULL')) return rows(state.confirmedRows);
  if (sql.includes('deleted_at IS NOT NULL')) return rows(state.deletedRows);
  if (sql.includes('confirm_hash FROM members') && sql.includes('FOR UPDATE')) {
    return rows(state.oneMember);
  }
  if (sql.includes('WHERE id = $1 AND deleted_at IS NULL')) return rows(state.oneMember);
  if (sql.includes('FROM members')) return rows(state.memberRows);
  if (sql.includes('btrim(COALESCE(purpose')) return rows(state.recent);
  if (sql.includes('payment_snippet FROM applications')) {
    return rows(state.paymentSnippet ? [{ payment_snippet: state.paymentSnippet }] : []);
  }
  if (sql.includes('content_type, content')) return rows(state.file ? [state.file] : []);
  if (sql.includes('FROM meeting_protocols') && sql.includes('file_name'))
    return rows(state.protocols);
  if (sql.includes('AS n')) return rows([{ n: state.fileCount }]);
  if (sql.includes('COUNT(*)') || sql.includes('count(*)'))
    return rows([{ count: state.nonceCount }]);
  if (sql.includes('vorankuendigung')) return rows(state.debitNotice ? [{ id: 1 }] : []);
  if (sql.includes('FROM settings')) return rows([{ last_audit_date: state.settingsDate }]);
  if (sql.includes('FROM mail_outbox') && sql.includes('idempotency_key = $1')) {
    return rows([{ sent_at: null, attempts: 0 }]);
  }
  if (sql.includes('FROM mail_templates')) return rows([]);
  if (sql.includes('FROM bank_codes')) return rows(state.bank ? [state.bank] : []);
  if (sql.includes('application_applicant')) {
    return rows([
      state.applicationMail ?? {
        application_applicant: '',
        application_purpose: '',
        application_amount: 0,
      },
    ]);
  }
  if (sql.includes('AS closed FROM applications'))
    return rows(state.openApplication ? [{ closed: false }] : []);
  if (sql.includes('voting_closed FROM applications'))
    return rows(state.openApplication ? [{ voting_closed: state.voteClosed }] : []);
  if (sql.includes('FROM applications') && sql.includes('purpose') && sql.includes('FOR UPDATE')) {
    return rows(
      state.sealApplication
        ? [
            {
              id: 1,
              application_date: '2024-01-02',
              applicant: 'Ada Ahl',
              purpose: 'Werkstatt',
              amount_cents: 100,
              voting_closed: false,
            },
          ]
        : []
    );
  }
  if (sql.includes('application_files') && sql.includes('SELECT 1'))
    return rows(state.receiptFile ? [{}] : [], state.receiptFile ? 1 : 0);
  if (/FROM vote_records\s+WHERE/.test(sql))
    return rows(state.sealed ? [{ id: 1 }] : [], state.sealed ? 1 : 0);
  if (sql.includes('SELECT decision FROM votes'))
    return rows(state.previousDecision ? [{ decision: state.previousDecision }] : []);
  if (sql.includes('SELECT 1') && sql.includes('applications'))
    return rows(state.openApplication ? [{}] : [], state.openApplication ? 1 : 0);
  return rows([]);
}

function signIn(user = writer) {
  state.user = user;
  globalThis.__next.cookies.set('sv_session', 'session');
}

function member(extra = {}) {
  return encryptMember({
    memberNumber: '1',
    familyName: 'Ahl',
    givenName: 'Ada',
    email: 'ada@example.de',
    contributionCents: 2500,
    joinedOn: '2020-01-02',
    bankName: 'VR Bank',
    accountHolder: 'Ada Ahl',
    bic: 'GENODEF1NMS',
    iban: 'DE89370400440532013000',
    ...extra,
  });
}

function storedMember(extra = {}, row = {}) {
  return {
    id: 4,
    payload: member(extra),
    confirmed_at: '2020-01-02',
    confirmation_note: '',
    ...row,
  };
}

function pdf(name = 'beleg.pdf') {
  return new File([Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d])], name, {
    type: 'application/pdf',
  });
}

function request(pathname, { cookie = '', method = 'GET' } = {}) {
  return {
    headers: new Headers(),
    nextUrl: new URL(`http://localhost${pathname}`),
    url: `http://localhost${pathname}`,
    method,
    cookies: { get: (name) => (cookie && name === 'sv_join' ? { value: cookie } : undefined) },
  };
}

async function missing(run) {
  try {
    await run();
    return false;
  } catch (error) {
    if (error?.digest === 'NEXT_NOT_FOUND') return true;
    throw error;
  }
}

beforeAll(async () => {
  const files = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return files(full);
      return entry.name.endsWith('.js') ? [full] : [];
    });
  for (const file of [...files('app'), ...files('components')]) {
    if (file.includes('NewApplicationNotice')) continue;
    await import(pathToFileURL(path.resolve(file)).href);
  }
});

beforeEach(async () => {
  vi.restoreAllMocks();
  resetAppState();
  blank();
  globalThis.__pg.query.mockImplementation(async (text) => answer(String(text)));
  globalThis.__next.headers.set('x-forwarded-host', 'schulverein.vercel.app');
  globalThis.__next.headers.set('x-forwarded-proto', 'https');
  globalThis.__next.headers.set('x-vercel-ip-country', 'DE');
  const mail = await import('../lib/mail.mjs');
  mail.sendPlainMail.mockReset();
  mail.sendPlainMail.mockResolvedValue(true);
  mail.sendPlainMails.mockReset();
  mail.sendPlainMails.mockImplementation(async (list) => list.map(() => true));
});

describe('seiten und routen', () => {
  it('liefert dateien und lehnt gaeste ab', async () => {
    const login = await import('../app/anmelden/[token]/route.js');
    const ids = await import('../app/api/antraege/route.js');
    const receipt = await import('../app/beleg/[id]/route.js');
    const snippet = await import('../app/beleg/zahlung/[id]/route.js');
    const sepa = await import('../app/(board)/mitglieder/sepa/route.js');
    const poster = await import('../app/beitritt/plakat/route.js');
    const context = (id) => ({ params: Promise.resolve({ id }) });
    const call = (handler, url, id) => handler(new Request(url), context(id));

    expect(
      (
        await login.GET(new Request('http://localhost/anmelden/abc'), {
          params: Promise.resolve({ token: 'abc' }),
        })
      ).headers.get('location')
    ).toContain('/abc');
    expect((await ids.GET()).status).toBe(401);
    expect((await call(sepa.GET, 'http://localhost/mitglieder/sepa')).status).toBe(302);
    expect((await call(receipt.GET, 'http://localhost/beleg/1', '1')).status).toBe(302);
    expect((await call(snippet.GET, 'http://localhost/beleg/zahlung/1', '1')).status).toBe(302);

    signIn(guest);
    expect((await call(sepa.GET, 'http://localhost/mitglieder/sepa')).status).toBe(302);
    expect((await call(snippet.GET, 'http://localhost/beleg/zahlung/2', '2')).status).toBe(302);
    signIn({ ...writer, applications_access: 'none' });
    expect((await call(snippet.GET, 'http://localhost/beleg/zahlung/2', '2')).status).toBe(302);

    signIn();
    expect(await (await ids.GET()).json()).toEqual({ ids: [], members: [] });

    expect((await call(receipt.GET, 'http://localhost/beleg/0', '0')).status).toBe(404);
    expect((await call(receipt.GET, 'http://localhost/beleg/1.5', '1.5')).status).toBe(404);
    expect((await call(receipt.GET, 'http://localhost/beleg/2', '2')).status).toBe(404);
    state.file = { file_name: 'beleg.png', content_type: 'image/png', content: Buffer.from('png') };
    expect(
      (await call(receipt.GET, 'http://localhost/beleg/2', '2')).headers.get('content-type')
    ).toBe('image/png');
    state.file = {
      file_name: 'beleg.bin',
      content_type: 'text/plain',
      content: Buffer.from('bin'),
    };
    expect(
      (await call(receipt.GET, 'http://localhost/beleg/2', '2')).headers.get('content-type')
    ).toBe('application/octet-stream');
    expect((await call(snippet.GET, 'http://localhost/beleg/zahlung/0', '0')).status).toBe(404);
    expect((await call(snippet.GET, 'http://localhost/beleg/zahlung/2', '2')).status).toBe(404);
    state.paymentSnippet = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    expect(
      (await call(snippet.GET, 'http://localhost/beleg/zahlung/2', '2')).headers.get('content-type')
    ).toBe('image/png');

    state.confirmedRows = [storedMember()];
    const withoutNotice = await call(sepa.GET, 'http://localhost/mitglieder/sepa');
    expect(withoutNotice.status).toBe(302);
    expect(withoutNotice.headers.get('location')).toContain('hinweis=vorankuendigung');
    state.debitNotice = true;
    expect(
      (await call(sepa.GET, 'http://localhost/mitglieder/sepa')).headers.get('content-type')
    ).toContain('windows-1252');

    const german = await poster.GET(
      new Request('http://localhost/beitritt/plakat', { headers: { 'x-vercel-ip-country': 'DE' } })
    );
    expect(german.headers.get('content-disposition')).toContain('werde-mitglied.pdf');
    const english = await poster.GET(
      new Request('http://localhost/beitritt/plakat?sprache=en', {
        headers: { 'x-vercel-ip-country': 'DE' },
      })
    );
    expect(english.headers.get('content-disposition')).toContain('werde-mitglied-en.pdf');
    expect(proxy(request('/einnahmen', { cookie: 'abc', method: 'HEAD' })).status).toBe(307);

    const chat = await import('../app/api/chat/route.js');
    const postChat = (body, json = true) =>
      chat.POST(
        new Request('http://localhost/api/chat', {
          method: 'POST',
          headers: json ? { 'content-type': 'application/json' } : {},
          body,
        })
      );
    state.user = null;
    globalThis.__next.cookies.clear();
    expect((await chat.GET()).status).toBe(401);
    expect((await postChat(JSON.stringify({ text: 'Hallo' }))).status).toBe(401);
    expect((await postChat(JSON.stringify({ typing: true }))).status).toBe(401);
    signIn();
    expect(
      (
        await chat.POST(
          new Request('http://localhost/api/chat', {
            method: 'POST',
            headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
            body: JSON.stringify({ text: 'Hallo' }),
          })
        )
      ).status
    ).toBe(403);
    state.user = null;
    globalThis.__next.cookies.clear();
    signIn();
    state.chatOnline = [
      { id: 4, name: 'Ida Beispiel' },
      { id: 5, name: 'Bea' },
    ];
    state.mentionNames = [
      { name: 'Ida Beispiel' },
      { name: 'Ida Schulz' },
      { name: 'Max' },
      { name: ' ' },
    ];
    state.chatMessages = [
      {
        id: 2,
        user_id: 5,
        name: 'Bea Beispiel',
        body: encryptMember({ text: 'Später' }),
        created_at: '2026-12-05T09:00:00Z',
      },
      {
        id: 1,
        user_id: 1,
        name: 'Max',
        body: encryptMember({ text: 'Hallo' }),
        created_at: 'kein',
      },
      {
        id: 3,
        name: 'Cleo',
        body: encryptMember({ note: 'leer' }),
        created_at: '2026-12-05T08:00:00Z',
      },
      { id: 4, name: 'Kim', body: 'kaputt', created_at: null },
    ];
    const open = await (await chat.GET()).json();
    expect(open.notice).toBe('Ida und Bea sind online.');
    expect(open.selfId).toBe(1);
    expect(open.messages.map((message) => message.userId)).toEqual([1, 5]);
    expect(open.messages.map((message) => message.text)).toEqual(['Hallo', 'Später']);
    expect(open.messages[0].at).toBe('');
    expect(open.messages[1].at).toBe('10:00');
    expect(open.messages[1].name).toBe('Bea');
    expect(open.typing).toEqual([]);
    expect(open.names).toEqual(['Ida', 'Max']);
    expect(
      globalThis.__pg.query.mock.calls.some((call) => {
        const sql = String(call[0]);
        return (
          sql.includes('chat vornamen') &&
          sql.includes('join_link IS NOT TRUE') &&
          !sql.includes('u.id <>')
        );
      })
    ).toBe(true);
    state.typingPeople = [{ name: 'Ida Beispiel' }, { name: 'Bea Beispiel' }];
    const typingOn = await (await chat.GET()).json();
    expect(typingOn.typing).toEqual(['Ida', 'Bea']);
    expect(
      globalThis.__pg.query.mock.calls.some(
        (call) =>
          String(call[0]).includes('chat tippt') &&
          String(call[0]).includes('p.user_id <> $1') &&
          String(call[0]).includes('3 seconds')
      )
    ).toBe(true);
    expect((await postChat(JSON.stringify({ typing: true }))).status).toBe(200);
    expect(await (await postChat(JSON.stringify({ typing: true }))).json()).toEqual({ ok: true });
    expect(
      globalThis.__pg.query.mock.calls.some((call) => String(call[0]).includes('typing_at = NOW()'))
    ).toBe(true);
    const cleared = globalThis.__pg.query.mock.calls.filter((call) =>
      String(call[0]).includes('typing_at = NULL')
    ).length;
    expect((await postChat(JSON.stringify({ typing: false }))).status).toBe(200);
    expect(
      globalThis.__pg.query.mock.calls.filter((call) =>
        String(call[0]).includes('typing_at = NULL')
      ).length
    ).toBe(cleared + 1);
    expect((await postChat('kein json', false)).status).toBe(400);
    expect((await postChat(JSON.stringify({ text: '  ' }))).status).toBe(400);
    expect((await postChat(JSON.stringify({ text: 'x'.repeat(501) }))).status).toBe(400);
    const beforeClear = globalThis.__pg.query.mock.calls.filter((call) =>
      String(call[0]).includes('typing_at = NULL')
    ).length;
    const sent = await (await postChat(JSON.stringify({ text: '  Hallo  ' }))).json();
    expect(sent.messages[0].text).toBe('Hallo');
    expect(
      globalThis.__pg.query.mock.calls.filter((call) =>
        String(call[0]).includes('typing_at = NULL')
      ).length
    ).toBe(beforeClear + 1);
    state.mentionPeople = [
      { id: 1, name: 'Ada Beispiel' },
      { id: 8, name: 'Ida Beispiel' },
      { id: 9, name: 'Bea Beispiel' },
    ];
    await postChat(JSON.stringify({ text: 'Hallo @Ida, siehe mail@bea.de und @Ada' }));
    const stored = globalThis.__pg.query.mock.calls.filter((call) =>
      String(call[0]).includes('INSERT INTO chat_mentions')
    );
    expect(stored.map((call) => call[1][0])).toEqual([8]);
    expect(
      globalThis.__pg.query.mock.calls.some(
        (call) =>
          String(call[0]).includes('chat namen') &&
          String(call[0]).includes('u.id <> $1') &&
          String(call[0]).includes('20 seconds')
      )
    ).toBe(true);
    state.pendingMentions = [
      { id: 3, name: 'Ida Beispiel' },
      { id: 4, name: 'Ida Beispiel' },
    ];
    const woke = await (await chat.GET(new Request('http://localhost/api/chat?hinweis=1'))).json();
    expect(woke.mentions).toEqual(['Ida']);
    const again = await (await chat.GET(new Request('http://localhost/api/chat?hinweis=1'))).json();
    expect(again.mentions).toEqual([]);
    expect(chat.DELETE).toBeUndefined();
    const { deleteChatMessage } = await import('../app/actions/chat.js');
    state.user = null;
    globalThis.__next.cookies.clear();
    expect(await deleteChatMessage(2)).toEqual({ ok: false });
    signIn();
    expect(await deleteChatMessage(0)).toEqual({ ok: false });
    const dropped = await deleteChatMessage(2);
    expect(dropped.ok).toBe(true);
    expect(dropped.snapshot.messages.map((message) => message.text)).toEqual(['Hallo', 'Später']);
    expect(
      globalThis.__pg.query.mock.calls.some(
        (call) =>
          String(call[0]).includes('DELETE FROM chat_messages WHERE id') && call[1]?.[0] === 2
      )
    ).toBe(true);
    const deleted = globalThis.__pg.query.mock.calls.filter((call) =>
      String(call[0]).includes('DELETE FROM chat_messages WHERE id')
    ).length;
    signIn(reader);
    state.chatOwner = 99;
    await deleteChatMessage(2);
    expect(
      globalThis.__pg.query.mock.calls.filter((call) =>
        String(call[0]).includes('DELETE FROM chat_messages WHERE id')
      ).length
    ).toBe(deleted);
    signIn();
    state.chatOwner = null;
    state.failSql = 'chat anwesend';
    expect((await chat.GET()).status).toBe(500);
    expect((await postChat(JSON.stringify({ text: 'Hallo' }))).status).toBe(500);
    state.failSql = '';
  });

  it('protokolliert eine fehlgeschlagene dateiauswahl', async () => {
    const route = await import('../app/api/fehler/route.js');
    const post = (body, json = true) =>
      route.POST(
        new Request('http://localhost/api/fehler', {
          method: 'POST',
          headers: json ? { 'content-type': 'application/json' } : {},
          body,
        })
      );

    expect((await post(JSON.stringify({ scope: 'datei auswahl', message: 'netz' }))).status).toBe(
      401
    );
    signIn();
    expect(
      (
        await route.POST(
          new Request('http://localhost/api/fehler', {
            method: 'POST',
            headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
            body: JSON.stringify({ scope: 'datei auswahl', message: 'netz' }),
          })
        )
      ).status
    ).toBe(403);
    expect((await post('kein json', false)).status).toBe(400);
    expect((await post('null')).status).toBe(400);
    expect((await post(JSON.stringify({ scope: 1, message: 'netz' }))).status).toBe(400);
    expect((await post(JSON.stringify({ scope: 'andere', message: 'netz' }))).status).toBe(400);
    expect((await post(JSON.stringify({ scope: 'datei auswahl', message: '  ' }))).status).toBe(
      400
    );

    const lines = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((line) => lines.push(String(line)));
    expect(
      (await post(JSON.stringify({ scope: 'datei auswahl', message: 'netzwerk' }))).status
    ).toBe(204);
    expect(
      (
        await post(
          JSON.stringify({
            scope: 'datei auswahl',
            message: 'netzwerk',
            stack: 'at auswahl (android)',
          })
        )
      ).status
    ).toBe(204);
    expect(
      lines.some((line) => line.includes('scope=datei auswahl') && line.includes('at auswahl'))
    ).toBe(true);
    spy.mockRestore();
  });

  it('baut die seiten fuer gast, leser und vorstand', async () => {
    const home = await import('../app/(board)/page.js');
    const layout = await import('../app/layout.js');
    const join = await import('../app/beitritt/page.js');
    const tokenPage = await import('../app/(board)/[token]/page.js');
    const done = await import('../app/beitritt/bestaetigt/page.js');
    const stats = await import('../app/(board)/statistik/page.js');
    const templates = await import('../app/(board)/vorlagen/page.js');
    const members = await import('../app/(board)/mitglieder/page.js');
    const confirm = await import('../app/beitritt/bestaetigen/[token]/page.js');
    const header = await import('../components/SiteHeader.js');
    const tabs = await import('../components/SectionTabs.js');
    const params = (value) => Promise.resolve(value);

    expect((await home.HomeScreen({ searchParams: params({}) })).props.role).toBe('status');
    expect(home.default({ searchParams: params({}) }).type).toBe(home.HomeScreen);
    signIn();
    expect(
      (
        await home.HomeScreen({
          searchParams: params({ hinweis: 'recht', sort: 'asc', filter: 'offen', edit: '2' }),
        })
      ).type
    ).toBeTruthy();
    expect((await home.HomeScreen({ searchParams: params({ edit: '0' }) })).type).toBeTruthy();

    const plain = await layout.default({ children: 'Inhalt' });
    expect(JSON.stringify(plain)).toContain('Schulverein des Gymnasiums Heidberg e.V.');
    expect(JSON.stringify(plain)).not.toContain('| 22417 Hamburg');
    globalThis.__next.headers.set('x-join-page', '1');
    expect(JSON.stringify(await layout.default({ children: 'Inhalt' }))).not.toContain(
      '| 22417 Hamburg'
    );
    globalThis.__next.headers.delete('x-join-page');
    globalThis.__next.cookies.set('sv_join', 'join');
    expect(JSON.stringify(await layout.default({ children: 'Inhalt' }))).not.toContain(
      '| 22417 Hamburg'
    );
    globalThis.__next.cookies.delete('sv_join');

    expect(
      JSON.stringify(await join.JoinScreen({ searchParams: params({ hinweis: 'gesendet' }) }))
    ).toContain('alert');
    state.nonceCount = 30;
    expect(
      JSON.stringify(await join.JoinScreen({ searchParams: params({ hinweis: ['warten'] }) }))
    ).toContain('alert');
    state.nonceCount = 0;
    state.recent = [
      {
        id: 1,
        application_date: '2024-03-04',
        purpose: 'Werkstatt',
        sealed: false,
        sealed_approved: null,
        writers: 1,
        yes_count: 1,
      },
      {
        id: 2,
        application_date: null,
        purpose: 'Buecher',
        sealed: true,
        sealed_approved: true,
        writers: 1,
        yes_count: 0,
      },
    ];
    expect(
      JSON.stringify(await join.JoinScreen({ searchParams: params({ sprache: 'en' }) }))
    ).toContain('flyer-card');
    expect(
      JSON.stringify(await join.JoinScreen({ searchParams: params({}) }))
    ).toContain('join-purpose-list');
    expect(JSON.stringify(await join.JoinScreen({ searchParams: params({}) }))).toContain(
      'Werkstatt'
    );
    expect(JSON.stringify(await join.JoinScreen({ searchParams: params({}) }))).toContain('Buecher');
    expect((await join.default({ searchParams: params({}) })).type).toBe(join.JoinScreen);
    expect(
      JSON.stringify(await join.JoinScreen({ searchParams: params({}) }))
    ).toContain('application/ld+json');
    const germanShare = await join.generateMetadata({ searchParams: params({}) });
    expect(germanShare.title).toBe('Werde Mitglied im Schulverein');
    expect(germanShare.robots.index).toBe(true);
    expect(germanShare.alternates.canonical).toBe('https://schulverein.vercel.app/beitritt');
    const englishShare = await join.generateMetadata({
      searchParams: params({ sprache: ['en'] }),
    });
    expect(englishShare.openGraph.locale).toBe('en_GB');
    expect(englishShare.alternates.canonical).toBe(
      'https://schulverein.vercel.app/beitritt?sprache=en'
    );

    const token = 'a'.repeat(24);
    expect(
      await missing(() => tokenPage.default({ params: params({}), searchParams: params({}) }))
    ).toBe(true);
    expect(
      await missing(() =>
        tokenPage.default({ params: params({ token: 'kurz' }), searchParams: params({}) })
      )
    ).toBe(true);
    expect((await tokenPage.generateMetadata({ params: params({ token }) })).title).toBeTruthy();
    state.joinToken = true;
    expect(
      (await tokenPage.generateMetadata({ params: params({ token }) })).title.absolute
    ).toBe('Werde Mitglied im Schulverein');
    state.user = null;
    state.tokenMatch = false;
    expect(
      (
        await redirected(() =>
          tokenPage.default({ params: params({ token }), searchParams: params({}) })
        )
      ).url
    ).toBe('/beitritt');
    state.joinToken = false;
    state.user = joinUser;
    globalThis.__next.cookies.set('sv_join', 'join');
    state.tokenMatch = true;
    expect(
      (
        await redirected(() =>
          tokenPage.default({ params: params({ token }), searchParams: params({}) })
        )
      ).url
    ).toBe('/beitritt');
    state.tokenMatch = false;
    expect(
      (await tokenPage.default({ params: params({ token }), searchParams: params({}) })).type.name
    ).toBe('EstablishSession');
    globalThis.__next.cookies.delete('sv_join');
    state.user = null;
    signIn({
      ...writer,
      role_label: 'Mitgliederverwaltung',
      can_write: false,
      is_treasurer: false,
    });
    state.tokenMatch = true;
    expect(
      (
        await redirected(() =>
          tokenPage.default({ params: params({ token }), searchParams: params({}) })
        )
      ).url
    ).toBe('/mitglieder');
    signIn();
    state.tokenMatch = true;
    expect(
      JSON.stringify(
        await tokenPage.default({ params: params({ token }), searchParams: params({}) })
      )
    ).toBeTruthy();

    expect(JSON.stringify(await done.default())).toContain('keine offene');
    globalThis.__next.cookies.set('sv_join_done', '1');
    expect(JSON.stringify(await done.default())).toContain('bestätigt');

    state.user = null;
    globalThis.__next.cookies.clear();
    expect((await redirected(() => stats.default())).url).toBe('/');
    signIn();
    state.eventRows = [{ payload: member({ joinedOn: '' }), deleted_at: null }];
    expect(JSON.stringify(await stats.default())).toContain('30.11.2026');
    state.eventRows = [
      { payload: member({ joinedOn: '' }), deleted_at: null },
      { payload: member({ joinedOn: '' }), deleted_at: '2024-02-02' },
    ];
    expect(JSON.stringify(await stats.default())).toContain('Mitgliederentwicklung nach Jahr');
    state.eventRows = [];
    expect(JSON.stringify(await stats.default())).toContain('30.11.2026');

    state.user = null;
    globalThis.__next.cookies.clear();
    expect((await redirected(() => templates.default({ searchParams: params({}) }))).url).toBe('/');
    signIn(guest);
    expect(JSON.stringify(await templates.default({ searchParams: params({}) }))).not.toContain(
      'Speichern'
    );
    signIn(reader);
    expect(
      JSON.stringify(
        await templates.default({
          searchParams: params({ hinweis: ['gespeichert'], vorlage: ['beitritt'] }),
        })
      )
    ).toContain('gespeichert');
    expect(
      JSON.stringify(
        await templates.default({ searchParams: params({ hinweis: 'vorlage', vorlage: 'fehlt' }) })
      )
    ).toContain('Betreff');
    signIn();
    expect(JSON.stringify(await templates.default({ searchParams: params({}) }))).toBeTruthy();

    state.user = null;
    globalThis.__next.cookies.clear();
    expect((await redirected(() => members.default({ searchParams: params({}) }))).url).toBe('/');
    signIn(guest);
    expect((await redirected(() => members.default({ searchParams: params({}) }))).url).toBe(
      '/statistik'
    );
    signIn(reader);
    state.memberRows = [
      storedMember(),
      { id: 5, payload: 'unlesbar', confirmed_at: null, confirmation_note: null },
    ];
    expect(
      JSON.stringify(
        await members.default({ searchParams: params({ hinweis: ['mitglied'], buchstabe: ['A'] }) })
      )
    ).toContain('Kontoinhaber');
    state.memberRows = [{ id: 5, payload: 'unlesbar', confirmed_at: null }];
    expect(
      JSON.stringify(await members.default({ searchParams: params({ buchstabe: '1' }) }))
    ).toBeTruthy();
    signIn();
    state.memberRows = [storedMember()];
    state.deletedRows = [storedMember({ familyName: '' })];
    state.oneMember = [storedMember()];
    for (const hinweis of ['zustellung', 'austritt-mail', 'keine-mail', 'schluessel', '']) {
      expect(
        JSON.stringify(
          await members.default({
            searchParams: params({ hinweis, bearbeiten: hinweis ? '4' : '0' }),
          })
        )
      ).toBeTruthy();
    }
    state.oneMember = [];
    expect(
      JSON.stringify(
        await members.default({ searchParams: params({ bearbeiten: ['4'], buchstabe: ['a'] }) })
      )
    ).toBeTruthy();

    const expired = JSON.stringify(
      await confirm.default({ params: params({ token: 'kurz' }), searchParams: params({}) })
    );
    expect(expired).toContain('nicht gültig');
    expect(expired).not.toContain('Impressum');
    expect(expired).not.toContain('Datenschutz');
    const read = vi.spyOn(joinLib, 'readJoinRequest').mockResolvedValue({
      givenName: 'Ada',
      familyName: '',
      email: 'ada@example.de',
      contributionCents: 2500,
      accountHolder: 'Ada Ahl',
      ibanMasked: 'DE89 ****',
      mandate: 'Erste Zeile\n\nZweite Zeile',
    });
    for (const hint of ['neu', 'belegt', 'ungueltig', 'sonst']) {
      const view = JSON.stringify(
        await confirm.default({
          params: params({ token: 'a'.repeat(24) }),
          searchParams: params({ hinweis: hint }),
        })
      );
      expect(view.includes('Lastschriftmandat')).toBe(true);
      expect(view.includes('Impressum')).toBe(false);
      expect(view.includes('Datenschutz')).toBe(false);
    }
    read.mockResolvedValue({
      givenName: '',
      familyName: 'Ahl',
      email: 'ada@example.de',
      contributionCents: 2500,
      accountHolder: 'Ada Ahl',
      ibanMasked: 'DE89',
      mandate: 'Nur ein Absatz',
    });
    expect(
      JSON.stringify(
        await confirm.default({
          params: params({ token: 'a'.repeat(24) }),
          searchParams: params({ hinweis: ['neu'] }),
        })
      )
    ).toContain('Ahl');
    read.mockResolvedValue({
      givenName: '',
      familyName: '',
      email: '',
      contributionCents: null,
      accountHolder: '',
      ibanMasked: '',
      mandate: 'Absatz',
    });
    expect(
      JSON.stringify(
        await confirm.default({
          params: params({ token: 'a'.repeat(24) }),
          searchParams: params({}),
        })
      )
    ).not.toContain('>Name<');
    read.mockRestore();

    state.user = joinUser;
    globalThis.__next.cookies.set('sv_join', 'join');
    expect(JSON.stringify(await header.default())).toContain('logo');
    globalThis.__next.cookies.delete('sv_join');
    state.user = null;
    globalThis.__next.headers.set('x-join-page', '1');
    expect(JSON.stringify(await header.default())).toContain('logo');
    signIn();
    expect(JSON.stringify(await header.default())).not.toContain('Abmelden');
    expect(JSON.stringify(await header.default())).not.toContain('Benutzerverwaltung');
    globalThis.__next.headers.delete('x-join-page');
    state.accounts = [
      {
        id: 1,
        name: 'Ada',
        role_label: 'Vorsitzende',
        can_write: true,
        members_access: 'write',
        token_active: true,
        join_link: false,
        has_voted: false,
      },
      {
        id: 9,
        name: 'Link',
        role_label: '',
        can_write: false,
        members_access: 'andere',
        token_active: false,
        join_link: true,
        has_voted: true,
      },
    ];
    globalThis.__next.cookies.set('sv_token_hint', '1');
    expect(JSON.stringify(await header.default())).toContain('Abmelden');
    globalThis.__next.headers.set('x-login-token', 'a'.repeat(24));
    state.tokenMatch = false;
    expect(JSON.stringify(await header.default())).not.toContain('Abmelden');
    expect(JSON.stringify(await layout.default({ children: 'Inhalt' }))).not.toContain('Abmelden');
    state.tokenMatch = true;
    expect(JSON.stringify(await header.default())).toContain('Abmelden');
    globalThis.__next.headers.delete('x-login-token');
    signIn(reader);
    expect(JSON.stringify(await header.default())).toContain('Abmelden');
    state.user = null;
    globalThis.__next.cookies.clear();
    expect(JSON.stringify(await header.default())).toContain('logo');

    expect(JSON.stringify(await tabs.default({ active: 'antraege' }))).not.toContain('Förderanträge');
    signIn();
    expect(JSON.stringify(await tabs.default({ active: 'aenderungen' }))).toContain('Änderungen');
    signIn({ ...writer, role_label: '' });
    expect(JSON.stringify(await tabs.default({ active: 'mitglieder' }))).toContain('Ada');
    signIn(guest);
    expect(JSON.stringify(await tabs.default({ active: 'statistik' }))).not.toContain('Mitglieder');
  });

  it('sortiert die Dokumente aufsteigend und absteigend', async () => {
    const page = await import('../app/(board)/dokumente/page.js');
    const legacy = await import('../app/protokolle/page.js');
    const names = (view) =>
      view.props.children
        .find((child) => child?.type?.name === 'Protocols')
        .props.files.map((file) => `${file.id}:${file.name}`);

    expect((await redirected(() => page.default({ searchParams: Promise.resolve({}) }))).url).toBe(
      '/'
    );
    signIn();
    const empty = await page.default({ searchParams: Promise.resolve({ hinweis: 'anders' }) });
    expect(empty.props.children.some((child) => child?.type?.name === 'SectionTabs')).toBe(false);
    expect(
      empty.props.children.some((child) => child?.props?.children === 'Noch kein Protokoll.')
    ).toBe(true);
    expect(JSON.stringify(empty)).not.toContain('Fotos und PDF wichtiger Dokumente');
    expect(empty.props.children.some((child) => child?.props?.role === 'alert')).toBe(false);

    state.protocols = [
      { id: 2, file_name: 'Sitzung 10.pdf' },
      { id: 3, file_name: 'Sitzung 2.pdf' },
      { id: 1, file_name: 'Sitzung 2.pdf' },
    ];
    const rising = await page.default({ searchParams: Promise.resolve({ hinweis: ['datei'] }) });
    expect(names(rising)).toEqual(['1:Sitzung 2.pdf', '3:Sitzung 2.pdf', '2:Sitzung 10.pdf']);
    expect(
      rising.props.children.some((child) =>
        String(child?.props?.children ?? '').includes('nicht gespeichert')
      )
    ).toBe(true);
    expect(
      rising.props.children.find((child) => child?.type?.name === 'Protocols').props.sort
    ).toBe('asc');

    const falling = await page.default({ searchParams: Promise.resolve({ sort: ['desc'] }) });
    expect(names(falling)).toEqual(['2:Sitzung 10.pdf', '3:Sitzung 2.pdf', '1:Sitzung 2.pdf']);
    expect(
      falling.props.children.find((child) => child?.type?.name === 'Protocols').props.canChange
    ).toBe(true);
    expect(
      falling.props.children.find((child) => child?.type?.name === 'Protocols').props.column
    ).toBe('name');

    state.protocols = [
      { id: 2, file_name: 'Sitzung 10.pdf', document_date: '2024-06-01' },
      { id: 3, file_name: 'Sitzung 2.pdf', document_date: '2024-01-01' },
      { id: 1, file_name: 'Sitzung 2.pdf', document_date: '2024-01-01' },
    ];
    const byDate = await page.default({
      searchParams: Promise.resolve({ spalte: ['datum'], sort: 'desc' }),
    });
    expect(names(byDate)).toEqual(['2:Sitzung 10.pdf', '3:Sitzung 2.pdf', '1:Sitzung 2.pdf']);
    expect(
      byDate.props.children.find((child) => child?.type?.name === 'Protocols').props.column
    ).toBe('datum');
    expect(
      byDate.props.children.find((child) => child?.type?.name === 'Protocols').props.files[0].date
    ).toBe('2024-06-01');

    state.protocols = [
      { id: 9, file_name: 'Protokoll MV.pdf', document_date: '2025-03-01' },
      { id: 8, file_name: 'protokoll intern.pdf' },
      { id: 2, file_name: 'Sitzung 10.pdf' },
    ];
    const split = await page.default({ searchParams: Promise.resolve({}) });
    const fold = split.props.children.find((child) => child?.type?.name === 'ApplicationFold');
    expect(fold.props.title).toBe('Protokolle');
    expect(fold.props.style.fontSize).toBe('0.8125rem');
    expect(fold.props.children.props.canAdd).toBe(false);
    expect(fold.props.children.props.files.map((file) => file.name)).toEqual([
      'protokoll intern.pdf',
      'Protokoll MV.pdf',
    ]);
    expect(names(split)).toEqual(['2:Sitzung 10.pdf']);
    expect(
      split.props.children.find((child) => child?.type?.name === 'Protocols').props.openId
    ).toBe(0);

    const preview = await page.default({
      searchParams: Promise.resolve({ vorschau: ['2'] }),
    });
    expect(
      preview.props.children.find((child) => child?.type?.name === 'Protocols').props.openId
    ).toBe(2);
    expect(fold.props.children.props.openId).toBe(0);
    const previewFold = preview.props.children.find(
      (child) => child?.type?.name === 'ApplicationFold'
    );
    expect(previewFold.props.children.props.openId).toBe(2);
    const plainPreview = await page.default({
      searchParams: Promise.resolve({ vorschau: '2' }),
    });
    expect(
      plainPreview.props.children.find((child) => child?.type?.name === 'Protocols').props.openId
    ).toBe(2);
    const badPreview = await page.default({
      searchParams: Promise.resolve({ vorschau: 'x' }),
    });
    expect(
      badPreview.props.children.find((child) => child?.type?.name === 'Protocols').props.openId
    ).toBe(0);

    expect(
      (await redirected(() => legacy.default({ searchParams: Promise.resolve({}) }))).url
    ).toBe('/dokumente');
    expect(
      (
        await redirected(() =>
          legacy.default({ searchParams: Promise.resolve({ hinweis: 'recht' }) })
        )
      ).url
    ).toBe('/dokumente?hinweis=recht');
    expect(
      (
        await redirected(() =>
          legacy.default({ searchParams: Promise.resolve({ sort: ['desc'], hinweis: ['datei'] }) })
        )
      ).url
    ).toBe('/dokumente?sort=desc&hinweis=datei');
    signIn({ ...writer, documents_access: 'none' });
    expect((await redirected(() => page.default({ searchParams: Promise.resolve({}) }))).url).toBe(
      '/'
    );
  });
});

describe('aktionen', () => {
  it('prueft antraege, belege und stimmen', async () => {
    const actions = await import('../app/actions.js');
    await expectFlash(() => actions.saveAuditDate(formData({})), 'recht');
    signIn(reader);
    await expectFlash(() => actions.addApplication(formData({})), 'recht');
    signIn();
    await expectFlash(() => actions.saveAuditDate(formData({ lastAuditDate: 'gestern' })), 'datum');
    await actions.saveAuditDate(formData({ lastAuditDate: '' }));
    state.settingsDate = '2020-01-01';
    await expectFlash(
      () => actions.saveAuditDate(formData({ lastAuditDate: '2019-01-01' })),
      'zeitraum'
    );
    await actions.saveAuditDate(formData({ lastAuditDate: '2020-01-01' }));
    await actions.saveAuditDate(formData({ lastAuditDate: '2021-01-01' }));

    await expectFlash(
      () =>
        actions.addApplication(
          formData({
            applicant: 'Ada Lovelace',
            applicationDate: '2024-01-02',
            purpose: 'Werkstatt',
            amount: '10',
          })
        ),
      'adresse'
    );
    await expectFlash(
      () => actions.addApplication(formData({ applicant: '', sort: 'asc', filter: 'offen' })),
      'antrag'
    );
    await actions.addApplication(
      formData({
        applicant: 'ada@example.de',
        applicationDate: '2024-01-02',
        purpose: 'Werkstatt',
        amount: '10,50',
      })
    );
    state.failSql = 'INSERT INTO applications';
    state.failError = { digest: 'NEXT_REDIRECT', url: '/?hinweis=antrag' };
    await expect(
      actions.addApplication(
        formData({
          applicant: 'ada@example.de',
          applicationDate: '2024-01-02',
          purpose: 'Werkstatt',
          amount: '10',
        })
      )
    ).rejects.toMatchObject({ digest: 'NEXT_REDIRECT' });
    state.failSql = '';

    await expectFlash(() => actions.removeApplication(formData({})), 'antrag');
    state.deleteRowCount = 0;
    await expectFlash(() => actions.removeApplication(formData({ applicationId: '4' })), 'stimmen');
    state.deleteRowCount = 1;
    await actions.removeApplication(formData({ applicationId: '4' }));

    await expectFlash(
      () => actions.updateApplication(formData({ applicationId: '4', applicant: 'Ada Lovelace' })),
      'adresse'
    );
    await expectFlash(() => actions.updateApplication(formData({})), 'antrag');
    state.updateError = 'geaendert';
    await expectFlash(
      () =>
        actions.updateApplication(
          formData({
            applicationId: '4',
            applicant: 'ada@example.de',
            applicationDate: '2024-01-02',
            purpose: 'Werkstatt',
            amount: '10',
          })
        ),
      'geaendert'
    );
    state.updateError = null;
    state.updateRowCount = 0;
    await expectFlash(
      () =>
        actions.updateApplication(
          formData({
            applicationId: '4',
            applicant: 'ada@example.de',
            applicationDate: '2024-01-02',
            purpose: 'Werkstatt',
            amount: '10',
            sort: 'asc',
            filter: 'offen',
          })
        ),
      'geaendert'
    );
    state.updateRowCount = 1;
    await actions.updateApplication(
      formData({
        applicationId: '4',
        applicant: 'ada@example.de',
        applicationDate: '2024-01-02',
        purpose: 'Werkstatt',
        amount: '10',
      })
    );

    await expectFlash(() => actions.addReceipts(formData({ applicationId: '4' })), 'beleg');
    const data = new FormData();
    data.set('applicationId', '4');
    data.append('files', new File([], 'leer.pdf'));
    data.append('files', new File([Uint8Array.from([1])], 'hinweis.txt'));
    await expectFlash(() => actions.addReceipts(data), 'beleg');
    state.fileCount = 12;
    await expectFlash(
      () => actions.addReceipts(formData({ applicationId: '4', files: [pdf()] })),
      'beleg'
    );
    state.fileCount = 0;
    state.openApplication = false;
    await expectFlash(
      () =>
        actions.addReceipts(formData({ applicationId: '4', files: [pdf(), pdf('zweiter.pdf')] })),
      'geaendert'
    );
    state.openApplication = true;
    await actions.addReceipts(formData({ applicationId: '4', files: [pdf()] }));

    await expectFlash(() => actions.removeReceipt(formData({ fileId: '0' })), 'beleg');
    state.deleteRowCount = 0;
    await expectFlash(() => actions.removeReceipt(formData({ fileId: '3' })), 'geaendert');
    state.deleteRowCount = 1;
    await actions.removeReceipt(formData({ fileId: '3' }));

    await expectFlash(
      () => actions.castVote(formData({ applicationId: '4', decision: 'later' })),
      'antrag'
    );
    state.openApplication = false;
    await expectFlash(
      () => actions.castVote(formData({ applicationId: '4', decision: 'yes' })),
      'antrag'
    );
    state.openApplication = true;
    state.voteClosed = true;
    await expectFlash(
      () => actions.castVote(formData({ applicationId: '4', decision: 'no' })),
      'geschlossen'
    );
    state.voteClosed = false;
    state.sealed = true;
    await expectFlash(
      () => actions.castVote(formData({ applicationId: '4', decision: 'yes' })),
      'geschlossen'
    );
    state.sealed = false;
    state.voteTally = { vote_yes_count: 2, vote_eligible_count: 3 };
    await expectFlash(
      () => actions.castVote(formData({ applicationId: '4', decision: 'no' })),
      'beschlossen'
    );
    state.voteTally = { vote_yes_count: 0, vote_eligible_count: 3 };
    state.previousDecision = 'yes';
    await actions.castVote(formData({ applicationId: '4', decision: 'no' }));
    state.previousDecision = 'no';
    await actions.castVote(formData({ applicationId: '4', decision: 'yes' }));
    state.previousDecision = null;
    await actions.castVote(formData({ applicationId: '4', decision: 'yes' }));

    signIn(reader);
    await expectFlash(
      () => actions.setVotingClosed(formData({ applicationId: '4', closed: 'true' })),
      'schatzmeister'
    );
    signIn({ ...writer, role_label: 'Vorsitzende', is_treasurer: false });
    await expectFlash(
      () => actions.setVotingClosed(formData({ applicationId: '4', closed: 'true' })),
      'schatzmeister'
    );
    signIn();
    await expectFlash(() => actions.setVotingClosed(formData({})), 'antrag');
    await expectFlash(
      () => actions.setVotingClosed(formData({ applicationId: '4', closed: 'false' })),
      'versiegelt'
    );
    state.sealApplication = false;
    await expectFlash(
      () => actions.setVotingClosed(formData({ applicationId: '4', closed: 'true' })),
      'antrag'
    );
    state.sealApplication = true;
    state.receiptFile = false;
    await actions.setVotingClosed(formData({ applicationId: '4', closed: 'true' }));
    state.receiptFile = true;
    await actions.setVotingClosed(formData({ applicationId: '4', closed: 'true' }));
  });

  it('sendet die Vorankündigung nur mit Mitgliederzugang', async () => {
    const actions = await import('../app/actions.js');
    expect((await actions.sendDebitNotice()).error).toContain('Berechtigung');
    signIn(guest);
    expect((await actions.sendDebitNotice()).error).toContain('Berechtigung');
    signIn(reader);
    expect((await actions.sendDebitNotice()).error).toContain('Berechtigung');
    signIn();
    state.confirmedRows = [];
    expect((await actions.sendDebitNotice()).error).toContain('keine Mitglieder');
    state.failSql = 'confirmed_at IS NOT NULL';
    expect((await actions.sendDebitNotice()).error).toContain('nicht gesendet');
    state.failSql = '';
    state.confirmedRows = [];
  });

  it('verwaltet benutzer und sitzungen', async () => {
    const actions = await import('../app/actions.js');
    const { sendPlainMail } = await import('../lib/mail.mjs');
    await expectFlash(() => actions.addUser(formData({ name: 'Bea Berg' })), 'recht');
    signIn();
    await expectFlash(
      () => actions.addUser(formData({ name: '', roles: ['beisitz'] })),
      'benutzer'
    );
    await expectFlash(() => actions.addUser(formData({ name: 'Bea Berg' })), 'benutzer');
    await expectFlash(
      () => actions.addUser(formData({ name: 'Bea Berg', roles: ['unbekannt'] })),
      'benutzer'
    );
    state.failSql = 'INSERT INTO users';
    state.failError = { code: '23505' };
    await expectFlash(
      () =>
        actions.addUser(
          formData({
            name: 'Bea Berg',
            roles: ['beisitz'],
            applicationsAccess: 'write',
            membersAccess: 'read',
          })
        ),
      'benutzer'
    );
    state.failError = { code: 'other' };
    await expectFlash(
      () => actions.addUser(formData({ name: 'Bea Berg', roles: ['schatzmeister'] })),
      'benutzer'
    );
    state.failSql = '';
    const created = await actions.addUser(
      formData({ name: 'Bea Berg', canWrite: 'on', membersAccess: 'write', roles: ['vorsitz'] })
    );
    expect(created.name).toBe('Bea');
    expect(created.loginUrl.startsWith('https://schulverein.vercel.app/')).toBe(true);
    await actions.addUser(
      formData({ name: 'Bea Berg', membersAccess: 'anders', roles: ['mitglieder'] })
    );

    await expectFlash(() => actions.deactivateUserToken(formData({})), 'benutzer');
    state.userLookup.found = false;
    await expectFlash(() => actions.deactivateUserToken(formData({ userId: '2' })), 'benutzer');
    state.userLookup = { found: true, join_link: true, has_voted: false };
    await expectFlash(() => actions.deactivateUserToken(formData({ userId: '2' })), 'recht');
    state.userLookup.join_link = false;
    state.updateRowCount = 0;
    await expectFlash(() => actions.deactivateUserToken(formData({ userId: '2' })), 'recht');
    state.userLookup.found = false;
    await expectFlash(() => actions.deactivateUserToken(formData({ userId: '2' })), 'benutzer');
    state.userLookup.found = true;
    state.updateRowCount = 1;
    await actions.deactivateUserToken(formData({ userId: '2' }));

    globalThis.__next.cookies.clear();
    expect((await redirected(() => actions.renewUserToken(formData({ userId: '1' })))).url).toBe(
      '/'
    );
    signIn(reader);
    await expectFlash(() => actions.renewUserToken(formData({})), 'benutzer');
    await expectFlash(() => actions.renewUserToken(formData({ userId: '9' })), 'recht');
    state.userLookup.found = false;
    await expectFlash(() => actions.renewUserToken(formData({ userId: '2' })), 'benutzer');
    state.userLookup = { found: true, join_link: true, has_voted: false };
    await expectFlash(() => actions.renewUserToken(formData({ userId: '2' })), 'recht');
    state.userLookup.join_link = false;
    state.updateRowCount = 0;
    await expectFlash(() => actions.renewUserToken(formData({ userId: '2' })), 'recht');
    state.userLookup.found = false;
    await expectFlash(() => actions.renewUserToken(formData({ userId: '2' })), 'benutzer');
    state.userLookup.found = true;
    state.updateRowCount = 1;
    const renewed = await actions.renewUserToken(formData({ userId: '2' }));
    expect(renewed.joinLink).toBe(false);
    signIn();
    expect((await actions.renewUserToken(formData({ userId: '1' }))).id).toBe(1);

    await expectFlash(() => actions.removeUser(formData({ userId: '0' })), 'benutzer');
    state.userLookup.found = false;
    await expectFlash(() => actions.removeUser(formData({ userId: '2' })), 'benutzer');
    state.userLookup = { found: true, join_link: true, has_voted: false };
    await expectFlash(() => actions.removeUser(formData({ userId: '2' })), 'recht');
    state.userLookup = { found: true, join_link: false, has_voted: true };
    await expectFlash(() => actions.removeUser(formData({ userId: '2' })), 'stimme');
    state.userLookup.has_voted = false;
    state.deleteRowCount = 0;
    await expectFlash(() => actions.removeUser(formData({ userId: '2' })), 'stimme');
    state.failSql = 'DELETE FROM sessions';
    state.failError = { message: 'andere' };
    await expectFlash(() => actions.removeUser(formData({ userId: '2' })), 'benutzer');
    state.failSql = '';
    state.deleteRowCount = 1;
    await actions.removeUser(formData({ userId: '2' }));

    await expectFlash(
      () => actions.updateUserAccess(formData({ userId: '2', membersAccess: 'alles' })),
      'benutzer'
    );
    state.userLookup.join_link = true;
    await expectFlash(
      () => actions.updateUserAccess(formData({ userId: '2', membersAccess: 'read' })),
      'recht'
    );
    state.userLookup.join_link = false;
    state.updateRowCount = 0;
    await expectFlash(
      () => actions.updateUserAccess(formData({ userId: '2', membersAccess: 'none' })),
      'benutzer'
    );
    state.updateRowCount = 1;
    await actions.updateUserAccess(
      formData({ userId: '2', applicationsAccess: 'write', membersAccess: 'write' })
    );

    expect(await actions.establishSession('kurz')).toEqual({ ok: false });
    state.loginUser = { id: 10, join_link: true };
    expect(await actions.establishSession('a'.repeat(24))).toEqual({ ok: true });
    state.loginUser = { id: 1, join_link: false };
    state.loginCount = 10;
    expect(await actions.establishSession('b'.repeat(24))).toEqual({ ok: true });
    state.loginCount = 1;
    state.tokenHint = true;
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    expect(await actions.establishSession('c'.repeat(24))).toEqual({ ok: true });
    expect((await redirected(() => actions.logout())).url).toBe('/');
    process.env.NODE_ENV = previous;
    globalThis.__next.cookies.set('sv_session', 'session');
    globalThis.__next.cookies.set('sv_join', 'join');
    expect((await redirected(() => actions.logout())).url).toBe('/');

    state.user = joinUser;
    globalThis.__next.cookies.set('sv_join', 'join');
    expect(await actions.lockJoinSession()).toEqual({ ok: true });
    globalThis.__next.cookies.clear();
    state.user = null;
    expect(await actions.lockJoinSession()).toEqual({ ok: false });
    globalThis.__next.cookies.set('sv_session', 'session');
    state.user = writer;
    expect(await actions.lockJoinSession()).toEqual({ ok: false });
    state.user = joinUser;
    expect(await actions.lockJoinSession()).toEqual({ ok: true, moved: true });

    expect(await actions.lookupBank('')).toBeNull();
    expect(await actions.lookupBank('20050550')).toBeNull();
    state.bank = { bic: 'GENODEF1NMS', name: 'VR Bank' };
    expect(await actions.lookupBank('20050550')).toEqual({ bic: 'GENODEF1NMS', name: 'VR Bank' });
  });

  it('speichert mitglieder, vorlagen und beitritte', async () => {
    const actions = await import('../app/actions.js');
    const { sendPlainMail, sendPlainMails } = await import('../lib/mail.mjs');
    const fields = {
      accountHolder: 'Ada Ahl',
      contribution: '25',
      email: 'ada@example.de',
      iban: 'DE89370400440532013000',
      joinedOn: '2020-01-02',
      letter: 'A',
    };
    state.bank = { bic: 'COBADEFFXXX', name: 'Commerzbank' };
    signIn();

    expect((await redirected(() => actions.resendMemberConfirmation(formData({})))).url).toBe(
      '/mitglieder'
    );
    state.oneMember = [];
    await expectFlash(
      () => actions.resendMemberConfirmation(formData({ memberId: '4', email: 'ada@example.de' })),
      'mitglied'
    );
    state.oneMember = [storedMember({}, { confirmed_at: null })];
    await expectFlash(
      () =>
        actions.resendMemberConfirmation(
          formData({ memberId: '4', email: 'ungueltig', letter: 'A' })
        ),
      'mitglied'
    );
    sendPlainMail.mockResolvedValueOnce(false);
    await expectFlash(
      () =>
        actions.resendMemberConfirmation(
          formData({ memberId: '4', email: 'ada@example.de', letter: 'A' })
        ),
      'zustellung'
    );
    state.updateRowCount = 0;
    await expectFlash(
      () => actions.resendMemberConfirmation(formData({ memberId: '4', email: 'ada@example.de' })),
      'mitglied'
    );
    state.updateRowCount = 1;
    state.oneMember = [storedMember({ accountHolder: '' }, { confirmed_at: null })];
    await expectFlash(
      () => actions.resendMemberConfirmation(formData({ memberId: '4', email: 'ada@example.de' })),
      'bearbeiten=4'
    );

    expect((await redirected(() => actions.updateMember(formData({ memberId: '0' })))).url).toBe(
      '/mitglieder'
    );
    await expectFlash(
      () => actions.updateMember(formData({ memberId: '4', letter: 'A' })),
      'mitglied'
    );
    state.oneMember = [];
    await expectFlash(
      () => actions.updateMember(formData({ ...fields, memberId: '4', contribution: '0,01' })),
      'mitglied'
    );
    state.oneMember = [storedMember()];
    state.updateRowCount = 0;
    await expectFlash(
      () => actions.updateMember(formData({ ...fields, memberId: '4', contribution: '0,01' })),
      'mitglied'
    );
    state.updateRowCount = 1;
    state.failSql = 'SET payload';
    await expectFlash(
      () =>
        actions.updateMember(
          formData({ ...fields, memberId: '4', contribution: '0,01', letter: 'A' })
        ),
      'schluessel'
    );
    state.failSql = '';
    expect(
      (
        await redirected(() =>
          actions.updateMember(formData({ ...fields, memberId: '4', contribution: '0,01' }))
        )
      ).url
    ).toBe('/mitglieder?buchstabe=A');

    state.deleteRowCount = 0;
    expect(
      (await redirected(() => actions.deleteMember(formData({ memberId: '4', letter: 'A' })))).url
    ).toBe('/mitglieder?buchstabe=A');
    state.deleteRowCount = 1;
    state.oneMember = [];
    expect(
      (await redirected(() => actions.deleteMember(formData({ memberId: '4', sendExitMail: '1' }))))
        .url
    ).toBe('/mitglieder');
    state.oneMember = [storedMember({ email: '' })];
    await expectFlash(
      () => actions.deleteMember(formData({ memberId: '4', sendExitMail: '1' })),
      'keine-mail'
    );
    state.oneMember = [storedMember()];
    sendPlainMail.mockResolvedValueOnce(false);
    await expectFlash(
      () => actions.deleteMember(formData({ memberId: '4', sendExitMail: '1', letter: 'A' })),
      'austritt-mail'
    );
    sendPlainMail.mockRejectedValueOnce(new Error('smtp'));
    await expectFlash(
      () => actions.deleteMember(formData({ memberId: '4', sendExitMail: '1' })),
      'austritt-mail'
    );
    expect(
      (await redirected(() => actions.deleteMember(formData({ memberId: '4', sendExitMail: '1' }))))
        .url
    ).toBe('/mitglieder');
    expect((await redirected(() => actions.restoreMember(formData({ memberId: '0' })))).url).toBe(
      '/mitglieder'
    );
    expect(
      (await redirected(() => actions.restoreMember(formData({ memberId: '4', letter: 'A' })))).url
    ).toBe('/mitglieder?buchstabe=A');

    signIn(guest);
    await expectFlash(
      () => actions.saveMailTemplate(formData({ templateId: 'beitritt' })),
      '/vorlagen?vorlage=beitritt'
    );
    signIn(reader);
    await expectFlash(
      () => actions.saveMailTemplate(formData({ templateId: 'beitritt' })),
      '/vorlagen?vorlage=beitritt'
    );
    signIn();
    await expectFlash(
      () =>
        actions.saveMailTemplate(formData({ templateId: 'beitritt', subject: '', body: 'Text' })),
      'vorlage'
    );
    state.updateRowCount = 0;
    await expectFlash(
      () =>
        actions.saveMailTemplate(
          formData({ templateId: 'beitritt', subject: 'Betreff', body: 'Text' })
        ),
      'vorlage'
    );
    await expectFlash(
      () =>
        actions.saveMailTemplate(
          formData({ templateId: 'unbekannt', subject: 'Betreff', body: 'Text' })
        ),
      'vorlage'
    );
    state.updateRowCount = 1;
    await expectFlash(
      () =>
        actions.saveMailTemplate(
          formData({ templateId: 'beitritt', subject: 'Betreff\nZeile', body: 'Text\r\nmehr' })
        ),
      'gespeichert'
    );

    signIn(reader);
    expect((await redirected(() => actions.sendAssemblyInvitation(null, formData({})))).url).toBe(
      '/mitglieder'
    );
    signIn({ ...writer, role_label: 'Kasse' });
    expect(
      (await redirected(() => actions.sendAssemblyInvitation(null, formData({ mode: 'test' })))).url
    ).toBe('/mitglieder');
    signIn();
    expect(await actions.sendAssemblyInvitation(null, formData({ mode: 'anders' }))).toEqual({
      error: 'Der Versand konnte nicht gestartet werden.',
    });
    const deliver = vi.spyOn(invitation, 'deliverInvitation');
    deliver.mockResolvedValue({ message: 'gesendet' });
    expect(
      await actions.sendAssemblyInvitation(
        null,
        formData({ mode: 'test', subject: 'Hallo', body: 'Text' })
      )
    ).toEqual({ message: 'gesendet' });
    expect(await actions.sendAssemblyInvitation(null, formData({ mode: 'all' }))).toEqual({
      message: 'gesendet',
    });
    deliver.mockRejectedValue(new Error('smtp'));
    expect(await actions.sendAssemblyInvitation(null, formData({ mode: 'all' }))).toEqual({
      error: 'Die Einladung konnte nicht gesendet werden.',
      done: true,
    });
    deliver.mockRestore();

    state.joinRecorder = false;
    expect(await actions.submitJoinFeedback(formData({ feedback: 'Hallo' }))).toEqual({
      error: 'adresse',
    });
    expect(await actions.submitJoin(formData({}))).toEqual({ error: 'angaben' });
    state.joinRecorder = true;
    expect(await actions.submitJoinFeedback(formData({}))).toEqual({ error: 'leer' });
    expect(await actions.submitJoinFeedback(formData({ feedback: 'x'.repeat(2001) }))).toEqual({
      error: 'lang',
    });
    expect(await actions.submitJoinFeedback(formData({ feedback: 'Danke' }))).toEqual({
      error: 'adresse',
    });
    expect(await actions.submitJoinFeedback(formData({ feedback: 'Danke', email: '   ' }))).toEqual(
      { error: 'adresse' }
    );
    expect(
      await actions.submitJoinFeedback(formData({ feedback: 'Danke', email: 'kein' }))
    ).toEqual({ error: 'adresse' });
    state.nonceCount = 20;
    expect(
      await actions.submitJoinFeedback(
        formData({ feedback: 'Danke', email: 'feedback@example.com' })
      )
    ).toEqual({ error: 'rate' });
    state.nonceCount = 0;
    sendPlainMail.mockClear();
    expect(
      await actions.submitJoinFeedback(
        formData({ feedback: 'Danke', email: 'feedback@example.com' })
      )
    ).toEqual({ ok: true });
    expect(sendPlainMail).not.toHaveBeenCalled();

    const submit = vi.spyOn(joinLib, 'submitJoinRequest');
    submit.mockResolvedValue({ ok: true });
    expect(await actions.submitJoin(formData({}))).toEqual({ ok: true });
    submit.mockResolvedValue({ error: 'email' });
    expect(await actions.submitJoin(formData({}))).toEqual({ error: 'email' });
    submit.mockResolvedValue(undefined);
    expect(await actions.submitJoin(formData({}))).toBeUndefined();
    submit.mockRestore();

    expect((await redirected(() => actions.confirmJoin(formData({ token: 'kurz' })))).url).toBe(
      '/beitritt/bestaetigt'
    );
    const confirm = vi.spyOn(joinLib, 'confirmJoinRequest');
    confirm.mockResolvedValue({
      ok: true,
      welcome: { email: 'ada@example.de', accountHolder: 'Ada Ahl' },
    });
    expect(
      (
        await redirected(() =>
          actions.confirmJoin(formData({ token: 'a'.repeat(24), mandateHash: 'hash' }))
        )
      ).url
    ).toBe('/beitritt/bestaetigt');
    confirm.mockResolvedValue({ ok: true });
    sendPlainMails.mockResolvedValueOnce([]);
    expect(
      (
        await redirected(() =>
          actions.confirmJoin(formData({ token: 'b'.repeat(24), mandateHash: 'hash' }))
        )
      ).url
    ).toBe('/beitritt/bestaetigt');
    confirm.mockResolvedValue({ error: 'neu' });
    await expectFlash(
      () => actions.confirmJoin(formData({ token: 'c'.repeat(24) })),
      'hinweis=neu'
    );
    confirm.mockResolvedValue({ error: 'belegt' });
    await expectFlash(
      () => actions.confirmJoin(formData({ token: 'd'.repeat(24) })),
      'hinweis=belegt'
    );
    confirm.mockResolvedValue({ error: 'anders' });
    await expectFlash(
      () => actions.confirmJoin(formData({ token: 'e'.repeat(24) })),
      'hinweis=ungueltig'
    );
    confirm.mockRestore();
  });
});
