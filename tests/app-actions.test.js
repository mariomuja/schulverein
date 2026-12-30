import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formData, redirected, useTestState } from './helpers.js';
import { decryptIban, encryptMember } from '../lib/member-secret.js';
import { issueJoinSeal } from '../lib/join-seal.mjs';
import { sendComposedMail, sendPlainMail, sendPlainMails } from '../lib/mail.mjs';
import { clipInvoiceFiles } from '../lib/payment-snippet.js';
import { getUser } from '../lib/auth.js';
import { readStatementPdf } from '../lib/statement.mjs';
import {
  confirmJoinRequest,
  joinMandate,
  mandateHash,
  notifyBoardNewMember,
  readWelcomeMember,
  resendJoinByHandle,
  resendJoinConfirmation,
  resendJoinConfirmationById,
  sendWelcomeMail,
  submitJoinRequest,
} from '../lib/join.js';
import { resetEmailColumnCache } from '../lib/user-columns.mjs';
import {
  addApplication,
  addProtocols,
  addReceipts,
  addStatementFiles,
  addUser,
  attachMandatePhoto,
  castVote,
  confirmJoin,
  deactivateUserToken,
  deleteMember,
  establishSession,
  lockJoinSession,
  logout,
  lookupBank,
  markDocumentNoticesSeen,
  removeApplication,
  removeProtocol,
  removeStatementFile,
  saveProtocolDate,
  readInvoicePayment,
  removeReceipt,
  reportJoinFailure,
  removeUser,
  renewUserToken,
  resendJoinMail,
  resendMandateLink,
  resendMemberConfirmation,
  resendWelcomeMail,
  restoreMember,
  saveApplicationPayment,
  saveAuditDate,
  saveMailTemplate,
  sendBoardMail,
  sendAssemblyInvitation,
  setVotingClosed,
  submitJoin,
  submitJoinFeedback,
  updateApplication,
  updateMember,
  updateUserAccess,
  updateUserEmail,
} from '../app/actions.js';

vi.mock('../lib/payment-snippet.js', () => ({
  clipInvoiceFiles: vi.fn(async () => null),
}));

vi.mock('../lib/statement.mjs', () => ({
  readStatementPdf: vi.fn(async () => ({
    ok: true,
    entries: [
      {
        kind: 'income',
        bookedOn: '2026-01-02',
        purpose: 'Beitrag',
        amountCents: 100,
        entryKey: 'test-key',
      },
    ],
  })),
  assignStatementAccount: vi.fn((parsed) => parsed),
  partsFromStatement: (read) => (read?.ok ? [read] : []),
}));

vi.mock('../lib/mail.mjs', () => ({
  sendPlainMail: vi.fn(async () => true),
  sendPlainMails: vi.fn(async (messages) => messages.map(() => true)),
  sendComposedMail: vi.fn(async () => true),
}));

vi.mock('../lib/auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  globalThis.__authActual = actual;
  return {
    ...actual,
    getUser: vi.fn((...args) => actual.getUser(...args)),
  };
});

vi.mock('../lib/join.js', async (importOriginal) => {
  const actual = await importOriginal();
  globalThis.__joinActual = actual;
  return {
    ...actual,
    confirmJoinRequest: vi.fn((...args) => actual.confirmJoinRequest(...args)),
    notifyBoardNewMember: vi.fn(async () => true),
    readWelcomeMember: vi.fn((...args) => actual.readWelcomeMember(...args)),
    resendJoinByHandle: vi.fn((...args) => actual.resendJoinByHandle(...args)),
    resendJoinConfirmation: vi.fn((...args) => actual.resendJoinConfirmation(...args)),
    resendJoinConfirmationById: vi.fn((...args) => actual.resendJoinConfirmationById(...args)),
    sendWelcomeMail: vi.fn((...args) => actual.sendWelcomeMail(...args)),
    submitJoinRequest: vi.fn((...args) => actual.submitJoinRequest(...args)),
  };
});

useTestState();

const writer = {
  id: 7,
  name: 'Ada Vorsitz',
  role_label: 'Vorsitz',
  can_write: true,
  is_treasurer: true,
  members_access: 'write',
  join_link: false,
};
const token = 'c'.repeat(24);
const state = {};

function ok(rows = [], rowCount = rows.length) {
  return { rows, rowCount };
}

function resetState() {
  for (const key of Object.keys(state)) delete state[key];
}

function when(snippet, result) {
  state.overrides.push([String(snippet).toLowerCase(), result]);
}

function route(sql, params) {
  for (const [snippet, result] of state.overrides) {
    if (sql.includes(snippet)) return typeof result === 'function' ? result() : result;
  }
  if (sql.includes('from sessions s')) return ok(state.sessionUser ? [state.sessionUser] : []);
  if (sql.includes("column_name = 'email'")) return ok([{ '?column?': 1 }], 1);
  if (sql.includes('where join_link = true'))
    return ok(state.joinRecorder ? [state.joinRecorder] : []);
  if (sql.includes('select id, join_link from users where login_token'))
    return ok(state.loginUser ? [state.loginUser] : []);
  if (sql.includes('update users as account')) {
    return ok([
      { login_count: state.loginCount ?? 1, token_hint_pending: state.tokenHint === true },
    ]);
  }
  if (sql.includes('insert into sessions') || sql.includes('delete from sessions')) return ok();
  if (sql.includes('has_voted')) return ok(state.removableUser ? [state.removableUser] : []);
  if (sql.includes('select join_link') && sql.includes('from users where id')) {
    if (state.targetMissing) return ok();
    return ok([state.targetUser ?? { join_link: false, email: '' }]);
  }
  if (sql.includes('set login_token = null')) return state.deactivated ?? ok([{ name: 'Bea' }]);
  if (sql.includes('set login_token = $2'))
    return state.renewed ?? ok([{ name: 'Bea', join_link: false }]);
  if (sql.includes('select id from users where id'))
    return ok(state.userExists === false ? [] : [{ id: 4 }]);
  if (sql.includes('insert into users')) {
    state.lastUserInsert = params;
    if (state.userInsert === 'dup') {
      const error = new Error('dup');
      error.code = '23505';
      throw error;
    }
    if (state.userInsert === 'boom') throw new Error('boom');
    return ok([{ id: 8 }]);
  }
  if (sql.includes('delete from users')) {
    if (state.removeUserMode === 'keep') return ok([], 0);
    if (state.removeUserMode === 'boom') throw new Error('db-down');
    if (state.removeUserMode === 'null') throw null;
    return ok([{ name: 'Bea' }]);
  }
  if (sql.includes('set can_write'))
    return ok(state.accessMissing ? [] : [state.accessRow ?? { name: 'Bea' }]);
  if (sql.includes('current_amount')) {
    if (state.currentMissing) return ok();
    return ok([
      state.currentAmount ?? { current_amount: 1000000, yes_count: 0, eligible_count: 1 },
    ]);
  }
  if (sql.includes('vote_yes_count')) {
    return ok([state.voteTally ?? { vote_yes_count: 0, vote_eligible_count: 0 }]);
  }
  if (sql.includes('from users') && sql.includes('can_write')) return ok(state.writers ?? []);
  if (sql.includes('from users') && sql.includes('btrim(email)')) return ok(state.writers ?? []);
  if (sql.includes('last_audit_date')) {
    if (!Object.prototype.hasOwnProperty.call(state, 'auditDate')) return ok();
    return ok([{ last_audit_date: state.auditDate }]);
  }
  if (sql.includes('update settings')) return ok([], 1);
  if (sql.includes('insert into applications')) return ok([{ id: 3 }]);
  if (sql.includes('delete from applications')) return ok([], state.deleteApplicationCount ?? 1);
  if (sql.includes('set application_date')) return state.applicationUpdate ?? ok([], 1);
  if (sql.includes('set voting_closed = true')) return ok([], 1);
  if (sql.includes('application_applicant')) {
    return ok([
      state.applicationMail ?? {
        application_applicant: '',
        application_purpose: '',
        application_amount: 0,
      },
    ]);
  }
  if (sql.includes('as closed from applications where id = $1 for update')) {
    if (state.openCount === 0) return ok([], 0);
    return ok([{ closed: Boolean(state.receiptClosed) }]);
  }
  if (sql.includes('select voting_closed from applications'))
    return ok(state.votingRow ?? [{ voting_closed: false }]);
  if (sql.includes('voting_closed = false') && sql.includes('for update'))
    return ok([], state.openCount ?? 1);
  if (sql.includes('from applications') && sql.includes('for update'))
    return ok(state.sealApplication ? [state.sealApplication] : []);
  if (sql.includes('select id from vote_records')) return ok([], state.sealRecordCount ?? 0);
  if (sql.includes('from vote_records where application_id')) return ok([], state.sealedCount ?? 0);
  if (sql.includes('select 1 from application_files')) return ok([], state.hasReceipt ? 1 : 0);
  if (sql.includes('as n from application_files')) return ok([{ n: state.receiptCount ?? 0 }]);
  if (sql.includes('delete from application_files')) {
    return state.removedReceipt ?? ok([{ application_id: 3, file_name: 'beleg.pdf' }]);
  }
  if (sql.includes('set document_date')) return ok([], state.protocolDateCount ?? 1);
  if (sql.includes('as n from meeting_protocols')) return ok([{ n: state.protocolCount ?? 0 }]);
  if (sql.includes('as n from statement_files')) return ok([{ n: state.statementCount ?? 0 }]);
  if (sql.includes('delete from statement_files')) return ok([{ file_name: 'auszug.pdf' }]);
  if (sql.includes('insert into meeting_protocols')) {
    if (state.protocolInsert === 'boom') throw new Error('db');
    return ok();
  }
  if (sql.includes('insert into application_files') || sql.includes('insert into votes'))
    return ok();
  if (sql.includes('select decision from votes'))
    return ok(state.previousVote ? [state.previousVote] : []);
  if (sql.includes('insert into vote_records')) return ok([{ id: 4 }]);
  if (sql.includes('insert into vote_record_ballots')) return ok();
  if (sql.includes('from bank_codes where blz = $1')) return ok(state.bank ? [state.bank] : []);
  if (sql.includes('pg_advisory_xact_lock')) {
    if (state.lockError) throw new Error('lock');
    return ok();
  }
  if (
    sql.includes('from members') &&
    sql.includes('for update') &&
    sql.includes('confirm_hash = $1')
  ) {
    return ok(state.pendingMember ? [state.pendingMember] : []);
  }
  if (sql.includes('from mail_outbox') && sql.includes('idempotency_key = $1')) {
    return ok([{ sent_at: null, attempts: 0 }]);
  }
  if (sql.includes('ip_hash') && sql.includes('from join_requests'))
    return ok(state.ipJoinRows ?? []);
  if (sql.includes('from join_requests j')) return ok(state.joinRequest ? [state.joinRequest] : []);
  if (sql.includes('for update') && sql.includes('confirmed_at is not null')) {
    return ok(state.memberRow ? [{ id: state.memberRow.id }] : []);
  }
  if (
    sql.includes('confirmed_at is not null') &&
    sql.includes('deleted_at is null') &&
    sql.includes('from members')
  ) {
    return ok(state.memberRecords ?? []);
  }
  if (sql.includes('insert into member_numbers')) {
    if (state.numberTaken) {
      const error = new Error('mitgliedsnummer belegt');
      error.code = 'nummer';
      throw error;
    }
    return ok([{ number: 1 }]);
  }
  if (sql.includes('from member_numbers') && sql.includes('where number')) {
    return ok(state.numberOwner ? [state.numberOwner] : []);
  }
  if (sql.includes('insert into members')) {
    if (state.memberInsert === 'boom') throw new Error('key');
    return ok([{ id: 5 }]);
  }
  if (sql.includes('set payload = $2, confirm_hash')) return ok([], state.draftUpdateCount ?? 1);
  if (sql.includes('set deleted_at = now()')) return ok([], state.deleteMemberCount ?? 1);
  if (sql.includes('delete from members') && sql.includes('confirmed_at is null')) {
    return ok([], state.purgeDraftCount ?? 1);
  }
  if (sql.includes('set deleted_at = null')) return ok([], 1);
  if (sql.includes('set payload = $2, joined_on = $3')) {
    if (state.memberUpdate === 'boom') throw new Error('key');
    return ok([], state.updateMemberCount ?? 1);
  }
  if (sql.includes('from member_mandate_files')) return ok(state.mandatePhotoExists ? [{}] : []);
  if (sql.includes('insert into member_mandate_files')) return ok();
  if (sql.includes('where id = $1') && sql.includes('from members'))
    return ok(state.memberRow ? [state.memberRow] : []);
  if (sql.includes('select id, payload from members')) return ok(state.numberRows ?? []);
  if (sql.includes('select payload from members')) return ok(state.memberPayloads ?? []);
  if (sql.includes('update join_nonces'))
    return ok([{ nonce_hash: 'x' }], state.nonceRowCount ?? 1);
  if (sql.includes('insert into join_requests')) return ok();
  if (sql.includes('select payload from join_requests') && sql.includes('where id')) {
    return ok(state.joinPayloadRows ?? (state.joinRequest ? [state.joinRequest] : []));
  }
  if (
    sql.includes('delete from join_requests') ||
    sql.includes('delete from join_nonces') ||
    sql.includes('insert into join_nonces')
  ) {
    return ok();
  }
  if (sql.includes('rate-limit') && sql.includes('count'))
    return ok([{ cnt: state.rateCount ?? 0 }]);
  if (sql.includes('rate-limit')) return ok();
  if (sql.includes('count(*)')) return ok([{ count: state.count ?? 0 }]);
  if (sql.includes('insert into audit_log')) return ok();
  if (sql.includes('from invitation_deliveries')) return ok(state.deliveries ?? []);
  if (sql.includes('insert into invitation_deliveries')) return ok();
  if (sql.includes('into mail_templates') || sql.includes('update mail_templates')) {
    return ok([], state.templateUpdateCount ?? 1);
  }
  if (sql.includes('from mail_templates')) return ok(state.templates ?? []);
  return null;
}

