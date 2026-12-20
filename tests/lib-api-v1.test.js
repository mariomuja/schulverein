import { describe, expect, it } from 'vitest';
import {
  apiBadRequest,
  apiCatalog,
  apiForbidden,
  apiJson,
  apiNotFound,
  apiRights,
  apiUnauthorized,
  canRevealApplicationPayment,
  canRevealMemberBank,
  publicAccount,
  publicApplication,
  publicMe,
  publicMember,
  readJsonBody,
} from '../lib/api-v1.mjs';
import { encryptIban } from '../lib/member-secret.js';

const chair = {
  id: 1,
  name: 'Ada',
  email: 'ada@example.test',
  role_label: 'Vorsitzende(r)',
  can_write: true,
  is_treasurer: false,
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
  members_access: 'read',
  applications_access: 'read',
  join_link: false,
};

const none = {
  id: 3,
  name: 'Cara',
  role_label: 'Kassenprüfung',
  can_write: false,
  members_access: 'none',
  applications_access: 'none',
  join_link: false,
};

describe('api-v1 helpers', () => {
  it('builds json responses', async () => {
    const response = apiJson({ ok: true }, 201);
    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ ok: true });
    expect((await apiUnauthorized().json()).error).toBe('unauthorized');
    expect((await apiForbidden().json()).error).toBe('forbidden');
    expect((await apiNotFound().json()).error).toBe('not_found');
    expect((await apiBadRequest('id').json()).error).toBe('id');
  });

  it('summarizes rights and public shapes', () => {
    expect(apiRights(chair).canAdministerUsers).toBe(true);
    expect(apiRights(reader).members).toBe('read');
    expect(apiRights(none).members).toBe('none');
    expect(publicMe(chair).email).toBe('ada@example.test');
    expect(publicMe({ id: 8, name: 'Eva', join_link: false }).email).toBeNull();
    expect(publicMe({ id: 8, name: 'Eva', join_link: false }).roleLabel).toBe('');
    expect(canRevealMemberBank(chair)).toBe(true);
    expect(canRevealMemberBank(reader)).toBe(false);
    expect(canRevealApplicationPayment(chair)).toBe(true);
    expect(canRevealApplicationPayment(reader)).toBe(false);
    expect(
      canRevealApplicationPayment({
        id: 7,
        role_label: 'Schatzmeister',
        is_treasurer: true,
        applications_access: 'read',
        join_link: false,
      })
    ).toBe(true);

    const member = publicMember(
      {
        id: 9,
        familyName: 'Muja',
        iban: 'DE41500105170123456789',
        bic: 'INGDDEFFXXX',
        unreadable: true,
      },
      { bank: true }
    );
    expect(member.iban).toBe('DE41500105170123456789');
    expect(member.unreadable).toBe(true);
    expect(publicMember({ id: 1, bic: 'X', iban: 'Y' }).iban).toBeUndefined();
    expect(publicMember({ id: 2 }, { bank: true })).toMatchObject({
      iban: '',
      bic: '',
      mandateId: '',
    });
    expect(
      publicMember({ id: 3, memberNumber: '7', mandateId: 'M-1' }, { bank: true }).mandateId
    ).toBe('7Schulverein');

    const hidden = encryptIban('DE41500105170123456789');
    const application = publicApplication(
      {
        id: 4,
        application_date: '2026-01-02',
        payment_holder: 'Ada',
        payment_iban: hidden,
      },
      { payment: true }
    );
    expect(application.paymentIban).toBe('DE41500105170123456789');
    expect(application.paymentIbanMasked).toContain('••••');
    expect(
      publicApplication({ id: 4, payment_iban: 'iban:broken' }, { payment: true }).paymentIban
    ).toBe('');
    expect(
      publicApplication(
        {
          id: 5,
          applicationDate: '2026-02-01',
          amountCents: 10,
          votingClosed: true,
          paymentTarget: 'bar',
        },
        { payment: true }
      )
    ).toMatchObject({
      applicationDate: '2026-02-01',
      amountCents: 10,
      votingClosed: true,
      paymentTarget: 'bar',
      paymentIbanMasked: '',
    });
    expect(
      publicAccount({ id: 1, name: 'Ada', can_write: true, token_active: true }).tokenActive
    ).toBe(true);
  });

  it('builds a rights-aware catalog', () => {
    const full = apiCatalog(chair);
    expect(full.version).toBe(1);
    expect(full.resources.some((item) => item.path === '/api/v1/users')).toBe(true);
    expect(full.resources.find((item) => item.path === '/api/v1/members/{id}')?.methods).toContain(
      'PATCH'
    );

    const limited = apiCatalog(reader);
    expect(limited.resources.some((item) => item.path === '/api/v1/users')).toBe(false);
    expect(limited.resources.find((item) => item.path === '/api/v1/members/{id}')?.methods).toEqual(
      ['GET']
    );

    const empty = apiCatalog(none);
    expect(empty.resources.map((item) => item.path)).toEqual(['/api/v1/me']);
  });

  it('reads json bodies safely', async () => {
    expect(await readJsonBody(new Request('https://example.test', { method: 'POST' }))).toBeNull();
    const body = await readJsonBody(
      new Request('https://example.test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ a: 1 }),
      })
    );
    expect(body).toEqual({ a: 1 });
  });
});
