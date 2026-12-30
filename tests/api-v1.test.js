import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as getCatalog, HEAD, OPTIONS } from '../app/api/v1/route.js';
import { GET as getMe } from '../app/api/v1/me/route.js';
import { GET as getMembers } from '../app/api/v1/members/route.js';
import { GET as getMember, PATCH as patchMember } from '../app/api/v1/members/[id]/route.js';
import { GET as getApplications } from '../app/api/v1/applications/route.js';
import { GET as getApplication } from '../app/api/v1/applications/[id]/route.js';
import {
  DELETE as deleteUsers,
  GET as getUsers,
  PATCH as patchUsers,
  POST as postUsers,
  PUT as putUsers,
} from '../app/api/v1/users/route.js';
import { boardUserFromBearer } from '../lib/api-auth.mjs';
import { reportFailure } from '../lib/failure.js';
import { getMember as loadMember, listMembers, updateMember } from '../lib/members.js';
import { loadAccounts } from '../lib/board.js';
import { query } from '../lib/db.js';

vi.mock('../lib/api-auth.mjs', () => ({
  boardUserFromBearer: vi.fn(async () => null),
  readBearerToken: (value) =>
    String(value ?? '')
      .replace(/^Bearer\s+/i, '')
      .trim(),
}));

vi.mock('../lib/members.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    listMembers: vi.fn(async () => []),
    getMember: vi.fn(async () => null),
    updateMember: vi.fn(async () => false),
  };
});

vi.mock('../lib/board.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    loadAccounts: vi.fn(async () => []),
  };
});

vi.mock('../lib/db.js', () => ({
  query: vi.fn(async () => ({ rows: [] })),
}));

vi.mock('../lib/failure.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    reportFailure: vi.fn(async () => {}),
  };
});

const token = 'b'.repeat(24);

const chair = {
  id: 1,
  name: 'Ada',
  email: 'ada@example.test',
  role_label: 'Vorsitzende(r)',
  can_write: true,
  is_treasurer: true,
  members_access: 'write',
  applications_access: 'write',
  documents_access: 'write',
  changes_access: 'read',
  mails_access: 'write',
  emails_access: 'read',
  stats_access: 'read',
  ledger_access: 'read',
  backup_access: 'write',
  join_link: false,
};

const reader = {
  id: 2,
  name: 'Bea',
  role_label: 'Beisitzer im Vorstand',
  can_write: false,
  is_treasurer: false,
  members_access: 'read',
  applications_access: 'read',
  join_link: false,
};

const locked = {
  id: 3,
  name: 'Cara',
  role_label: 'Kassenprüfung',
  can_write: false,
  members_access: 'none',
  applications_access: 'none',
  join_link: false,
};

const editor = {
  id: 4,
  name: 'Dana',
  role_label: 'Mitgliederverwaltung',
  can_write: false,
  is_treasurer: false,
  members_access: 'write',
  applications_access: 'none',
  join_link: false,
};

