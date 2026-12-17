import { canEditMembers, canReadMembers } from '../../../../../lib/access.js';
import {
  apiBadRequest,
  apiForbidden,
  apiJson,
  apiNotFound,
  apiUnauthorized,
  canRevealMemberBank,
  publicMember,
  readJsonBody,
  requireBoardApiUser,
} from '../../../../../lib/api-v1.mjs';
import { reportFailure } from '../../../../../lib/failure.js';
import { getMember, memberFromFields, updateMember } from '../../../../../lib/members.js';
import { parseEuroToCents } from '../../../../../lib/money.js';

export const dynamic = 'force-dynamic';

function memberId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : 0;
}

function centsFromBody(body, existing) {
  if (body.contributionCents != null) {
    const cents = Number(body.contributionCents);
    return Number.isInteger(cents) ? cents : null;
  }
  if (body.contribution != null) return parseEuroToCents(body.contribution);
  return existing.contributionCents ?? null;
}

function patchFields(body, existing) {
  const contributionCents = centsFromBody(body, existing);
  if (contributionCents == null) return null;
  const euro = (contributionCents / 100).toFixed(2).replace('.', ',');
  const fields = {
    memberNumber: body.memberNumber ?? existing.memberNumber ?? '',
    familyName: body.familyName ?? existing.familyName ?? '',
    givenName: body.givenName ?? existing.givenName ?? '',
    email: body.email ?? existing.email ?? '',
    contribution: euro,
    joinedOn: body.joinedOn ?? existing.joinedOn ?? '',
    accountHolder: body.accountHolder ?? existing.accountHolder ?? '',
    bankName: body.bankName ?? existing.bankName ?? '',
    iban: body.iban ?? existing.iban ?? '',
    bic: body.bic ?? existing.bic ?? '',
    ibanRequired: false,
    minimumCents: 1,
  };
  if (fields.iban || fields.bic) fields.ibanRequired = true;
  return memberFromFields(fields);
}

export async function GET(request, context) {
  const user = await requireBoardApiUser(request);
  if (!user) return apiUnauthorized();
  if (!canReadMembers(user)) return apiForbidden();
  const { id: rawId } = await context.params;
  const id = memberId(rawId);
  if (!id) return apiBadRequest('id');
  try {
    const member = await getMember(id);
    if (!member) return apiNotFound('member');
    return apiJson({
      ok: true,
      member: publicMember(member, { bank: canRevealMemberBank(user) }),
    });
  } catch (error) {
    await reportFailure(`api/v1/members/${id}`, error);
    return apiJson({ ok: false, error: 'member' }, 500);
  }
}

export async function PATCH(request, context) {
  const user = await requireBoardApiUser(request);
  if (!user) return apiUnauthorized();
  if (!canEditMembers(user)) return apiForbidden();
  const { id: rawId } = await context.params;
  const id = memberId(rawId);
  if (!id) return apiBadRequest('id');
  const body = await readJsonBody(request);
  if (!body || typeof body !== 'object') return apiBadRequest('body');
  try {
    const existing = await getMember(id);
    if (!existing || existing.unreadable) return apiNotFound('member');
    const data = patchFields(body, existing);
    if (!data) return apiBadRequest('member');
    data.mandateId = existing.mandateId ?? '';
    const saved = await updateMember(id, data);
    if (!saved) return apiNotFound('member');
    const member = await getMember(id);
    const bank = canRevealMemberBank(user);
    return apiJson({
      ok: true,
      member: publicMember(member ?? { id, ...data }, { bank }),
    });
  } catch (error) {
    await reportFailure(`api/v1/members/${id} patch`, error);
    return apiJson({ ok: false, error: 'member' }, 500);
  }
}