function installQuery() {
  state.seen = [];
  globalThis.__pg.query.mockImplementation(async (text, params = []) => {
    const sql = String(text).replace(/\s+/g, ' ').toLowerCase();
    state.seen.push(sql);
    const result = await route(sql, params);
    return result ?? ok();
  });
}

function login(user = writer) {
  globalThis.__next.cookies.set('sv_session', 'board-session');
  state.sessionUser = user;
}

function joinLogin() {
  globalThis.__next.cookies.set('sv_join', 'join-session');
  state.sessionUser = {
    id: 2,
    name: 'Neues Mitglied',
    role_label: '',
    can_write: false,
    is_treasurer: false,
    members_access: 'none',
    join_link: true,
  };
}

function boardRedirectExpectation(url) {
  const raw = String(url || '/');
  if (raw.startsWith('/beitritt')) return { path: raw, flash: '' };
  const q = raw.indexOf('?');
  if (q < 0) return { path: raw, flash: '' };
  const base = raw.slice(0, q) || '/';
  const params = new URLSearchParams(raw.slice(q + 1));
  const flash = params.get('hinweis') || '';
  params.delete('hinweis');
  const query = params.toString();
  return { path: query ? `${base}?${query}` : base, flash };
}

async function expectGo(run, url) {
  const outcome = await redirected(run);
  const expected = boardRedirectExpectation(url);
  expect(outcome.url).toBe(expected.path);
  if (expected.flash) expect(globalThis.__next.cookies.get('sv_flash')).toBe(expected.flash);
}

async function expectHiddenGo(run, url) {
  const outcome = await redirected(run);
  const expected = boardRedirectExpectation(url);
  if (outcome.url !== expected.path) throw new Error('unexpected redirect');
  if (expected.flash && globalThis.__next.cookies.get('sv_flash') !== expected.flash) {
    throw new Error('unexpected flash');
  }
}

function assertHttps(value) {
  if (typeof value !== 'string' || !value.startsWith('https://'))
    throw new Error('expected an https url');
}

function assertStored(name) {
  const value = globalThis.__next.cookies.get(name);
  if (typeof value !== 'string' || value.length < 20)
    throw new Error(`cookie ${name} was not stored`);
}

async function withEnv(nodeEnv, run) {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = nodeEnv;
  try {
    return await run();
  } finally {
    process.env.NODE_ENV = previous;
  }
}

function receipt(name = 'beleg.pdf', bytes) {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const pdf = [0x25, 0x50, 0x44, 0x46, 0x2d];
  const data = Uint8Array.from(bytes ?? (String(name).toLowerCase().endsWith('.png') ? png : pdf));
  return {
    name,
    size: data.byteLength,
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
}

function withFiles(entries, lists) {
  const data = formData(entries);
  return {
    get(name) {
      if (Object.prototype.hasOwnProperty.call(lists, name)) {
        const value = lists[name];
        return Array.isArray(value) ? (value[0] ?? null) : value;
      }
      return data.get(name);
    },
    getAll(name) {
      if (Object.prototype.hasOwnProperty.call(lists, name)) {
        const value = lists[name];
        if (value == null) return [];
        return Array.isArray(value) ? value : [value];
      }
      return [...data.getAll(name)];
    },
  };
}

function memberPayload(overrides = {}) {
  return encryptMember({
    memberNumber: '7',
    familyName: 'Lovelace',
    givenName: 'Ada',
    email: 'ada@example.com',
    contributionCents: 2500,
    joinedOn: '2020-01-02',
    bic: '',
    bankName: 'Commerzbank',
    iban: 'DE89370400440532013000',
    accountHolder: 'Ada Lovelace',
    ...overrides,
  });
}

function storedMember(overrides = {}, row = {}) {
  return {
    id: row.id ?? 4,
    payload: memberPayload(overrides),
    confirmed_at: Object.prototype.hasOwnProperty.call(row, 'confirmed_at')
      ? row.confirmed_at
      : null,
    confirmation_note: row.confirmation_note ?? '',
  };
}

const validApplication = {
  applicationDate: '2024-05-06',
  applicant: 'ada@example.de',
  purpose: 'Bücher',
  amount: '12,50',
};

const bank = { bic: 'COBADEFFXXX', name: 'Commerzbank' };

beforeEach(() => {
  resetState();
  state.overrides = [];
  resetEmailColumnCache();
  installQuery();
  getUser.mockImplementation((...args) => globalThis.__authActual.getUser(...args));
  confirmJoinRequest.mockImplementation((...args) =>
    globalThis.__joinActual.confirmJoinRequest(...args)
  );
  readWelcomeMember.mockImplementation((...args) =>
    globalThis.__joinActual.readWelcomeMember(...args)
  );
  resendJoinByHandle.mockImplementation((...args) =>
    globalThis.__joinActual.resendJoinByHandle(...args)
  );
  resendJoinConfirmation.mockImplementation((...args) =>
    globalThis.__joinActual.resendJoinConfirmation(...args)
  );
  resendJoinConfirmationById.mockImplementation((...args) =>
    globalThis.__joinActual.resendJoinConfirmationById(...args)
  );
  sendWelcomeMail.mockImplementation((...args) => globalThis.__joinActual.sendWelcomeMail(...args));
  submitJoinRequest.mockImplementation((...args) =>
    globalThis.__joinActual.submitJoinRequest(...args)
  );
  notifyBoardNewMember.mockReset();
  notifyBoardNewMember.mockResolvedValue(true);
  sendPlainMail.mockReset();
  sendPlainMail.mockResolvedValue(true);
  sendPlainMails.mockReset();
  sendPlainMails.mockImplementation(async (messages) => messages.map(() => true));
  sendComposedMail.mockReset();
  sendComposedMail.mockResolvedValue(true);
  globalThis.__next.headers.set('host', 'example.test');
  globalThis.__next.headers.set('x-forwarded-proto', 'https');
  globalThis.__next.headers.set('x-vercel-ip-country', 'DE');
});

describe('board actor and audit date', () => {
  it('rejects a missing user, a join cookie, and a join account', async () => {
    await expectGo(
      () => saveAuditDate(formData({ lastAuditDate: '2024-05-01' })),
      '/?hinweis=recht'
    );
    globalThis.__next.cookies.set('sv_join', 'join');
    state.sessionUser = { ...writer, join_link: true };
    await expectGo(
      () => saveAuditDate(formData({ lastAuditDate: '2024-05-01' })),
      '/?hinweis=recht'
    );
    globalThis.__next.cookies.delete('sv_join');
    getUser.mockResolvedValueOnce({ id: 2, name: 'Neu', join_link: true, can_write: true });
    await expectGo(
      () => saveAuditDate(formData({ lastAuditDate: '2024-05-01' })),
      '/?hinweis=recht'
    );
  });

  it('rejects a bad date and a date that does not move forward', async () => {
    login();
    await expectGo(
      () => saveAuditDate(formData({ lastAuditDate: '06.05.2024' })),
      '/?hinweis=datum'
    );
    state.auditDate = '2024-05-01';
    await expectGo(() => saveAuditDate(formData({ lastAuditDate: '' })), '/?hinweis=zeitraum');
    await expectGo(
      () => saveAuditDate(formData({ lastAuditDate: '2024-04-01' })),
      '/?hinweis=zeitraum'
    );
  });

  it('keeps an unchanged date, stores a later date, and stores the first date', async () => {
    login();
    state.auditDate = '2024-05-01';
    await saveAuditDate(formData({ lastAuditDate: '2024-05-01' }));
    await saveAuditDate(formData({ lastAuditDate: '2024-06-01' }));
    state.auditDate = null;
    await saveAuditDate(formData({}));
    delete state.auditDate;
    await saveAuditDate(formData({ lastAuditDate: '2024-07-01' }));
    state.auditDate = 0;
    await saveAuditDate(formData({}));
    expect(globalThis.__next.revalidated).toContain('/');
  });
});

describe('applications', () => {
  it('stores payment for the treasurer role and rejects everyone else', async () => {
    login({ ...writer, role_label: 'Beisitzer', can_write: true, is_treasurer: false });
    expect(
      await saveApplicationPayment(formData({ applicationId: '4', paymentTarget: 'supplier' }))
    ).toEqual({ error: 'recht' });
    login({ ...writer, role_label: 'Schatzmeisterin', is_treasurer: false });
    expect(
      await saveApplicationPayment(formData({ applicationId: '4', paymentTarget: 'sonst' }))
    ).toEqual({ error: 'zahlung' });
    expect(
      await saveApplicationPayment(formData({ applicationId: '0', paymentTarget: 'supplier' }))
    ).toEqual({ error: 'antrag' });
    expect(
      await saveApplicationPayment(
        formData({
          applicationId: '4',
          paymentTarget: 'account',
          accountHolder: 'Lieferant GmbH',
          iban: 'DE00',
        })
      )
    ).toEqual({ error: 'iban' });
    when('set payment_target', ok([], 0));
    expect(
      await saveApplicationPayment(formData({ applicationId: '4', paymentTarget: 'account' }))
    ).toEqual({ error: 'antrag' });
    state.overrides.length = 0;
    when('set payment_target', ok([], 1));
    expect(
      await saveApplicationPayment(
        formData({
          applicationId: '4',
          paymentTarget: 'account',
          accountHolder: '  Lieferant   GmbH ',
          iban: 'DE41500105170123456789',
        })
      )
    ).toEqual({ ok: true });
    const stored = [...globalThis.__pg.query.mock.calls]
      .reverse()
      .find((call) => String(call[0]).includes('payment_iban'));
    expect(stored[1][3].startsWith('iban:')).toBe(true);
    expect(decryptIban(stored[1][3])).toBe('DE41500105170123456789');
    expect(state.seen.some((sql) => sql.includes('insert into audit_log'))).toBe(true);
  });

  it('reads an iban from the attached receipts for the treasurer', async () => {
    login({ ...writer, role_label: 'Beisitzer', is_treasurer: false });
    expect(await readInvoicePayment(4)).toEqual({ error: 'recht' });
    login({ ...writer, role_label: 'Schatzmeister', is_treasurer: false });
    expect(await readInvoicePayment(0)).toEqual({ error: 'antrag' });
    expect(await readInvoicePayment(4)).toEqual({ error: 'beleg' });
    when(
      'content_type, content',
      ok([
        { file_name: 'rechnung.pdf', content_type: 'application/pdf', content: Buffer.from('x') },
      ])
    );
    clipInvoiceFiles.mockResolvedValueOnce(null);
    expect(await readInvoicePayment(4)).toEqual({ error: 'keine' });
    when('payment_snippet', ok([], 1));
    clipInvoiceFiles.mockResolvedValueOnce({
      iban: 'DE41500105170123456789',
      holder: 'Lieferant GmbH',
      several: true,
      png: Buffer.from([1, 2, 3]),
    });
    expect(await readInvoicePayment(4)).toEqual({
      ok: true,
      iban: 'DE41500105170123456789',
      holder: 'Lieferant GmbH',
      several: true,
      snippet: true,
    });
    const clipped = [...globalThis.__pg.query.mock.calls]
      .reverse()
      .find((call) => String(call[0]).includes('payment_snippet'));
    expect(decryptIban(clipped[1][2])).toBe('DE41500105170123456789');
    expect(clipInvoiceFiles.mock.calls.at(-1)[2]).toEqual({ seekProvider: true });
    clipInvoiceFiles.mockRejectedValueOnce(new Error('down'));
    expect(await readInvoicePayment(4)).toEqual({ error: 'ocr' });
  });

  it('rejects writers without permission', async () => {
    for (const action of [addApplication, removeApplication, updateApplication]) {
      await expectGo(() => action(formData(validApplication)), '/?hinweis=recht');
    }
    login({
      ...writer,
      role_label: 'Beisitz',
      can_write: true,
      is_treasurer: false,
      applications_access: 'none',
    });
    await expectGo(() => addApplication(formData(validApplication)), '/?hinweis=recht');
    login({
      ...writer,
      role_label: 'Vorsitzender',
      can_write: false,
      applications_access: 'read',
    });
    await expectGo(() => addApplication(formData(validApplication)), '/?hinweis=recht');
  });

  it('rejects incomplete applications and an applicant that is not an email', async () => {
    login();
    await expectGo(
      () =>
        addApplication(
          formData({ ...validApplication, applicant: 'Ada Lovelace', sort: 'asc', filter: 'offen' })
        ),
      '/?sort=asc&filter=offen&hinweis=adresse'
    );
    await expectGo(
      () => addApplication(formData({ ...validApplication, applicant: 'Ada' })),
      '/?hinweis=adresse'
    );
    await expectGo(
      () => addApplication(formData({ applicant: 'ada@example.de', amount: '12,50' })),
      '/?hinweis=antrag'
    );
    const cases = [
      [{ ...validApplication, applicationDate: '' }, 'antrag'],
      [{ ...validApplication, applicant: '' }, 'antrag'],
      [{ ...validApplication, applicant: 'A'.repeat(121) }, 'antrag'],
      [{ ...validApplication, purpose: '' }, 'antrag'],
      [{ ...validApplication, purpose: 'B'.repeat(501) }, 'antrag'],
      [{ ...validApplication, amount: '' }, 'antrag'],
      [{ ...validApplication, amount: '0' }, 'antrag'],
    ];
    for (const [fields, notice] of cases) {
      await expectGo(() => addApplication(formData(fields)), `/?hinweis=${notice}`);
    }
  });

  it('stores an application', async () => {
    login();
    state.writers = [
      { email: 'vorsitz@example.de', role_label: 'Vorsitzender und Schatzmeister' },
      { email: 'stell@example.de', role_label: 'Stellvertretende Vorsitzende' },
      { email: 'bei1@example.de', role_label: 'Beisitzer' },
      { email: 'bei2@example.de', role_label: 'Beisitzer' },
      { email: 'kasse@example.de', role_label: 'Kassenprüfung' },
    ];
    sendComposedMail.mockClear();
    await addApplication(formData(validApplication));
    expect(globalThis.__next.revalidated).toContain('/');
    expect(sendComposedMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ['vorsitz@example.de'],
        cc: ['stell@example.de', 'bei1@example.de', 'bei2@example.de'],
        subject: 'Neuer Förderantrag von ada@example.de',
        purpose: 'neuer-antrag',
      })
    );
    expect(sendComposedMail.mock.calls.at(-1)[0].cc).not.toContain('kasse@example.de');
    const text = sendComposedMail.mock.calls.at(-1)[0].text;
    expect(text).toContain('06.05.24');
    expect(text).toContain('ada@example.de');
    expect(text).toContain('Bücher');
    expect(text).toContain('12,50 €');
    expect(text).toContain('persönlichen Zugang');
    expect(text).toContain('automatisch erstellt');
    expect(text).toContain('nicht verarbeitet');
    sendComposedMail.mockRejectedValueOnce(new Error('smtp'));
    await addApplication(formData(validApplication));
    expect(globalThis.__next.revalidated).toContain('/');
    sendComposedMail.mockClear();
    process.env.SKIP_APPLICATION_MAIL = '1';
    await addApplication(formData(validApplication));
    expect(sendComposedMail).not.toHaveBeenCalled();
    delete process.env.SKIP_APPLICATION_MAIL;
  });

  it('removes an application only when it has no votes', async () => {
    login();
    await expectGo(() => removeApplication(formData({ applicationId: 'abc' })), '/?hinweis=antrag');
    await expectGo(() => removeApplication(formData({ applicationId: '0' })), '/?hinweis=antrag');
    await expectGo(() => removeApplication(formData({ applicationId: '-2' })), '/?hinweis=antrag');
    state.deleteApplicationCount = 0;
    await expectGo(() => removeApplication(formData({ applicationId: '3' })), '/?hinweis=stimmen');
    state.deleteApplicationCount = 1;
    await removeApplication(formData({ applicationId: '3' }));
    expect(globalThis.__next.revalidated).toContain('/');
  });

  it('updates an open application and reports conflicts', async () => {
    login();
    await expectGo(() => updateApplication(formData({ applicationId: 'abc' })), '/?hinweis=antrag');
    await expectGo(
      () =>
        updateApplication(
          formData({ ...validApplication, applicationId: '3', applicant: 'Ada Lovelace' })
        ),
      '/?hinweis=adresse&edit=3'
    );
    await expectGo(
      () => updateApplication(formData({ ...validApplication, applicationId: '3', purpose: '' })),
      '/?hinweis=antrag&edit=3'
    );
    state.applicationUpdate = { error: 'kaputt', rowCount: 1 };
    await expectGo(
      () => updateApplication(formData({ ...validApplication, applicationId: '3' })),
      '/?hinweis=kaputt&edit=3'
    );
    state.applicationUpdate = ok([], 0);
    await expectGo(
      () => updateApplication(formData({ ...validApplication, applicationId: '3' })),
      '/?hinweis=geaendert&edit=3'
    );
    state.applicationUpdate = null;
    await updateApplication(
      formData({ ...validApplication, applicationId: '3', sort: 'asc', filter: 'offen' })
    );
    expect(globalThis.__next.revalidated).toContain('/');
    state.currentMissing = true;
    await expectGo(
      () => updateApplication(formData({ ...validApplication, applicationId: '3' })),
      '/?hinweis=geaendert&edit=3'
    );
    state.currentMissing = false;
    state.currentAmount = { current_amount: 500, yes_count: 1, eligible_count: 1 };
    await expectGo(
      () => updateApplication(formData({ ...validApplication, applicationId: '3' })),
      '/?hinweis=betrag&edit=3'
    );
    state.currentAmount = { current_amount: 2000, yes_count: 1, eligible_count: 1 };
    await updateApplication(formData({ ...validApplication, applicationId: '3' }));
    state.currentAmount = { current_amount: 1250, yes_count: 1, eligible_count: 1 };
    await updateApplication(formData({ ...validApplication, applicationId: '3' }));
    state.currentAmount = { current_amount: 100, yes_count: 0, eligible_count: 1 };
    await updateApplication(formData({ ...validApplication, applicationId: '3' }));
  });
});

