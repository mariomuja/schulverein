import {
  applicationsLevel,
  areaLevel,
  boardAreas,
  canAdministerUsers,
  canEditMembers,
  canExportSepa,
  canManageApplications,
  canReadApplications,
  canReadMembers,
  canReadMails,
  canWriteMails,
  isChairRole,
  isTreasurer,
} from './access.js';
import { boardUserFromBearer } from './api-auth.mjs';
import { maskIban } from './iban.mjs';
import { mandateReference } from './mandate.mjs';
import { decryptIban } from './member-secret.js';

function openedIban(value) {
  try {
    return decryptIban(value);
  } catch {
    return '';
  }
}

/** @param {import('./access.js').BoardUser | null | undefined} user */
function membersLevel(user) {
  if (canEditMembers(user)) return 'write';
  if (canReadMembers(user)) return 'read';
  return 'none';
}

export function apiJson(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

export function apiUnauthorized() {
  return apiJson({ ok: false, error: 'unauthorized' }, 401);
}

export function apiForbidden() {
  return apiJson({ ok: false, error: 'forbidden' }, 403);
}

export function apiNotFound(error = 'not_found') {
  return apiJson({ ok: false, error }, 404);
}

export function apiBadRequest(error = 'bad_request') {
  return apiJson({ ok: false, error }, 400);
}

/** @param {Request} request */
export async function requireBoardApiUser(request) {
  return boardUserFromBearer(request.headers.get('authorization'));
}

/** @param {import('./access.js').BoardUser} user */
export function apiRights(user) {
  const areas = {};
  for (const [camel, field] of boardAreas) {
    areas[camel] = areaLevel(user, /** @type {import('./access.js').AreaField} */ (field));
  }
  return {
    members: membersLevel(user),
    applications: applicationsLevel(user),
    canEditMembers: canEditMembers(user),
    canManageApplications: canManageApplications(user),
    canExportSepa: canExportSepa(user),
    canReadMails: canReadMails(user),
    canWriteMails: canWriteMails(user),
    canAdministerUsers: canAdministerUsers(user),
    isChair: isChairRole(user),
    isTreasurer: isTreasurer(user),
    canWrite: user.can_write === true,
    areas,
  };
}

/** @param {import('./access.js').BoardUser} user */
export function publicMe(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email ?? null,
    roleLabel: user.role_label ?? '',
    rights: apiRights(user),
  };
}

/**
 * @param {Record<string, unknown>} member
 * @param {{ bank?: boolean }} [options]
 */
export function publicMember(member, options = {}) {
  const bank = options.bank === true;
  /** @type {Record<string, unknown>} */
  const out = {
    id: member.id,
    memberNumber: member.memberNumber ?? '',
    familyName: member.familyName ?? '',
    givenName: member.givenName ?? '',
    email: member.email ?? '',
    contributionCents: member.contributionCents ?? null,
    joinedOn: member.joinedOn ?? '',
    accountHolder: member.accountHolder ?? '',
    bankName: member.bankName ?? '',
    bicStored: Boolean(member.bicStored ?? member.bic),
    ibanStored: Boolean(member.ibanStored ?? member.iban),
    draft: Boolean(member.draft),
    confirmationNote: member.confirmationNote ?? '',
    letter: member.letter ?? '',
  };
  if (member.unreadable) out.unreadable = true;
  if (bank) {
    out.iban = member.iban ?? '';
    out.bic = member.bic ?? '';
    out.mandateId = mandateReference(member.memberNumber);
  }
  return out;
}

/**
 * @param {Record<string, unknown>} row
 * @param {{ payment?: boolean }} [options]
 */
export function publicApplication(row, options = {}) {
  const payment = options.payment === true;
  /** @type {Record<string, unknown>} */
  const out = {
    id: row.id,
    applicationDate: row.application_date ?? row.applicationDate ?? '',
    applicant: row.applicant ?? '',
    purpose: row.purpose ?? '',
    amountCents: row.amount_cents ?? row.amountCents ?? null,
    votingClosed: Boolean(row.voting_closed ?? row.votingClosed),
    paymentTarget: row.payment_target ?? row.paymentTarget ?? '',
    hasPaymentSnippet: Boolean(row.has_payment_snippet ?? row.hasPaymentSnippet),
  };
  if (payment) {
    out.paymentHolder = row.payment_holder ?? row.paymentHolder ?? '';
    const iban = openedIban(row.payment_iban ?? row.paymentIban ?? '');
    out.paymentIban = iban;
    out.paymentIbanMasked = iban ? maskIban(iban) : '';
  }
  return out;
}

/**
 * @param {Record<string, unknown>} account
 */
export function publicAccount(account) {
  return {
    id: account.id,
    name: account.name,
    email: account.email ?? null,
    roleLabel: account.role_label ?? '',
    canWrite: account.can_write === true,
    membersAccess: account.members_access ?? 'none',
    applicationsAccess: account.applications_access ?? null,
    documentsAccess: account.documents_access ?? null,
    changesAccess: account.changes_access ?? null,
    mailsAccess: account.mails_access ?? null,
    emailsAccess: account.emails_access ?? null,
    statsAccess: account.stats_access ?? null,
    ledgerAccess: account.ledger_access ?? null,
    backupAccess: account.backup_access ?? null,
    tokenActive: account.token_active === true,
    joinLink: account.join_link === true,
    hasVoted: account.has_voted === true,
  };
}

/** @param {import('./access.js').BoardUser} user */
export function canRevealMemberBank(user) {
  return canExportSepa(user);
}

/** @param {import('./access.js').BoardUser} user */
export function canRevealApplicationPayment(user) {
  return isTreasurer(user) || canManageApplications(user);
}

/** Catalog of first-slice resources gated by the caller's rights. */
export function apiCatalog(user) {
  /** @type {Array<{ path: string, methods: string[], access: string }>} */
  const resources = [{ path: '/api/v1/me', methods: ['GET'], access: 'authenticated' }];
  if (canReadMembers(user)) {
    resources.push({
      path: '/api/v1/members',
      methods: ['GET'],
      access: canEditMembers(user) ? 'members:write' : 'members:read',
    });
    resources.push({
      path: '/api/v1/members/{id}',
      methods: canEditMembers(user) ? ['GET', 'PATCH'] : ['GET'],
      access: canEditMembers(user) ? 'members:write' : 'members:read',
    });
  }
  if (canReadApplications(user)) {
    resources.push({
      path: '/api/v1/applications',
      methods: ['GET'],
      access: canManageApplications(user) ? 'applications:write' : 'applications:read',
    });
    resources.push({
      path: '/api/v1/applications/{id}',
      methods: ['GET'],
      access: canManageApplications(user) ? 'applications:write' : 'applications:read',
    });
  }
  if (canAdministerUsers(user)) {
    resources.push({ path: '/api/v1/users', methods: ['GET'], access: 'chair' });
  }
  return { version: 1, resources, rights: apiRights(user) };
}

export async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