function request(path, { method = 'GET', authorization, body } = {}) {
  const headers = {};
  if (authorization) headers.authorization = authorization;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return new Request(`https://example.test${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

afterEach(() => {
  boardUserFromBearer.mockReset();
  boardUserFromBearer.mockResolvedValue(null);
  listMembers.mockReset();
  listMembers.mockResolvedValue([]);
  loadMember.mockReset();
  loadMember.mockResolvedValue(null);
  updateMember.mockReset();
  updateMember.mockResolvedValue(false);
  loadAccounts.mockReset();
  loadAccounts.mockResolvedValue([]);
  query.mockReset();
  query.mockResolvedValue({ rows: [] });
  reportFailure.mockClear();
});

describe('api/v1 routes', () => {
  it('requires bearer auth', async () => {
    expect((await getCatalog(request('/api/v1'))).status).toBe(401);
    expect(HEAD().status).toBe(401);
    expect(OPTIONS().status).toBe(401);
    expect((await getMe(request('/api/v1/me'))).status).toBe(401);
    expect((await getMembers(request('/api/v1/members'))).status).toBe(401);
    expect(
      (await getMember(request('/api/v1/members/1'), { params: Promise.resolve({ id: '1' }) }))
        .status
    ).toBe(401);
    expect(
      (
        await patchMember(request('/api/v1/members/1', { method: 'PATCH', body: {} }), {
          params: Promise.resolve({ id: '1' }),
        })
      ).status
    ).toBe(401);
    expect((await getApplications(request('/api/v1/applications'))).status).toBe(401);
    expect(
      (
        await getApplication(request('/api/v1/applications/1'), {
          params: Promise.resolve({ id: '1' }),
        })
      ).status
    ).toBe(401);
    expect((await getUsers(request('/api/v1/users'))).status).toBe(401);
    expect((await postUsers(request('/api/v1/users', { method: 'POST' }))).status).toBe(401);
  });

  it('returns catalog and me for board users', async () => {
    boardUserFromBearer.mockResolvedValue(chair);
    const catalog = await getCatalog(request('/api/v1', { authorization: `Bearer ${token}` }));
    expect(catalog.status).toBe(200);
    const body = await catalog.json();
    expect(body.ok).toBe(true);
    expect(body.resources.some((item) => item.path === '/api/v1/users')).toBe(true);

    const me = await (
      await getMe(request('/api/v1/me', { authorization: `Bearer ${token}` }))
    ).json();
    expect(me.me.name).toBe('Ada');
    expect(me.me.rights.isChair).toBe(true);
  });

  it('enforces member access and lists members', async () => {
    boardUserFromBearer.mockResolvedValue(locked);
    expect(
      (await getMembers(request('/api/v1/members', { authorization: `Bearer ${token}` }))).status
    ).toBe(403);

    boardUserFromBearer.mockResolvedValue(reader);
    listMembers.mockResolvedValueOnce([
      {
        id: 9,
        familyName: 'Muja',
        givenName: 'Mario',
        email: 'm@example.test',
        contributionCents: 2500,
        ibanStored: true,
        bicStored: false,
      },
    ]);
    const listed = await (
      await getMembers(request('/api/v1/members', { authorization: `Bearer ${token}` }))
    ).json();
    expect(listed.members).toHaveLength(1);
    expect(listed.members[0].iban).toBeUndefined();

    listMembers.mockRejectedValueOnce(new Error('boom'));
    expect(
      (await getMembers(request('/api/v1/members', { authorization: `Bearer ${token}` }))).status
    ).toBe(500);
    expect(reportFailure).toHaveBeenCalled();
  });

  it('reads and patches a member', async () => {
    boardUserFromBearer.mockResolvedValue(locked);
    expect(
      (
        await getMember(request('/api/v1/members/1', { authorization: `Bearer ${token}` }), {
          params: Promise.resolve({ id: '1' }),
        })
      ).status
    ).toBe(403);

    boardUserFromBearer.mockResolvedValue(chair);
    expect(
      (
        await getMember(request('/api/v1/members/x', { authorization: `Bearer ${token}` }), {
          params: Promise.resolve({ id: 'x' }),
        })
      ).status
    ).toBe(400);
    expect(
      (
        await getMember(request('/api/v1/members/1', { authorization: `Bearer ${token}` }), {
          params: Promise.resolve({ id: '1' }),
        })
      ).status
    ).toBe(404);

    loadMember.mockResolvedValueOnce({
      id: 1,
      familyName: 'Muja',
      givenName: 'Mario',
      email: 'm@example.test',
      contributionCents: 2500,
      accountHolder: 'Mario Muja',
      joinedOn: '2024-01-01',
      iban: 'DE41500105170123456789',
      bic: 'INGDDEFFXXX',
      bankName: 'ING',
      memberNumber: '7',
      mandateId: 'M-1',
    });
    const detail = await (
      await getMember(request('/api/v1/members/1', { authorization: `Bearer ${token}` }), {
        params: Promise.resolve({ id: '1' }),
      })
    ).json();
    expect(detail.member.iban).toBe('DE41500105170123456789');
    expect(detail.member.mandateId).toBe('7Schulverein');

    loadMember.mockRejectedValueOnce(new Error('read'));
    expect(
      (
        await getMember(request('/api/v1/members/1', { authorization: `Bearer ${token}` }), {
          params: Promise.resolve({ id: '1' }),
        })
      ).status
    ).toBe(500);

    boardUserFromBearer.mockResolvedValue(reader);
    expect(
      (
        await patchMember(
          request('/api/v1/members/1', {
            method: 'PATCH',
            authorization: `Bearer ${token}`,
            body: {},
          }),
          {
            params: Promise.resolve({ id: '1' }),
          }
        )
      ).status
    ).toBe(403);

    boardUserFromBearer.mockResolvedValue(chair);
    expect(
      (
        await patchMember(
          request('/api/v1/members/1', { method: 'PATCH', authorization: `Bearer ${token}` }),
          {
            params: Promise.resolve({ id: '1' }),
          }
        )
      ).status
    ).toBe(400);
    expect(
      (
        await patchMember(
          request('/api/v1/members/0', {
            method: 'PATCH',
            authorization: `Bearer ${token}`,
            body: {},
          }),
          { params: Promise.resolve({ id: '0' }) }
        )
      ).status
    ).toBe(400);

    loadMember.mockResolvedValueOnce(null);
    expect(
      (
        await patchMember(
          request('/api/v1/members/1', {
            method: 'PATCH',
            authorization: `Bearer ${token}`,
            body: { email: 'neu@example.test' },
          }),
          { params: Promise.resolve({ id: '1' }) }
        )
      ).status
    ).toBe(404);

    const existing = {
      id: 1,
      familyName: 'Muja',
      givenName: 'Mario',
      email: 'm@example.test',
      contributionCents: 2500,
      accountHolder: 'Mario Muja',
      joinedOn: '2024-01-01',
      iban: 'DE41500105170123456789',
      bic: 'INGDDEFFXXX',
      bankName: 'ING',
      mandateId: 'M-1',
    };
    loadMember.mockResolvedValueOnce(existing);
    expect(
      (
        await patchMember(
          request('/api/v1/members/1', {
            method: 'PATCH',
            authorization: `Bearer ${token}`,
            body: { contributionCents: 'nope' },
          }),
          { params: Promise.resolve({ id: '1' }) }
        )
      ).status
    ).toBe(400);

    loadMember.mockResolvedValueOnce({ ...existing, unreadable: true });
    expect(
      (
        await patchMember(
          request('/api/v1/members/1', {
            method: 'PATCH',
            authorization: `Bearer ${token}`,
            body: { email: 'neu@example.test' },
          }),
          { params: Promise.resolve({ id: '1' }) }
        )
      ).status
    ).toBe(404);

    loadMember
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce({ ...existing, email: 'neu@example.test', contributionCents: 3000 });
    updateMember.mockResolvedValueOnce(true);
    const patched = await (
      await patchMember(
        request('/api/v1/members/1', {
          method: 'PATCH',
          authorization: `Bearer ${token}`,
          body: {
            email: 'neu@example.test',
            contributionCents: 3000,
            bankName: 'Commerzbank',
            iban: 'DE89370400440532013000',
            bic: 'COBADEFFXXX',
          },
        }),
        { params: Promise.resolve({ id: '1' }) }
      )
    ).json();
    expect(patched.ok).toBe(true);
    expect(updateMember).toHaveBeenCalled();

    loadMember
      .mockResolvedValueOnce({
        id: 1,
        contributionCents: 2500,
        accountHolder: 'Nora Neu',
        mandateId: 'M-1',
      })
      .mockResolvedValueOnce(null);
    updateMember.mockResolvedValueOnce(true);
    const sparse = await (
      await patchMember(
        request('/api/v1/members/1', {
          method: 'PATCH',
          authorization: `Bearer ${token}`,
          body: { email: 'only@example.test' },
        }),
        { params: Promise.resolve({ id: '1' }) }
      )
    ).json();
    expect(sparse.ok).toBe(true);
    expect(sparse.member.email).toBe('only@example.test');
    expect(sparse.member.familyName).toBe('');

    loadMember.mockResolvedValueOnce({ ...existing, contributionCents: null });
    expect(
      (
        await patchMember(
          request('/api/v1/members/1', {
            method: 'PATCH',
            authorization: `Bearer ${token}`,
            body: { email: 'x@example.test' },
          }),
          { params: Promise.resolve({ id: '1' }) }
        )
      ).status
    ).toBe(400);

    loadMember.mockResolvedValueOnce({ id: 1, contributionCents: 2500 });
    expect(
      (
        await patchMember(
          request('/api/v1/members/1', {
            method: 'PATCH',
            authorization: `Bearer ${token}`,
            body: { contributionCents: 2500 },
          }),
          { params: Promise.resolve({ id: '1' }) }
        )
      ).status
    ).toBe(400);

    boardUserFromBearer.mockResolvedValue(editor);
    loadMember
      .mockResolvedValueOnce({
        id: 1,
        familyName: 'Muja',
        givenName: 'Mario',
        email: 'm@example.test',
        contributionCents: 2500,
        accountHolder: 'Mario Muja',
        joinedOn: '2024-01-01',
        iban: 'DE41500105170123456789',
        bic: 'INGDDEFFXXX',
        bankName: 'ING',
      })
      .mockResolvedValueOnce({
        id: 1,
        familyName: 'Muja',
        email: 'editor@example.test',
        contributionCents: 2500,
        accountHolder: 'Mario Muja',
        iban: 'DE41500105170123456789',
        bic: 'INGDDEFFXXX',
      });
    updateMember.mockResolvedValueOnce(true);
    const edited = await (
      await patchMember(
        request('/api/v1/members/1', {
          method: 'PATCH',
          authorization: `Bearer ${token}`,
          body: { email: 'editor@example.test' },
        }),
        { params: Promise.resolve({ id: '1' }) }
      )
    ).json();
    expect(edited.ok).toBe(true);
    expect(edited.member.iban).toBe('DE41500105170123456789');

    boardUserFromBearer.mockResolvedValue(chair);
    loadMember.mockResolvedValueOnce(existing);
    updateMember.mockResolvedValueOnce(false);
    expect(
      (
        await patchMember(
          request('/api/v1/members/1', {
            method: 'PATCH',
            authorization: `Bearer ${token}`,
            body: { contribution: '30,00' },
          }),
          { params: Promise.resolve({ id: '1' }) }
        )
      ).status
    ).toBe(404);

    loadMember.mockRejectedValueOnce(new Error('patch'));
    expect(
      (
        await patchMember(
          request('/api/v1/members/1', {
            method: 'PATCH',
            authorization: `Bearer ${token}`,
            body: { email: 'x@example.test' },
          }),
          { params: Promise.resolve({ id: '1' }) }
        )
      ).status
    ).toBe(500);
  });

  it('lists and reads applications with payment gating', async () => {
    boardUserFromBearer.mockResolvedValue(locked);
    expect(
      (await getApplications(request('/api/v1/applications', { authorization: `Bearer ${token}` })))
        .status
    ).toBe(403);

    boardUserFromBearer.mockResolvedValue(reader);
    query.mockResolvedValueOnce({
      rows: [
        {
          id: 4,
          application_date: '2026-01-02',
          applicant: 'Ada',
          purpose: 'Bücher',
          amount_cents: 1200,
          voting_closed: false,
          payment_target: 'iban',
          payment_holder: 'Ada',
          payment_iban: 'hidden',
          has_payment_snippet: false,
        },
      ],
    });
    const listed = await (
      await getApplications(request('/api/v1/applications', { authorization: `Bearer ${token}` }))
    ).json();
    expect(listed.applications[0].paymentIban).toBeUndefined();

    query.mockRejectedValueOnce(new Error('apps'));
    expect(
      (await getApplications(request('/api/v1/applications', { authorization: `Bearer ${token}` })))
        .status
    ).toBe(500);

    boardUserFromBearer.mockResolvedValue(chair);
    expect(
      (
        await getApplication(
          request('/api/v1/applications/x', { authorization: `Bearer ${token}` }),
          {
            params: Promise.resolve({ id: 'x' }),
          }
        )
      ).status
    ).toBe(400);
    query.mockResolvedValueOnce({ rows: [] });
    expect(
      (
        await getApplication(
          request('/api/v1/applications/4', { authorization: `Bearer ${token}` }),
          {
            params: Promise.resolve({ id: '4' }),
          }
        )
      ).status
    ).toBe(404);

    query
      .mockResolvedValueOnce({
        rows: [
          {
            id: 4,
            application_date: '2026-01-02',
            applicant: 'Ada',
            purpose: 'Bücher',
            amount_cents: 1200,
            voting_closed: false,
            payment_target: 'iban',
            payment_holder: 'Ada',
            payment_iban: '',
            has_payment_snippet: true,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ user_id: 1, decision: 'yes' }] });
    const detail = await (
      await getApplication(
        request('/api/v1/applications/4', { authorization: `Bearer ${token}` }),
        {
          params: Promise.resolve({ id: '4' }),
        }
      )
    ).json();
    expect(detail.application.paymentHolder).toBe('Ada');
    expect(detail.votes).toEqual([{ userId: 1, decision: 'yes' }]);

    boardUserFromBearer.mockResolvedValue(locked);
    expect(
      (
        await getApplication(
          request('/api/v1/applications/4', { authorization: `Bearer ${token}` }),
          {
            params: Promise.resolve({ id: '4' }),
          }
        )
      ).status
    ).toBe(403);

    boardUserFromBearer.mockResolvedValue(chair);
    query.mockRejectedValueOnce(new Error('one'));
    expect(
      (
        await getApplication(
          request('/api/v1/applications/4', { authorization: `Bearer ${token}` }),
          {
            params: Promise.resolve({ id: '4' }),
          }
        )
      ).status
    ).toBe(500);
  });

  it('lists users for chair only', async () => {
    boardUserFromBearer.mockResolvedValue(reader);
    expect(
      (await getUsers(request('/api/v1/users', { authorization: `Bearer ${token}` }))).status
    ).toBe(403);

    boardUserFromBearer.mockResolvedValue(chair);
    loadAccounts.mockResolvedValueOnce([
      {
        id: 1,
        name: 'Ada',
        email: 'ada@example.test',
        role_label: 'Vorsitzende(r)',
        can_write: true,
        token_active: true,
        join_link: false,
        has_voted: true,
      },
    ]);
    const body = await (
      await getUsers(request('/api/v1/users', { authorization: `Bearer ${token}` }))
    ).json();
    expect(body.users[0].tokenActive).toBe(true);

    loadAccounts.mockRejectedValueOnce(new Error('users'));
    expect(
      (await getUsers(request('/api/v1/users', { authorization: `Bearer ${token}` }))).status
    ).toBe(500);
  });

  it('does not create or renew tokens over the users API', async () => {
    const write = { authorization: `Bearer ${token}` };
    expect((await postUsers(request('/api/v1/users', { method: 'POST' }))).status).toBe(401);

    boardUserFromBearer.mockResolvedValue(reader);
    expect((await postUsers(request('/api/v1/users', { method: 'POST', ...write }))).status).toBe(
      403
    );

    boardUserFromBearer.mockResolvedValue(chair);
    expect((await postUsers(request('/api/v1/users', { method: 'POST', ...write }))).status).toBe(
      403
    );
    expect((await putUsers(request('/api/v1/users', { method: 'PUT', ...write }))).status).toBe(
      403
    );
    expect((await patchUsers(request('/api/v1/users', { method: 'PATCH', ...write }))).status).toBe(
      403
    );
    expect(
      (await deleteUsers(request('/api/v1/users', { method: 'DELETE', ...write }))).status
    ).toBe(403);
    expect(loadAccounts).not.toHaveBeenCalled();
  });
});