describe('receipts and votes', () => {
  it('rejects receipt changes without permission or a usable file', async () => {
    await expectGo(() => addReceipts(formData({ applicationId: '3' })), '/?hinweis=recht');
    await expectGo(() => removeReceipt(formData({ fileId: '4' })), '/?hinweis=recht');
    login();
    const good = receipt();
    await expectGo(() => addReceipts(withFiles({}, { files: [good] })), '/?hinweis=beleg');
    await expectGo(() => addReceipts(formData({ applicationId: '3' })), '/?hinweis=beleg');
    await expectGo(
      () => addReceipts(withFiles({ applicationId: '3' }, { files: [receipt('notiz.txt')] })),
      '/?hinweis=beleg'
    );
    state.openCount = 0;
    await expectGo(
      () =>
        addReceipts(
          withFiles(
            { applicationId: '3' },
            { files: [null, { size: 4 }, receipt('leer.pdf', []), good] }
          )
        ),
      '/?hinweis=geaendert'
    );
    state.openCount = 1;
    state.receiptCount = 12;
    await expectGo(
      () => addReceipts(withFiles({ applicationId: '3' }, { files: [good] })),
      '/?hinweis=beleg'
    );
  });

  it('stores and removes a receipt', async () => {
    login();
    await addReceipts(
      withFiles({ applicationId: '3' }, { files: [receipt(), receipt('zweite.png')] })
    );
    const receiptSql = globalThis.__pg.query.mock.calls.map((call) =>
      String(call[0]).replace(/\s+/g, ' ').toLowerCase()
    );
    const lockSql = receiptSql.find((sql) =>
      sql.includes('as closed from applications where id = $1 for update')
    );
    expect(lockSql).toBeTruthy();
    expect(lockSql).not.toContain('voting_closed = false');
    expect(globalThis.__next.revalidated).toContain('/');
    expect(clipInvoiceFiles.mock.calls.at(-1)[2]).toEqual({});
    clipInvoiceFiles.mockRejectedValueOnce(new Error('down'));
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expectGo(
        () => addReceipts(withFiles({ applicationId: '3' }, { files: [receipt()] })),
        '/?hinweis=ocr'
      );
      expect(errorLog.mock.calls.some((call) => String(call[0]).includes('msg=ocr'))).toBe(true);
    } finally {
      errorLog.mockRestore();
    }
    expect(globalThis.__next.revalidated).toContain('/');
    clipInvoiceFiles.mockClear();
    state.receiptClosed = true;
    await addReceipts(withFiles({ applicationId: '3' }, { files: [receipt('spaeter.pdf')] }));
    expect(clipInvoiceFiles).not.toHaveBeenCalled();
    expect(globalThis.__next.revalidated).toContain('/');
    state.receiptClosed = false;
    await expectGo(() => removeReceipt(formData({ fileId: 'x' })), '/?hinweis=beleg');
    await expectGo(() => removeReceipt(formData({ fileId: '0' })), '/?hinweis=beleg');
    state.removedReceipt = ok([], 0);
    await expectGo(() => removeReceipt(formData({ fileId: '4' })), '/?hinweis=geaendert');
    state.removedReceipt = null;
    await removeReceipt(formData({ fileId: '4' }));
    const removeSql = globalThis.__pg.query.mock.calls
      .map((call) => String(call[0]).replace(/\s+/g, ' ').toLowerCase())
      .find((sql) => sql.includes('delete from application_files'));
    expect(removeSql).toBeTruthy();
    expect(removeSql).toContain('voting_closed = true');
    expect(removeSql).not.toContain('voting_closed = false');
  });

  it('stores a statement for every reader and appends parsed bookings', async () => {
    await expectGo(() => addStatementFiles(withFiles({}, { files: [receipt('auszug.pdf')] })), '/');
    login({ ...writer, ledger_access: 'none' });
    await expectGo(() => addStatementFiles(withFiles({}, { files: [receipt('auszug.pdf')] })), '/');
    expect(state.seen.some((sql) => sql.includes('insert into statement_files'))).toBe(false);
    login({ ...writer, is_treasurer: false, role_label: 'Kassenprüfung' });
    await expectGo(() => addStatementFiles(withFiles({}, { files: [receipt('auszug.pdf')] })), '/');
    expect(state.seen.some((sql) => sql.includes('insert into statement_files'))).toBe(false);
    login();
    await addStatementFiles(withFiles({}, { files: [receipt('auszug.pdf')] }));
    expect(state.seen.some((sql) => sql.includes('insert into statement_files'))).toBe(true);
    expect(state.seen.some((sql) => sql.includes('insert into ledger_entries'))).toBe(true);
    expect(readStatementPdf).toHaveBeenCalled();
    expect(globalThis.__next.revalidated).toContain('/einnahmen');
    state.seen = [];
    readStatementPdf.mockClear();
    await addStatementFiles(withFiles({}, { files: [receipt('foto.png')] }));
    expect(state.seen.some((sql) => sql.includes('insert into statement_files'))).toBe(true);
    expect(state.seen.some((sql) => sql.includes('insert into ledger_entries'))).toBe(false);
    expect(readStatementPdf).not.toHaveBeenCalled();
    state.statementCount = 200;
    await expectGo(
      () => addStatementFiles(withFiles({}, { files: [receipt('auszug.pdf')] })),
      '/einnahmen'
    );
    await expectGo(
      () => addStatementFiles(withFiles({}, { files: [receipt('notiz.txt')] })),
      '/einnahmen'
    );
    await expectGo(() => removeStatementFile(formData({ fileId: '0' })), '/einnahmen');
    await removeStatementFile(formData({ fileId: '4' }));
    expect(globalThis.__next.revalidated).toContain('/einnahmen');
  });

  it('stores a protocol only for the chair or deputy', async () => {
    await expectGo(() => addProtocols(formData({})), '/dokumente?hinweis=recht');
    await expectGo(
      () => saveProtocolDate(formData({ fileId: '4', documentDate: '2026-04-01' })),
      '/dokumente?hinweis=recht'
    );
    login({ ...writer, role_label: 'Beisitzer', can_write: true });
    await expectGo(
      () => addProtocols(withFiles({}, { files: [receipt('sitzung.pdf')] })),
      '/dokumente?hinweis=recht'
    );
    await expectGo(() => removeProtocol(formData({ fileId: '4' })), '/dokumente?hinweis=recht');
    login({ ...writer, role_label: 'Stellvertretende Vorsitzende' });
    await expectGo(() => addProtocols(formData({})), '/dokumente?hinweis=datei');
    await addProtocols(withFiles({}, { files: [receipt('sitzung.pdf')] }));
    expect(globalThis.__next.revalidated).toContain('/dokumente');
    expect(
      globalThis.__pg.query.mock.calls.some((call) =>
        String(call[0]).toLowerCase().includes('announce_notice')
      )
    ).toBe(true);
    await markDocumentNoticesSeen([23, 0, 'x']);
    expect(
      globalThis.__pg.query.mock.calls.some((call) =>
        String(call[0]).toLowerCase().includes('insert into document_notice_seen')
      )
    ).toBe(true);
    await markDocumentNoticesSeen('nein');
    state.protocolCount = 200;
    await expectGo(
      () => addProtocols(withFiles({}, { files: [receipt('sitzung.pdf')] })),
      '/dokumente?hinweis=datei'
    );
    state.protocolCount = 0;
    state.protocolInsert = 'boom';
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expectGo(
        () => addProtocols(withFiles({ sort: 'desc' }, { files: [receipt('sitzung.pdf')] })),
        '/dokumente?sort=desc&hinweis=datei'
      );
    } finally {
      errorLog.mockRestore();
    }
    await expectGo(() => removeProtocol(formData({ fileId: '0' })), '/dokumente?hinweis=datei');
    await expectGo(
      () => removeProtocol(formData({ fileId: '0', sort: 'desc' })),
      '/dokumente?sort=desc&hinweis=datei'
    );
    login({ ...writer, role_label: 'Stellvertretende Vorsitzende' });
    await expectGo(
      () =>
        saveProtocolDate(
          formData({ fileId: '0', documentDate: '2026-04-01', sort: 'desc', spalte: 'datum' })
        ),
      '/dokumente?spalte=datum&sort=desc&hinweis=datei'
    );
    await expectGo(
      () =>
        saveProtocolDate(formData({ fileId: '4', documentDate: '2026-02-31', spalte: 'datum' })),
      '/dokumente?spalte=datum&hinweis=datum'
    );
    await expectGo(
      () => saveProtocolDate(formData({ fileId: '4', documentDate: 'gestern' })),
      '/dokumente?hinweis=datum'
    );
    state.protocolDateCount = 0;
    await expectGo(
      () => saveProtocolDate(formData({ fileId: '4', documentDate: '2026-04-01' })),
      '/dokumente?hinweis=datei'
    );
    state.protocolDateCount = 1;
    await saveProtocolDate(
      formData({ fileId: '4', documentDate: '2026-04-01', sort: 'desc', spalte: 'datum' })
    );
    await saveProtocolDate(formData({ fileId: '4', documentDate: '' }));
    const saved = globalThis.__pg.query.mock.calls.filter((call) =>
      String(call[0]).toLowerCase().includes('set document_date = $2')
    );
    expect(saved.at(-2)[1]).toEqual([4, '2026-04-01']);
    expect(saved.at(-1)[1]).toEqual([4, null]);
    globalThis.__pg.query.mockRejectedValueOnce(new Error('db'));
    const dateLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expectGo(
        () =>
          saveProtocolDate(formData({ fileId: '4', documentDate: '2026-04-02', spalte: 'name' })),
        '/dokumente?hinweis=datum'
      );
    } finally {
      dateLog.mockRestore();
    }
  });

  it('casts, changes, and refuses votes', async () => {
    await expectGo(
      () => castVote(formData({ applicationId: '3', decision: 'yes' })),
      '/?hinweis=recht'
    );
    login();
    await expectGo(
      () => castVote(formData({ applicationId: '0', decision: 'yes' })),
      '/?hinweis=antrag'
    );
    await expectGo(
      () => castVote(formData({ applicationId: '3', decision: 'maybe' })),
      '/?hinweis=antrag'
    );
    await expectGo(() => castVote(formData({ applicationId: '3' })), '/?hinweis=antrag');
    state.votingRow = [];
    await expectGo(
      () => castVote(formData({ applicationId: '3', decision: 'yes' })),
      '/?hinweis=antrag'
    );
    state.votingRow = [{ voting_closed: true }];
    await expectGo(
      () => castVote(formData({ applicationId: '3', decision: 'no' })),
      '/?hinweis=geschlossen'
    );
    state.votingRow = [{ voting_closed: false }];
    state.sealedCount = 1;
    await expectGo(
      () => castVote(formData({ applicationId: '3', decision: 'yes' })),
      '/?hinweis=geschlossen'
    );
    state.sealedCount = 0;
    state.voteTally = { vote_yes_count: 2, vote_eligible_count: 3 };
    await expectGo(
      () => castVote(formData({ applicationId: '3', decision: 'no' })),
      '/?hinweis=beschlossen'
    );
    state.voteTally = { vote_yes_count: 1, vote_eligible_count: 3 };
    state.applicationMail = {
      application_applicant: 'Ada Lovelace',
      application_purpose: 'Bücher',
      application_amount: 1250,
    };
    sendPlainMail.mockClear();
    sendComposedMail.mockClear();
    await castVote(formData({ applicationId: '3', decision: 'yes' }));
    expect(sendPlainMail).not.toHaveBeenCalled();
    expect(sendComposedMail).not.toHaveBeenCalled();
    state.writers = [
      { email: 'vorsitz@example.de', role_label: 'Vorsitzender' },
      { email: 'bei@example.de', role_label: 'Beisitzer' },
      { email: 'ada@example.de', role_label: 'Stellvertretende Vorsitzende' },
    ];
    state.applicationMail = {
      application_applicant: 'ada@example.de',
      application_purpose: 'Bücher',
      application_amount: 1250,
    };
    state.previousVote = null;
    sendComposedMail.mockClear();
    await castVote(formData({ applicationId: '3', decision: 'yes' }));
    expect(sendComposedMail).toHaveBeenCalledTimes(1);
    expect(sendComposedMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ['ada@example.de'],
        cc: ['vorsitz@example.de', 'bei@example.de'],
        subject: 'Ihr Förderantrag wurde genehmigt: Bücher',
        purpose: 'antrag-genehmigt',
      })
    );
    const approval = sendComposedMail.mock.calls.at(-1)[0].text;
    expect(approval).toContain('Bücher');
    expect(approval).toContain('12,50 €');
    expect(approval).toContain('schulverein@gymnasium-heidberg.de');
    sendComposedMail.mockClear();
    state.applicationMail = {
      application_applicant: 'antrag@example.de',
      application_purpose: 'Bücher',
      application_amount: 1250,
    };
    await castVote(formData({ applicationId: '3', decision: 'yes' }));
    expect(sendComposedMail).toHaveBeenCalledTimes(1);
    expect(sendComposedMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ['antrag@example.de'],
        cc: ['vorsitz@example.de', 'bei@example.de', 'ada@example.de'],
      })
    );
    sendComposedMail.mockRejectedValueOnce(new Error('smtp'));
    await castVote(formData({ applicationId: '3', decision: 'yes' }));
    state.applicationMail = null;
    state.voteTally = { vote_yes_count: 0, vote_eligible_count: 3 };
    state.previousVote = { decision: 'yes' };
    await castVote(formData({ applicationId: '3', decision: 'no' }));
    state.previousVote = { decision: 'no' };
    await castVote(formData({ applicationId: '3', decision: 'yes' }));
    expect(globalThis.__next.revalidated).toContain('/');
  });

  it('seals an application only for the treasurer, also without a receipt', async () => {
    await expectGo(
      () => setVotingClosed(formData({ applicationId: '3', closed: 'true' })),
      '/?hinweis=schatzmeister'
    );
    login({ ...writer, role_label: 'Beisitz', can_write: true, is_treasurer: false });
    await expectGo(
      () => setVotingClosed(formData({ applicationId: '3', closed: 'true' })),
      '/?hinweis=schatzmeister'
    );
    login({ ...writer, role_label: 'Stellvertretende Vorsitzende', is_treasurer: false });
    await expectGo(
      () => setVotingClosed(formData({ applicationId: '3', closed: 'true' })),
      '/?hinweis=schatzmeister'
    );
    login({ ...writer, role_label: 'Schatzmeisterin', is_treasurer: false });
    await expectGo(() => setVotingClosed(formData({ applicationId: '3' })), '/?hinweis=versiegelt');
    login();
    await expectGo(() => setVotingClosed(formData({ applicationId: '3' })), '/?hinweis=versiegelt');
    await expectGo(() => setVotingClosed(formData({ closed: 'true' })), '/?hinweis=antrag');
    await expectGo(
      () => setVotingClosed(formData({ applicationId: '3', closed: 'false' })),
      '/?hinweis=versiegelt'
    );
    await expectGo(
      () => setVotingClosed(formData({ applicationId: '3', closed: 'true' })),
      '/?hinweis=antrag'
    );
    state.sealApplication = {
      id: 3,
      application_date: '2024-05-06',
      applicant: 'Ada Lovelace',
      purpose: 'Bücher',
      amount_cents: 1250,
      voting_closed: true,
    };
    await expectGo(
      () => setVotingClosed(formData({ applicationId: '3', closed: 'true' })),
      '/?hinweis=versiegelt'
    );
    state.sealApplication = { ...state.sealApplication, voting_closed: false };
    state.sealRecordCount = 1;
    await expectGo(
      () => setVotingClosed(formData({ applicationId: '3', closed: 'true' })),
      '/?hinweis=versiegelt'
    );
    state.sealRecordCount = 0;
    await setVotingClosed(formData({ applicationId: '3', closed: 'true' }));
    state.hasReceipt = true;
    state.writers = [{ id: 7, name: 'Ada Vorsitz', role_label: 'Vorsitz' }];
    await setVotingClosed(formData({ applicationId: '3', closed: 'true' }));
    expect(globalThis.__next.revalidated).toContain('/');
  });
});

describe('users', () => {
  it('rejects administration without the chair role', async () => {
    await expectGo(() => addUser(formData({ name: 'Bea Beispiel' })), '/?hinweis=recht');
    await expectGo(() => deactivateUserToken(formData({ userId: '4' })), '/?hinweis=recht');
    await expectGo(() => removeUser(formData({ userId: '4' })), '/?hinweis=recht');
    await expectGo(() => updateUserAccess(formData({ userId: '4' })), '/?hinweis=recht');
    await expectGo(() => renewUserToken(formData({ userId: '4' })), '/');
    login({ ...writer, role_label: 'Beisitz' });
    await expectGo(() => addUser(formData({ name: 'Bea Beispiel' })), '/?hinweis=recht');
    await expectGo(() => renewUserToken(formData({ userId: '4' })), '/?hinweis=recht');
  });

  it('validates and creates users, including duplicate and unexpected errors', async () => {
    login();
    await expectGo(() => addUser(formData({ name: '' })), '/?hinweis=benutzer');
    await expectGo(() => addUser(formData({ name: 'A'.repeat(121) })), '/?hinweis=benutzer');
    await expectGo(() => addUser(formData({ name: 'Bea Beispiel' })), '/?hinweis=benutzer');
    await expectGo(
      () => addUser(formData({ name: 'Bea Beispiel', roles: ['fremd'] })),
      '/?hinweis=benutzer'
    );
    state.userInsert = 'dup';
    await expectGo(
      () => addUser(formData({ name: 'Bea Beispiel', roles: ['beisitz'] })),
      '/?hinweis=benutzer'
    );
    state.userInsert = 'boom';
    await expectGo(
      () => addUser(formData({ name: 'Bea Beispiel', roles: ['beisitz'] })),
      '/?hinweis=benutzer'
    );
    state.userInsert = 'ok';
    const created = await addUser(
      formData({
        name: 'Bea Beispiel',
        roles: ['beisitz'],
        applicationsAccess: 'write',
        membersAccess: 'read',
      })
    );
    assertHttps(created.loginUrl);
    expect(created.name).toBe('Bea');
    expect(state.seen.some((sql) => sql.includes('insert into audit_log'))).toBe(true);
    expect(state.lastUserInsert[1]).toBe('Beisitzer im Vorstand');
    expect(state.lastUserInsert[8]).toBe('read');
    expect(state.lastUserInsert[9]).toBe(false);
    const plain = await addUser(
      formData({ name: 'Cara', canWrite: 'on', membersAccess: 'write', roles: ['kassenpruefung'] })
    );
    assertHttps(plain.loginUrl);
    const none = await addUser(
      formData({ name: 'Dora Beispiel', membersAccess: 'other', roles: ['beisitz'] })
    );
    const chair = await addUser(
      formData({ name: 'Erik Vorsitz', roles: ['schatzmeister', 'stellvertretung'] })
    );
    expect(chair.name).toBe('Erik');
    expect(state.lastUserInsert[1]).toBe('stellvertretende(r) Vorsitzende(r), Schatzmeister');
    expect(state.lastUserInsert[8]).toBe('read');
    expect(state.lastUserInsert[9]).toBe(true);
    const limited = await addUser(
      formData({
        name: 'Finn Beispiel',
        changesAccess: 'write',
        statsAccess: 'none',
        roles: ['vorsitz'],
      })
    );
    expect(limited.name).toBe('Finn');
    expect(state.lastUserInsert[8]).toBe('read');
    const hiddenMail = await addUser(
      formData({ name: 'Hanna Beispiel', emailsAccess: 'none', roles: ['beisitz'] })
    );
    expect(hiddenMail.name).toBe('Hanna');
    expect(state.lastUserInsert[8]).toBe('none');
    const coercedMail = await addUser(
      formData({ name: 'Ina Beispiel', emailsAccess: 'write', roles: ['beisitz'] })
    );
    expect(coercedMail.name).toBe('Ina');
    expect(state.lastUserInsert[8]).toBe('read');
    expect(state.lastUserInsert[12]).toBe('read');
    const hiddenLedger = await addUser(
      formData({ name: 'Kara Beispiel', ledgerAccess: 'none', roles: ['beisitz'] })
    );
    expect(hiddenLedger.name).toBe('Kara');
    expect(state.lastUserInsert[12]).toBe('none');
    const coercedLedger = await addUser(
      formData({ name: 'Lars Beispiel', ledgerAccess: 'write', roles: ['beisitz'] })
    );
    expect(coercedLedger.name).toBe('Lars');
    expect(state.lastUserInsert[12]).toBe('read');
    await expectGo(
      () => addUser(formData({ name: 'Ida Beispiel', documentsAccess: 'nein' })),
      '/?hinweis=benutzer'
    );
    await expectGo(
      () => addUser(formData({ name: 'Gesa Beispiel', documentsAccess: 'none' })),
      '/?hinweis=benutzer'
    );
    const hiddenAreas = await addUser(
      formData({
        name: 'Jule Beispiel',
        roles: ['beisitz'],
        applicationsAccess: 'none',
        documentsAccess: 'none',
        mailsAccess: 'none',
      })
    );
    expect(hiddenAreas.name).toBe('Jule');
    expect(state.lastUserInsert[2]).toBe(false);
    expect(state.lastUserInsert[4]).toBe('none');
    expect(state.lastUserInsert[6]).toBe('none');
    expect(state.lastUserInsert[11]).toBe('none');
    expect(none.name).toBe('Dora');
    assertHttps(none.loginUrl);
  });

  it('deactivates and renews tokens', async () => {
    login();
    await expectGo(() => deactivateUserToken(formData({ userId: 'x' })), '/?hinweis=benutzer');
    await expectGo(() => deactivateUserToken(formData({ userId: '0' })), '/?hinweis=benutzer');
    state.targetMissing = true;
    await expectGo(() => deactivateUserToken(formData({ userId: '4' })), '/?hinweis=benutzer');
    state.targetMissing = false;
    state.targetUser = { join_link: true };
    await expectGo(() => deactivateUserToken(formData({ userId: '4' })), '/?hinweis=recht');
    state.targetUser = { join_link: false };
    state.deactivated = ok([], 0);
    state.userExists = false;
    await expectGo(() => deactivateUserToken(formData({ userId: '4' })), '/?hinweis=benutzer');
    state.userExists = true;
    await expectGo(() => deactivateUserToken(formData({ userId: '4' })), '/?hinweis=recht');
    state.deactivated = null;
    await deactivateUserToken(formData({ userId: '4' }));
    expect(globalThis.__next.revalidated).toContain('/');

    login({ ...writer, id: 4, role_label: 'Beisitz' });
    await renewUserToken(formData({ userId: '4' }));
    globalThis.__next.cookies.delete('sv_session');
    getUser.mockResolvedValue({ ...writer, id: 9, role_label: 'Vorsitz' });
    state.renewed = ok([{ name: 'Bea', join_link: true }]);
    const renewed = await renewUserToken(formData({ userId: '9' }));
    expect(renewed.joinLink).toBe(true);
    assertHttps(renewed.loginUrl);
    getUser.mockImplementation((...args) => globalThis.__authActual.getUser(...args));
    login();
    state.renewed = ok([], 0);
    state.userExists = false;
    await expectGo(() => renewUserToken(formData({ userId: 'x' })), '/?hinweis=benutzer');
    await expectGo(() => renewUserToken(formData({ userId: '4' })), '/?hinweis=benutzer');
    state.userExists = true;
    await expectGo(() => renewUserToken(formData({ userId: '4' })), '/?hinweis=recht');
    state.targetMissing = true;
    state.renewed = null;
    await expectGo(() => renewUserToken(formData({ userId: '4' })), '/?hinweis=benutzer');
    state.targetMissing = false;
    state.targetUser = { join_link: true };
    await expectGo(() => renewUserToken(formData({ userId: '4' })), '/?hinweis=recht');
  });

  it('removes a user who has not voted and keeps protected users', async () => {
    login();
    await expectGo(() => removeUser(formData({ userId: 'x' })), '/?hinweis=benutzer');
    await expectGo(() => removeUser(formData({ userId: '0' })), '/?hinweis=benutzer');
    await expectGo(() => removeUser(formData({ userId: '4' })), '/?hinweis=benutzer');
    state.removableUser = { join_link: true, has_voted: false };
    await expectGo(() => removeUser(formData({ userId: '4' })), '/?hinweis=recht');
    state.removableUser = { join_link: false, has_voted: true };
    await expectGo(() => removeUser(formData({ userId: '4' })), '/?hinweis=stimme');
    state.removableUser = { join_link: false, has_voted: false };
    state.removeUserMode = 'keep';
    await expectGo(() => removeUser(formData({ userId: '4' })), '/?hinweis=stimme');
    state.removeUserMode = 'boom';
    await expectGo(() => removeUser(formData({ userId: '4' })), '/?hinweis=benutzer');
    state.removeUserMode = 'null';
    await expectGo(() => removeUser(formData({ userId: '4' })), '/?hinweis=benutzer');
    state.removeUserMode = 'ok';
    await removeUser(formData({ userId: '4' }));
    expect(globalThis.__next.revalidated).toContain('/');
  });

  it('updates access rights', async () => {
    login();
    await expectGo(
      () => updateUserAccess(formData({ userId: 'x', membersAccess: 'read' })),
      '/?hinweis=benutzer'
    );
    await expectGo(
      () => updateUserAccess(formData({ userId: '4', membersAccess: 'all' })),
      '/?hinweis=benutzer'
    );
    await expectGo(
      () => updateUserAccess(formData({ userId: '4', mailsAccess: 'nein' })),
      '/?hinweis=benutzer'
    );
    state.targetMissing = true;
    await expectGo(
      () =>
        updateUserAccess(
          formData({ userId: '4', applicationsAccess: 'write', membersAccess: 'read' })
        ),
      '/?hinweis=recht'
    );
    state.targetMissing = false;
    state.targetUser = { join_link: true };
    await expectGo(
      () => updateUserAccess(formData({ userId: '4', membersAccess: 'none' })),
      '/?hinweis=recht'
    );
    state.targetUser = { join_link: false };
    state.accessMissing = true;
    await expectGo(
      () => updateUserAccess(formData({ userId: '4', membersAccess: 'write' })),
      '/?hinweis=benutzer'
    );
    state.accessMissing = false;
    await updateUserAccess(
      formData({
        userId: '4',
        applicationsAccess: 'write',
        membersAccess: 'read',
        documentsAccess: 'write',
        changesAccess: 'none',
        statsAccess: 'write',
      })
    );
    await updateUserAccess(formData({ userId: '4', membersAccess: 'none' }));
    await updateUserAccess(formData({ userId: '4' }));
    expect(globalThis.__next.revalidated).toContain('/');

    await expectGo(() => updateUserEmail(formData({ userId: 'x' })), '/?hinweis=benutzer');
    await expectGo(
      () => updateUserEmail(formData({ userId: '4', email: 'kein-mail' })),
      '/?hinweis=email'
    );
    state.targetUser = { join_link: true, email: '' };
    await expectGo(
      () => updateUserEmail(formData({ userId: '4', email: 'ada@example.de' })),
      '/?hinweis=recht'
    );
    state.targetUser = { join_link: false, email: 'ada@example.de' };
    expect(await updateUserEmail(formData({ userId: '4', email: 'ada@example.de' }))).toEqual({
      ok: true,
    });
    when('set email =', () => {
      throw new Error('db-down');
    });
    await expectGo(
      () => updateUserEmail(formData({ userId: '4', email: 'neu@example.de' })),
      '/?hinweis=benutzer'
    );
    state.overrides = state.overrides.filter(([snippet]) => !snippet.includes('set email'));
    when('set email =', ok([{ name: 'Bea' }]));
    expect(await updateUserEmail(formData({ userId: '4', email: 'neu@example.de' }))).toEqual({
      ok: true,
    });
    expect(await updateUserEmail(formData({ userId: '4', email: '' }))).toEqual({ ok: true });
    const withMail = await addUser(
      formData({
        name: 'Mail Beispiel',
        roles: ['beisitz'],
        email: 'mail@example.de',
      })
    );
    expect(withMail.name).toBe('Mail');
    expect(state.lastUserInsert.at(-1)).toBe('mail@example.de');
    await expectGo(
      () => addUser(formData({ name: 'Bad Mail', roles: ['beisitz'], email: 'nope' })),
      '/?hinweis=email'
    );
  });
});

describe('members', () => {
  it('sends a fresh mandate link from the member list', async () => {
    await expectGo(() => resendMandateLink(formData({ memberId: 'antrag-3' })), '/mitglieder');
    login({ ...writer, members_access: 'read' });
    await expectGo(
      () => resendMandateLink(formData({ memberId: 'antrag-3', letter: 'Q' })),
      '/mitglieder'
    );
    login();
    resendJoinConfirmationById.mockResolvedValueOnce({ ok: true });
    await expectGo(
      () => resendMandateLink(formData({ memberId: 'antrag-3', letter: 'Q' })),
      '/mitglieder?buchstabe=Q&hinweis=link'
    );
    resendJoinConfirmationById.mockResolvedValueOnce({ error: 'rate' });
    await expectGo(
      () => resendMandateLink(formData({ memberId: 'antrag-9' })),
      '/mitglieder?hinweis=rate'
    );
    resendJoinConfirmationById.mockResolvedValueOnce({ error: 'keine' });
    await expectGo(
      () => resendMandateLink(formData({ memberId: 'antrag-9' })),
      '/mitglieder?hinweis=bestaetigung'
    );
    resendJoinConfirmationById.mockResolvedValueOnce(undefined);
    await expectGo(
      () => resendMandateLink(formData({ memberId: 'antrag-9' })),
      '/mitglieder?hinweis=bestaetigung'
    );
    await expectGo(
      () => resendMandateLink(formData({ memberId: 'antrag-0', letter: 'Q' })),
      '/mitglieder?buchstabe=Q&hinweis=bestaetigung'
    );
    await expectGo(
      () => resendMandateLink(formData({ memberId: 'x' })),
      '/mitglieder?hinweis=bestaetigung'
    );
    await expectGo(
      () => resendMandateLink(formData({ memberId: '0' })),
      '/mitglieder?hinweis=bestaetigung'
    );
    await expectGo(
      () => resendMandateLink(formData({ memberId: '4', letter: 'L' })),
      '/mitglieder?buchstabe=L&hinweis=bestaetigung'
    );
    state.memberRow = storedMember({}, { confirmed_at: '2024-01-01' });
    await expectGo(
      () => resendMandateLink(formData({ memberId: '4' })),
      '/mitglieder?hinweis=bestaetigung'
    );
    state.memberRow = storedMember({ email: '' });
    await expectGo(
      () => resendMandateLink(formData({ memberId: '4' })),
      '/mitglieder?hinweis=bestaetigung'
    );
    state.memberRow = storedMember({ email: 'ada@example.com, a@b' });
    await expectGo(
      () => resendMandateLink(formData({ memberId: '4', letter: 'L' })),
      '/mitglieder?buchstabe=L&hinweis=bestaetigung'
    );
    state.memberRow = storedMember();
    state.draftUpdateCount = 0;
    await expectGo(
      () => resendMandateLink(formData({ memberId: '4' })),
      '/mitglieder?hinweis=bestaetigung'
    );
    state.draftUpdateCount = 1;
    sendPlainMail.mockResolvedValue(false);
    await expectGo(
      () => resendMandateLink(formData({ memberId: '4', letter: 'L' })),
      '/mitglieder?buchstabe=L&hinweis=zustellung'
    );
    sendPlainMail.mockResolvedValue(true);
    await expectGo(
      () => resendMandateLink(formData({ memberId: '4', letter: 'L' })),
      '/mitglieder?buchstabe=L&hinweis=link'
    );
    state.memberRow = storedMember({ accountHolder: '' });
    await expectGo(
      () => resendMandateLink(formData({ memberId: '4' })),
      '/mitglieder?hinweis=link'
    );
  });

  it('fügt das Foto der Beitrittserklärung als Mandatsnachweis an', async () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
    const photo = new File([jpeg], 'erklaerung.jpg', { type: 'image/jpeg' });
    await expectGo(() => attachMandatePhoto(formData({ memberId: '4' })), '/mitglieder');
    login({ ...writer, members_access: 'read' });
    await expectGo(
      () => attachMandatePhoto(formData({ memberId: '4', letter: 'Q' })),
      '/mitglieder'
    );
    login();
    await expectGo(
      () => attachMandatePhoto(formData({ memberId: 'x', letter: 'Q' })),
      '/mitglieder'
    );
    await expectGo(() => attachMandatePhoto(formData({ memberId: '0' })), '/mitglieder');
    await expectGo(
      () => attachMandatePhoto(formData({ memberId: '4', letter: 'Q' })),
      '/mitglieder?buchstabe=Q&hinweis=mandat'
    );
    state.memberRow = storedMember({}, { confirmed_at: null });
    await expectGo(
      () => attachMandatePhoto(formData({ memberId: '4' })),
      '/mitglieder?hinweis=mandat'
    );
    state.memberRow = storedMember(
      { mandateAcceptedAt: '2026-01-01', mandateText: 'Mandat' },
      { confirmed_at: '2024-01-01' }
    );
    await expectGo(
      () => attachMandatePhoto(formData({ memberId: '4', photo })),
      '/mitglieder?hinweis=mandat'
    );
    state.memberRow = storedMember({}, { confirmed_at: '2024-01-01' });
    await expectGo(
      () => attachMandatePhoto(formData({ memberId: '4' })),
      '/mitglieder?hinweis=mandat'
    );
    await expectGo(
      () => attachMandatePhoto(formData({ memberId: '4', photo: 'kein-foto' })),
      '/mitglieder?hinweis=mandat'
    );
    await expectGo(
      () =>
        attachMandatePhoto(
          formData({ memberId: '4', photo: new File([], 'leer.jpg', { type: 'image/jpeg' }) })
        ),
      '/mitglieder?hinweis=mandat'
    );
    const pdf = new File([Buffer.from('%PDF-1.4')], 'erklaerung.pdf', { type: 'application/pdf' });
    await expectGo(
      () => attachMandatePhoto(formData({ memberId: '4', photo: pdf })),
      '/mitglieder?hinweis=mandat'
    );
    state.mandatePhotoExists = true;
    await expectGo(
      () => attachMandatePhoto(formData({ memberId: '4', photo, letter: 'Q' })),
      '/mitglieder?buchstabe=Q&hinweis=mandat'
    );
    state.mandatePhotoExists = false;
    await expectGo(
      () =>
        attachMandatePhoto(
          formData({
            memberId: '4',
            photo: [new File([], 'leer.jpg', { type: 'image/jpeg' }), photo],
            letter: 'Q',
          })
        ),
      '/mitglieder?buchstabe=Q'
    );
    await expectGo(
      () => attachMandatePhoto(formData({ memberId: '4', photo, letter: 'Q' })),
      '/mitglieder?buchstabe=Q'
    );
    expect(state.seen.some((sql) => sql.includes('insert into member_mandate_files'))).toBe(true);
  });

  it('resends a draft confirmation', async () => {
    await expectGo(() => resendMemberConfirmation(formData({ memberId: '4' })), '/mitglieder');
    login();
    await expectGo(() => resendMemberConfirmation(formData({ memberId: 'abc' })), '/mitglieder');
    await expectGo(() => resendMemberConfirmation(formData({ memberId: '0' })), '/mitglieder');
    await expectGo(
      () => resendMemberConfirmation(formData({ memberId: '4', email: 'ada@example.com' })),
      '/mitglieder?hinweis=mitglied&bearbeiten=4'
    );
    state.memberRow = storedMember({}, { confirmed_at: '2024-01-01' });
    await expectGo(
      () =>
        resendMemberConfirmation(
          formData({ memberId: '4', email: 'ada@example.com', letter: 'L' })
        ),
      '/mitglieder?buchstabe=L&hinweis=mitglied&bearbeiten=4'
    );
    state.memberRow = storedMember();
    await expectGo(
      () => resendMemberConfirmation(formData({ memberId: '4' })),
      '/mitglieder?hinweis=mitglied&bearbeiten=4'
    );
    await expectGo(
      () =>
        resendMemberConfirmation(
          formData({ memberId: '4', email: 'ada@example.com, a@b', letter: 'L' })
        ),
      '/mitglieder?buchstabe=L&hinweis=mitglied&bearbeiten=4'
    );
    state.draftUpdateCount = 0;
    await expectGo(
      () => resendMemberConfirmation(formData({ memberId: '4', email: 'ada@example.com' })),
      '/mitglieder?hinweis=mitglied'
    );
    state.draftUpdateCount = 1;
    sendPlainMail.mockResolvedValue(false);
    await expectGo(
      () =>
        resendMemberConfirmation(
          formData({ memberId: '4', email: 'ada@example.com', letter: 'L' })
        ),
      '/mitglieder?buchstabe=L&hinweis=zustellung&bearbeiten=4'
    );
    sendPlainMail.mockResolvedValue(true);
    await expectGo(
      () =>
        resendMemberConfirmation(
          formData({ memberId: '4', email: 'ada@example.com', letter: 'L' })
        ),
      '/mitglieder?buchstabe=L&bearbeiten=4'
    );
    state.memberRow = storedMember({ accountHolder: '' });
    await expectGo(
      () => resendMemberConfirmation(formData({ memberId: '4', email: 'ada@example.com' })),
      '/mitglieder?bearbeiten=4'
    );
  });

  it('updates, deletes, and restores members', async () => {
    await expectGo(() => updateMember(formData({ memberId: '4' })), '/mitglieder');
    await expectGo(() => deleteMember(formData({ memberId: '4' })), '/mitglieder');
    await expectGo(() => restoreMember(formData({ memberId: '4' })), '/mitglieder');
    login();
    await expectGo(() => updateMember(formData({ memberId: 'x' })), '/mitglieder');
    await expectGo(
      () =>
        updateMember(
          formData({ memberId: '0', accountHolder: 'Ada Lovelace', contribution: '0,01' })
        ),
      '/mitglieder'
    );
    await expectGo(
      () =>
        updateMember(
          formData({ memberId: '4', accountHolder: '', contribution: '0,01', letter: 'L' })
        ),
      '/mitglieder?buchstabe=L&hinweis=mitglied&bearbeiten=4'
    );
    await expectGo(
      () =>
        updateMember(
          formData({ memberId: '4', accountHolder: 'Ada Lovelace', contribution: '0,01' })
        ),
      '/mitglieder?hinweis=mitglied'
    );
    state.memberRow = storedMember();
    state.updateMemberCount = 0;
    await expectGo(
      () =>
        updateMember(
          formData({
            memberId: '4',
            accountHolder: 'Ada Lovelace',
            contribution: '0,01',
            joinedOn: '2020-01-02',
            letter: 'L',
          })
        ),
      '/mitglieder?buchstabe=L&hinweis=mitglied'
    );
    state.updateMemberCount = 1;
    state.memberUpdate = 'boom';
    await expectGo(
      () =>
        updateMember(
          formData({
            memberId: '4',
            accountHolder: 'Ada Lovelace',
            contribution: '0,01',
            joinedOn: '2020-01-02',
          })
        ),
      '/mitglieder?hinweis=schluessel'
    );
    state.memberUpdate = 'ok';
    await expectGo(
      () =>
        updateMember(
          formData({
            memberId: '4',
            accountHolder: 'Ada Lovelace',
            contribution: '0,01',
            joinedOn: '2020-01-02',
            letter: 'L',
          })
        ),
      '/mitglieder?buchstabe=L'
    );

    await expectGo(() => deleteMember(formData({ memberId: 'abc' })), '/mitglieder');
    state.deleteMemberCount = 0;
    await expectGo(
      () => deleteMember(formData({ memberId: '4', letter: 'L' })),
      '/mitglieder?buchstabe=L'
    );
    state.deleteMemberCount = 1;
    state.memberRow = null;
    await expectGo(
      () => deleteMember(formData({ memberId: '4', sendExitMail: '1' })),
      '/mitglieder'
    );
    state.memberRow = storedMember({ email: '' }, { confirmed_at: '2024-01-01' });
    await expectGo(
      () => deleteMember(formData({ memberId: '4', sendExitMail: '1', letter: 'L' })),
      '/mitglieder?buchstabe=L&hinweis=keine-mail'
    );
    state.memberRow = storedMember({}, { confirmed_at: '2024-01-01' });
    sendPlainMail.mockResolvedValue(false);
    await expectGo(
      () => deleteMember(formData({ memberId: '4', sendExitMail: '1' })),
      '/mitglieder?hinweis=austritt-mail'
    );
    sendPlainMail.mockRejectedValueOnce(new Error('smtp'));
    await expectGo(
      () => deleteMember(formData({ memberId: '4', sendExitMail: '1' })),
      '/mitglieder?hinweis=austritt-mail'
    );
    sendPlainMail.mockResolvedValue(true);
    await expectGo(
      () => deleteMember(formData({ memberId: '4', sendExitMail: '1', letter: 'L' })),
      '/mitglieder?buchstabe=L'
    );
    state.memberRow = storedMember({ accountHolder: '' }, { confirmed_at: '2024-01-01' });
    await expectGo(
      () => deleteMember(formData({ memberId: '4', sendExitMail: '1' })),
      '/mitglieder'
    );
    await expectGo(() => deleteMember(formData({ memberId: '4' })), '/mitglieder');

    state.memberRow = storedMember({}, { confirmed_at: null });
    await expectGo(
      () => deleteMember(formData({ memberId: '4', sendExitMail: '1', letter: 'L' })),
      '/mitglieder?buchstabe=L'
    );
    state.memberRow = storedMember({ accountHolder: '' }, { confirmed_at: null });
    await expectGo(() => deleteMember(formData({ memberId: '4' })), '/mitglieder');
    state.purgeDraftCount = 0;
    state.memberRow = storedMember({}, { confirmed_at: null });
    await expectGo(
      () => deleteMember(formData({ memberId: '4', letter: 'L' })),
      '/mitglieder?buchstabe=L'
    );
    state.purgeDraftCount = 1;
    state.joinPayloadRows = [{ payload: memberPayload({ accountHolder: 'Clara Quante' }) }];
    await expectGo(
      () => deleteMember(formData({ memberId: 'antrag-3', letter: 'Q' })),
      '/mitglieder?buchstabe=Q'
    );
    state.joinPayloadRows = [{ payload: 'kaputt' }];
    await expectGo(() => deleteMember(formData({ memberId: 'antrag-8' })), '/mitglieder');
    state.joinPayloadRows = [];
    await expectGo(
      () => deleteMember(formData({ memberId: 'antrag-9', letter: 'Q' })),
      '/mitglieder?buchstabe=Q'
    );
    login({ ...writer, members_access: 'read' });
    await expectGo(() => deleteMember(formData({ memberId: 'antrag-3' })), '/mitglieder');
    login();

    await expectGo(() => restoreMember(formData({ memberId: '0' })), '/mitglieder');
    await expectGo(
      () => restoreMember(formData({ memberId: '4', letter: 'L' })),
      '/mitglieder?buchstabe=L'
    );
  });
});

describe('mail templates and invitations', () => {
  it('saves a template for member editors', async () => {
    await expectGo(
      () => saveMailTemplate(formData({ templateId: 'beitritt', subject: 'Hallo', body: 'Text' })),
      '/'
    );
    login({ ...writer, members_access: 'read', role_label: 'Beisitz', can_write: false });
    await expectGo(
      () => saveMailTemplate(formData({ templateId: 'beitritt', subject: 'Hallo', body: 'Text' })),
      '/vorlagen?vorlage=beitritt'
    );
    await expectGo(
      () => saveMailTemplate(formData({ subject: 'Hallo', body: 'Text' })),
      '/vorlagen?vorlage='
    );
    login();
    await expectGo(
      () => saveMailTemplate(formData({ templateId: 'beitritt' })),
      '/vorlagen?vorlage=beitritt&hinweis=vorlage'
    );
    await expectGo(
      () => saveMailTemplate(formData({ templateId: 'beitritt', subject: ' \n ', body: 'Text' })),
      '/vorlagen?vorlage=beitritt&hinweis=vorlage'
    );
    await expectGo(
      () => saveMailTemplate(formData({ templateId: 'beitritt', subject: 'Hallo', body: ' \n ' })),
      '/vorlagen?vorlage=beitritt&hinweis=vorlage'
    );
    state.templateUpdateCount = 0;
    await expectGo(
      () => saveMailTemplate(formData({ templateId: 'beitritt', subject: 'Hallo', body: 'Text' })),
      '/vorlagen?vorlage=beitritt&hinweis=vorlage'
    );
    state.templateUpdateCount = 1;
    await expectGo(
      () =>
        saveMailTemplate(
          formData({ templateId: 'beitritt', subject: 'Hallo\nWelt', body: 'Text\r\nmehr' })
        ),
      '/vorlagen?vorlage=beitritt&hinweis=gespeichert'
    );
    expect(globalThis.__next.revalidated).toContain('/vorlagen');
  });

  it('sends a board mail with cc and bcc', async () => {
    login({ ...writer, emails_access: 'none' });
    expect(
      await sendBoardMail(null, formData({ to: 'ada@example.com', subject: 'H', body: 'T' }))
    ).toEqual({ error: 'recht' });
    login({ ...writer, emails_access: 'read' });
    expect(await sendBoardMail(null, formData({ subject: 'H', body: 'T' }))).toEqual({
      error: 'angaben',
    });
    expect(await sendBoardMail(null, formData({ subject: ' ', body: ' ' }))).toEqual({
      error: 'angaben',
    });
    expect(
      await sendBoardMail(null, formData({ to: 'ada@example.com', subject: '', body: 'T' }))
    ).toEqual({ error: 'text' });
    expect(await sendBoardMail(null, formData({ to: 'ada@example.com', body: 'T' }))).toEqual({
      error: 'text',
    });
    expect(await sendBoardMail(null, formData({ to: 'ada@example.com', subject: 'H' }))).toEqual({
      error: 'text',
    });
    expect(
      await sendBoardMail(null, formData({ to: 'ada@example.com', subject: ' \n ', body: 'T' }))
    ).toEqual({ error: 'text' });
    expect(
      await sendBoardMail(null, formData({ to: 'ada@example.com', subject: 'H', body: '' }))
    ).toEqual({ error: 'text' });
    expect(
      await sendBoardMail(null, formData({ to: 'ada@example.com', subject: 'H', body: ' \n\t ' }))
    ).toEqual({ error: 'text' });
    expect(
      await sendBoardMail(
        null,
        formData({
          to: 'ada@example.com',
          subject: 'H',
          body: ' ',
          attachments: {
            size: 9,
            name: 'beleg.pdf',
            type: 'application/pdf',
            arrayBuffer: async () => new Uint8Array([1]),
          },
        })
      )
    ).toEqual({ error: 'text' });
    expect(sendComposedMail).not.toHaveBeenCalled();
    const ok = await sendBoardMail(
      null,
      formData({
        to: 'ada@example.com',
        cc: 'other@example.org',
        bcc: 'hidden@example.org',
        subject: 'Hallo',
        body: 'Text',
      })
    );
    expect(ok).toEqual({ ok: true, message: 'Die Mail wurde gesendet.' });
    expect(sendComposedMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ['ada@example.com'],
        cc: ['other@example.org'],
        bcc: ['hidden@example.org'],
        subject: 'Hallo',
        text: 'Text',
      })
    );
    expect(globalThis.__next.revalidated).toContain('/emails');
    sendComposedMail.mockResolvedValueOnce(false);
    expect(
      await sendBoardMail(null, formData({ to: 'ada@example.com', subject: 'H', body: 'T' }))
    ).toEqual({ error: 'versand' });
  });

  it('sends a test invitation, a full invitation, and reports failure', async () => {
    await expectGo(() => sendAssemblyInvitation(null, formData({ mode: 'test' })), '/mitglieder');
    login({ ...writer, role_label: 'Beisitz' });
    await expectGo(() => sendAssemblyInvitation(null, formData({ mode: 'test' })), '/mitglieder');
    login();
    expect(await sendAssemblyInvitation(null, formData({ mode: 'later' }))).toEqual({
      error: 'Der Versand konnte nicht gestartet werden.',
    });
    const agenda = {
      name: 'einladung.pdf',
      size: 8,
      arrayBuffer: async () => Buffer.from('%PDF-1.4'),
    };
    const tested = await sendAssemblyInvitation(
      null,
      formData({
        mode: 'test',
        subject: 'Einladung',
        body: 'Bitte kommen.',
        testAddress: 'ada@example.com',
        agenda,
      })
    );
    expect(tested.message).toContain('Testmail');
    const missing = await sendAssemblyInvitation(
      null,
      formData({ mode: 'all', subject: 'Einladung', body: 'Bitte kommen.', agenda })
    );
    expect(missing.error).toContain('keine Mitglieder');
    sendPlainMails.mockRejectedValueOnce(new Error('smtp'));
    expect(
      await sendAssemblyInvitation(
        null,
        formData({
          mode: 'test',
          subject: 'Einladung',
          body: 'Bitte kommen.',
          testAddress: 'ada@example.com',
          agenda,
        })
      )
    ).toEqual({ error: 'Die Einladung konnte nicht gesendet werden.', done: true });
  });
});

describe('session, bank, and join actions', () => {
  it('logs out and clears both session cookies', async () => {
    globalThis.__next.cookies.set('sv_session', 'board-session');
    globalThis.__next.cookies.set('sv_join', 'join-session');
    await withEnv('production', () => expectGo(() => logout(), '/'));
    expect(globalThis.__next.cookies.get('sv_session')).toBe('');
    expect(globalThis.__next.cookies.get('sv_join')).toBe('');
    await expectGo(() => logout(), '/');
  });

  it('opens a board session, a join session, and a token hint', async () => {
    expect(await establishSession('short')).toEqual({ ok: false });
    expect(await establishSession(token)).toEqual({ ok: false });
    state.loginUser = { id: 2, join_link: true };
    expect(await establishSession(token)).toEqual({ ok: true });
    assertStored('sv_join');
    expect(globalThis.__next.cookies.get('sv_session')).toBe('');

    state.loginUser = { id: 7, join_link: false };
    state.loginCount = 1;
    state.tokenHint = false;
    expect(await establishSession(token)).toEqual({ ok: true });
    assertStored('sv_session');
    expect(globalThis.__next.cookies.get('sv_join')).toBe('');
    expect(globalThis.__next.cookies.get('sv_token_hint')).toBeUndefined();

    state.loginCount = 10;
    await withEnv('production', async () => {
      expect(await establishSession(token)).toEqual({ ok: true });
    });
    expect(globalThis.__next.cookies.get('sv_token_hint')).toBe('1');
    state.loginCount = 3;
    state.tokenHint = true;
    await establishSession(token);
    expect(globalThis.__next.cookies.get('sv_token_hint')).toBe('1');
  });

  it('keeps, moves, or refuses a join session', async () => {
    expect(await lockJoinSession()).toEqual({ ok: false });
    globalThis.__next.cookies.set('sv_session', 'legacy');
    state.sessionUser = { ...writer };
    expect(await lockJoinSession()).toEqual({ ok: false });
    state.sessionUser = {
      ...writer,
      id: 2,
      join_link: true,
      can_write: false,
      members_access: 'none',
    };
    expect(await lockJoinSession()).toEqual({ ok: true, moved: true });
    expect(globalThis.__next.cookies.get('sv_join')).toBe('legacy');
    expect(globalThis.__next.cookies.get('sv_session')).toBe('');
    expect(await lockJoinSession()).toEqual({ ok: true });
    globalThis.__next.cookies.set('sv_join', 'join');
    state.sessionUser = { ...writer, join_link: false };
    globalThis.__next.cookies.delete('sv_session');
    expect(await lockJoinSession()).toEqual({ ok: false });
  });

  it('looks up a bank code', async () => {
    expect(await lookupBank('123')).toBeNull();
    expect(await lookupBank('37040044')).toBeNull();
    state.bank = { bic: '', name: 'Commerzbank' };
    expect(await lookupBank('37040044')).toBeNull();
    state.bank = { bic: 'COBADEFFXXX', name: '' };
    expect(await lookupBank('37040044')).toBeNull();
    state.bank = bank;
    expect(await lookupBank('37040044')).toEqual(bank);
  });

  it('records join feedback', async () => {
    expect(await submitJoinFeedback(formData({ feedback: '  ' }))).toEqual({ error: 'leer' });
    joinLogin();
    expect(await submitJoinFeedback(formData({ feedback: '  ' }))).toEqual({ error: 'leer' });
    expect(await submitJoinFeedback(formData({ feedback: 'D'.repeat(2001) }))).toEqual({
      error: 'lang',
    });
    expect(await submitJoinFeedback(formData({ feedback: 'Danke' }))).toEqual({ error: 'adresse' });
    expect(await submitJoinFeedback(formData({ feedback: 'Danke', email: '   ' }))).toEqual({
      error: 'adresse',
    });
    expect(await submitJoinFeedback(formData({ feedback: 'Danke', email: 'kein' }))).toEqual({
      error: 'adresse',
    });
    state.count = 20;
    expect(
      await submitJoinFeedback(formData({ feedback: 'Danke', email: 'feedback@example.com' }))
    ).toEqual({ error: 'rate' });
    state.count = 0;
    sendPlainMail.mockClear();
    expect(
      await submitJoinFeedback(formData({ feedback: 'Danke', email: 'feedback@example.com' }))
    ).toEqual({ ok: true });
    expect(sendPlainMail).not.toHaveBeenCalled();
  });

  it('protokolliert eine clientseitige Beitrittssperre', async () => {
    sendPlainMail.mockClear();
    expect(await reportJoinFailure(formData({ failureCode: 'email', email: 'nein' }))).toEqual({
      ok: true,
    });
    expect(sendPlainMail).not.toHaveBeenCalled();
    expect(
      globalThis.__pg.query.mock.calls.some((call) => String(call[0]).includes('beitritt_fehler'))
    ).toBe(true);
    sendPlainMail.mockClear();
    joinLogin();
    globalThis.__pg.query.mockClear();
    expect(
      await reportJoinFailure(
        formData({
          failureCode: 'email',
          accountHolder: 'Ada Zed',
          email: 'ada@example.com',
          feedback: 'Hilfe',
          feedbackEmail: 'feedback@example.com',
          bic: 'WESTGB2L',
          iban: 'DE89370400440532013000',
        })
      )
    ).toEqual({ ok: true });
    expect(sendPlainMail).not.toHaveBeenCalled();
    const audit = globalThis.__pg.query.mock.calls.find((call) =>
      String(call[0]).includes('beitritt_fehler')
    );
    expect(audit[1][2]).toContain('ada@example.com');
    expect(audit[1][2]).toContain('Hilfe');
    expect(audit[1][2]).toContain('WESTGB2L');
    expect(audit[1][2]).not.toContain('DE89370400440532013000');
    expect(audit[1][2]).not.toContain('DATABASE_URL');

    sendComposedMail.mockClear();
    state.writers = [
      { email: 'vorsitz@example.de', role_label: 'Vorsitz' },
      { email: 'kasse@example.de', role_label: 'Kassenprüfung' },
    ];
    expect(
      await reportJoinFailure(
        formData({
          failureCode: 'abgelehnt',
          accountHolder: 'Ada Zed',
          email: 'ada@example.com',
        })
      )
    ).toEqual({ ok: true });
    const note = sendComposedMail.mock.calls.filter(
      (call) => call[0]?.purpose === 'beitritt-fehler'
    );
    expect(note).toHaveLength(1);
    expect(note[0][0].to).toEqual(['vorsitz@example.de']);
    expect(note[0][0].cc).toEqual(['kasse@example.de']);
    expect(note[0][0].subject).toBe('Beitrittsformular: Prüfung fehlgeschlagen; Ada Zed');
    expect(note[0][0].text).toContain('Ein Beitritt konnte nicht abgeschlossen werden.');
    expect(note[0][0].text).not.toContain('Prüfung:');
    expect(note[0][0].text).toContain('ada@example.com');
    expect(
      globalThis.__pg.query.mock.calls.some((call) =>
        String(call[1]?.[0] ?? '').startsWith('join-failure-report:')
      )
    ).toBe(true);
    state.rateCount = 15;
    sendComposedMail.mockClear();
    expect(
      await reportJoinFailure(formData({ failureCode: 'abgelehnt', email: 'ada@example.com' }))
    ).toEqual({ ok: true });
    expect(sendComposedMail).not.toHaveBeenCalled();
  });

  it('submits a join request', async () => {
    globalThis.__next.headers.set('x-vercel-ip-country', 'US');
    expect(await submitJoin(formData({}))).toEqual({ error: 'land' });
    expect(await submitJoinFeedback(formData({ feedback: 'Danke' }))).toEqual({ error: 'land' });
    expect(await reportJoinFailure(formData({ failureCode: 'abgelehnt' }))).toEqual({ ok: false });
    await expectGo(() => resendJoinMail(formData({})), '/beitritt');
    await expectGo(() => confirmJoin(formData({ token: 'a'.repeat(24) })), '/beitritt');
    await expectGo(() => resendWelcomeMail(), '/beitritt');
    globalThis.__next.headers.delete('x-vercel-ip-country');
    expect(await submitJoin(formData({}))).toEqual({ error: 'land' });
    globalThis.__next.headers.set('x-vercel-ip-country', 'DE');
    expect(await submitJoin(formData({}))).toEqual({ error: 'angaben' });
    const rejected = await submitJoin(formData({ client: '1' }));
    expect(rejected.error).toBeTruthy();
    joinLogin();
    submitJoinRequest.mockResolvedValueOnce(undefined);
    expect(await submitJoin(formData({}))).toBeUndefined();
    const ticket = issueJoinSeal(Date.now() - 5000);
    state.bank = bank;
    const accepted = await submitJoin(
      formData({
        issued: ticket.issued,
        nonce: ticket.nonce,
        seal: ticket.seal,
        client: '1',
        accountHolder: 'Ada Lovelace',
        email: 'ada@example.com',
        iban: 'DE89370400440532013000',
        contribution: '25',
      })
    );
    expect(accepted).toEqual({ ok: true });
    expect(submitJoinRequest.mock.calls.at(-1)[1].get('feedbackEmail')).toBeNull();
    expect(globalThis.__next.cookies.get('sv_join_handle')).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(globalThis.__next.cookies.get('sv_join_mail')).toBe('');
    submitJoinRequest.mockResolvedValueOnce({ ok: true });
    expect(await submitJoin(formData({ email: 'kein' }))).toEqual({ ok: true });
  });

  it('sends the confirmation mail again', async () => {
    const handle = 'h'.repeat(43);
    await expectGo(() => resendJoinMail(), '/beitritt?hinweis=gesendet&erneut=nein');
    await expectGo(
      () => resendJoinMail(formData({ email: 'ada@example.com' })),
      '/beitritt?hinweis=gesendet&erneut=nein'
    );
    globalThis.__next.cookies.set('sv_join_handle', 'kurz');
    await expectGo(() => resendJoinMail(formData({})), '/beitritt?hinweis=gesendet&erneut=nein');
    globalThis.__next.cookies.set('sv_join_handle', handle);
    resendJoinByHandle.mockResolvedValueOnce({ ok: true });
    await expectGo(() => resendJoinMail(), '/beitritt?hinweis=gesendet&erneut=ja');
    expect(resendJoinByHandle).toHaveBeenCalledWith(handle);
    resendJoinByHandle.mockResolvedValueOnce({ ok: true });
    await expectGo(
      () => resendJoinMail(formData({ email: 'neu@example.com', sprache: 'en' })),
      '/beitritt?hinweis=gesendet&erneut=ja&sprache=en'
    );
    expect(resendJoinByHandle).toHaveBeenLastCalledWith(handle);
    resendJoinByHandle.mockResolvedValueOnce({ error: 'keine' });
    await expectGo(
      () => resendJoinMail(formData({ email: 'neu@example.com' })),
      '/beitritt?hinweis=gesendet&erneut=keine'
    );
    resendJoinByHandle.mockResolvedValueOnce({ error: 'rate' });
    await expectGo(
      () => resendJoinMail(formData({ email: 'neu@example.com' })),
      '/beitritt?hinweis=gesendet&erneut=rate'
    );
    resendJoinByHandle.mockResolvedValueOnce({ error: 'mail' });
    await expectGo(
      () => resendJoinMail(formData({ email: 'neu@example.com' })),
      '/beitritt?hinweis=gesendet&erneut=nein'
    );
    resendJoinByHandle.mockResolvedValueOnce(undefined);
    await expectGo(
      () => resendJoinMail(formData({ email: 'neu@example.com' })),
      '/beitritt?hinweis=gesendet&erneut=nein'
    );
  });

  it('confirms a join request and maps every notice', async () => {
    await expectGo(() => confirmJoin(formData({})), '/beitritt/bestaetigt');
    await expectGo(() => confirmJoin(formData({ token: 'short' })), '/beitritt/bestaetigt');
    const data = {
      familyName: '',
      givenName: '',
      email: 'ada@example.com',
      contributionCents: 2500,
      accountHolder: 'Ada Lovelace',
      iban: 'DE89370400440532013000',
      bic: '',
      bankName: 'Commerzbank',
    };
    const mandate = joinMandate({ ...data, memberNumber: '1' });
    state.joinRequest = {
      id: 4,
      payload: encryptMember(data),
      expires_at: new Date(Date.now() + 86400000).toISOString(),
      user_id: 2,
      user_name: 'Neues Mitglied',
    };
    await expectHiddenGo(
      () => confirmJoin(formData({ token, mandateHash: 'falsch' })),
      `/beitritt/bestaetigen/${token}?hinweis=neu`
    );
    state.memberPayloads = [storedMember()];
    await expectGo(
      () => confirmJoin(formData({ token, mandateHash: mandateHash(mandate) })),
      '/beitritt/bestaetigt'
    );
    state.memberRecords = [storedMember()];
    await expectHiddenGo(
      () => confirmJoin(formData({ token, mandateHash: mandateHash(mandate) })),
      `/beitritt/bestaetigen/${token}?hinweis=belegt`
    );
    state.memberPayloads = [];
    state.memberRecords = [];
    state.lockError = true;
    await expectHiddenGo(
      () => confirmJoin(formData({ token, mandateHash: mandateHash(mandate) })),
      `/beitritt/bestaetigen/${token}?hinweis=ungueltig`
    );
    state.lockError = false;
    await expectGo(
      () => confirmJoin(formData({ token, mandateHash: mandateHash(mandate) })),
      '/beitritt/bestaetigt'
    );
    expect(globalThis.__next.cookies.get('sv_join_done')).toBe('1');
    expect(globalThis.__next.cookies.get('sv_welcome_mail')).toBe('ada@example.com');
    expect(globalThis.__next.revalidated).toContain('/mitglieder');
    confirmJoinRequest.mockResolvedValueOnce({
      ok: true,
      welcome: { email: 'ada@example.com', accountHolder: 'Ada', memberId: 9 },
    });
    sendWelcomeMail.mockResolvedValueOnce('partial');
    await expectGo(() => confirmJoin(formData({ token })), '/beitritt/bestaetigt');
    expect(notifyBoardNewMember).toHaveBeenCalledWith(
      expect.objectContaining({ accountHolder: 'Ada', memberId: 9 })
    );
    expect(sendWelcomeMail).toHaveBeenCalledWith(expect.objectContaining({ notifyClub: false }));
    confirmJoinRequest.mockResolvedValueOnce({
      ok: true,
      welcome: { email: 'ada@example.com', accountHolder: 'Ada', memberId: 9 },
    });
    sendWelcomeMail.mockResolvedValueOnce(false);
    await expectGo(() => confirmJoin(formData({ token })), '/beitritt/bestaetigt?hinweis=mail');
    expect(globalThis.__next.cookies.get('sv_welcome_member')).toBe('9');

    confirmJoinRequest.mockResolvedValueOnce(null);
    await expectHiddenGo(
      () => confirmJoin(formData({ token })),
      `/beitritt/bestaetigen/${token}?hinweis=ungueltig`
    );
    confirmJoinRequest.mockResolvedValueOnce({ ok: true });
    await withEnv('production', () =>
      expectGo(() => confirmJoin(formData({ token })), '/beitritt/bestaetigt')
    );
    confirmJoinRequest.mockResolvedValueOnce({ error: 'andere' });
    await expectHiddenGo(
      () => confirmJoin(formData({ token })),
      `/beitritt/bestaetigen/${token}?hinweis=ungueltig`
    );
  });

  it('sends the welcome mail again', async () => {
    await expectGo(() => resendWelcomeMail(), '/beitritt/bestaetigt');
    globalThis.__next.cookies.set('sv_welcome_mail', 'kein');
    await expectGo(() => resendWelcomeMail(formData({})), '/beitritt/bestaetigt');
    globalThis.__next.cookies.set('sv_welcome_mail', 'ada@example.com');
    globalThis.__next.cookies.set('sv_welcome_member', '9');
    readWelcomeMember.mockResolvedValueOnce(null);
    await expectGo(() => resendWelcomeMail(formData({})), '/beitritt/bestaetigt?hinweis=weg');
    readWelcomeMember.mockResolvedValueOnce({ accountHolder: 'Ada', email: 'ada@example.com' });
    sendWelcomeMail.mockResolvedValueOnce(false);
    await expectGo(() => resendWelcomeMail(formData({})), '/beitritt/bestaetigt?hinweis=mail');
    expect(sendWelcomeMail).toHaveBeenCalledWith(
      expect.objectContaining({ notifyClub: false, memberId: 9 })
    );
    readWelcomeMember.mockResolvedValueOnce({ accountHolder: 'Ada', email: 'ada@example.com' });
    sendWelcomeMail.mockResolvedValueOnce('partial');
    await expectGo(() => resendWelcomeMail(formData({})), '/beitritt/bestaetigt?hinweis=erneut');
    readWelcomeMember.mockResolvedValueOnce({ accountHolder: 'Ada', email: 'ada@example.com' });
    sendWelcomeMail.mockResolvedValueOnce(true);
    await expectGo(() => resendWelcomeMail(), '/beitritt/bestaetigt?hinweis=erneut');
    expect(sendWelcomeMail).toHaveBeenCalledWith(expect.objectContaining({ notifyClub: false }));
  });
});
