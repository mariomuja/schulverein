import { getJoinUser } from './auth';
import { query } from './db';
import { reportFailure } from './failure';
import { sepaIbanParts, validSepaIban } from './iban.mjs';
import { decryptMember, encryptMember } from './member-secret';
import { parseEuroToCents } from './money';
import { filingName } from './names';
import { validBic } from './patterns.mjs';

const bankKeys = ['bic', 'bankName', 'iban'];

export function withoutBankData(member) {
  if (!member) return null;
  const copy = { ...member };
  for (const key of bankKeys) delete copy[key];
  delete copy.mandateText;
  delete copy.mandateAcceptedAt;
  return copy;
}

export function preserveBankData(data, existing) {
  const keepBank = validSepaIban(existing?.iban);
  return {
    ...data,
    bic: keepBank ? (existing?.bic ?? '') : (data?.bic ?? ''),
    bankName: keepBank ? (existing?.bankName ?? '') : (data?.bankName ?? ''),
    iban: keepBank ? existing.iban : (data?.iban ?? ''),
    mandateText: existing?.mandateText ?? '',
    mandateAcceptedAt: existing?.mandateAcceptedAt ?? '',
  };
}

export function memberDuty(data) {
  const accountHolder =
    String(data?.accountHolder ?? '').trim() ||
    [data?.givenName, data?.familyName].filter(Boolean).join(' ').trim();
  const rawJoined = String(data?.joinedOn ?? '').trim();
  const joinedOn = /^\d{4}-\d{2}-\d{2}$/.test(rawJoined) ? rawJoined : null;
  const iban = cleanIban(data?.iban);
  if (!accountHolder || !validSepaIban(iban)) return null;
  return { accountHolder, joinedOn, iban };
}

export function sealMember(data) {
  const duty = memberDuty(data);
  if (!duty) return null;
  return {
    ...duty,
    payload: encryptMember({
      ...data,
      accountHolder: duty.accountHolder,
      joinedOn: duty.joinedOn || '',
      iban: duty.iban,
    }),
  };
}

function rememberNumber(taken, payload) {
  try {
    const value = Number(String(decryptMember(payload).memberNumber ?? '').trim());
    if (Number.isInteger(value) && value > 0) taken.add(value);
  } catch (error) {
    void reportFailure('mitglied nummer', error);
  }
}

export async function ensureMemberNumber(data, q = query, exceptId = null, exceptRequestId = null) {
  const { rows } = await q(`SELECT id, payload FROM members`);
  const pending = await q(`SELECT id, payload FROM join_requests WHERE expires_at > NOW()`);
  const taken = new Set();
  for (const row of rows) {
    if (exceptId != null && Number(row.id) === Number(exceptId)) continue;
    rememberNumber(taken, row.payload);
  }
  for (const row of pending.rows) {
    if (exceptRequestId != null && Number(row.id) === Number(exceptRequestId)) continue;
    rememberNumber(taken, row.payload);
  }
  let number = Number(String(data.memberNumber ?? '').trim());
  if (!Number.isInteger(number) || number <= 0 || taken.has(number)) {
    number = taken.size === 0 ? 1 : Math.max(...taken) + 1;
  }
  return {
    ...data,
    memberNumber: String(number),
  };
}

export async function nextMemberNumber(q = query) {
  const assigned = await ensureMemberNumber({}, q);
  return assigned.memberNumber;
}

export function familyLetter(name) {
  const folded = String(name ?? '')
    .trim()
    .charAt(0)
    .toLocaleUpperCase('de')
    .replace('Ä', 'A')
    .replace('Ö', 'O')
    .replace('Ü', 'U');
  const letter = folded === 'SS' || folded === 'ẞ' ? 'S' : folded.charAt(0);
  return /^[A-Z]$/.test(letter) ? letter : '';
}

export function splitEmails(value) {
  return String(value ?? '')
    .split(/[;,\s]+/)
    .map((part) => part.trim())
    .filter((part) => part.includes('@'));
}

function visibleMember(row, data) {
  return {
    id: row.id,
    memberNumber: data.memberNumber ?? '',
    familyName: data.familyName ?? '',
    givenName: data.givenName ?? '',
    email: data.email ?? '',
    contributionCents: data.contributionCents ?? null,
    joinedOn: data.joinedOn ?? '',
    mandateId: data.mandateId ?? '',
    bankName: data.bankName ?? '',
    accountHolder: data.accountHolder ?? '',
    bicStored: Boolean(data.bic),
    ibanStored: Boolean(data.iban),
    letter: familyLetter(filingName(data)),
  };
}

function withStatus(row, member) {
  return {
    ...member,
    draft: Object.hasOwn(row, 'confirmed_at') ? !row.confirmed_at : false,
    deleted: Boolean(row.deleted_at),
    confirmationNote: row.confirmation_note ?? '',
  };
}

export function collectableMember(member) {
  return (
    Boolean(member) && !member.unreadable && !member.pending && !member.draft && !member.deleted
  );
}

function readRows(rows, full) {
  return rows.flatMap((row) => {
    try {
      const data = decryptMember(row.payload);
      const member = full ? { id: row.id, ...data } : visibleMember(row, data);
      return [withStatus(row, member)];
    } catch (error) {
      void reportFailure(`mitglied ${row.id}`, error);
      return full
        ? []
        : [withStatus(row, { id: row.id, unreadable: true, familyName: '', letter: '' })];
    }
  });
}

function asDeleted(members) {
  return members
    .map((member) => ({
      id: member.id,
      familyName: member.familyName,
      givenName: member.givenName,
      accountHolder: member.accountHolder,
      unreadable: Boolean(member.unreadable),
    }))
    .sort(compareMembers);
}

function nextFreeNumber(groups) {
  let max = 0;
  for (const members of groups) {
    for (const member of members) {
      const value = Number(String(member.memberNumber ?? '').trim());
      if (Number.isInteger(value) && value > max) max = value;
    }
  }
  return String(max + 1);
}

function berlinDay(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

async function rejectJoinSession() {
  if (await getJoinUser()) throw new Error('forbidden');
}

export async function listMembershipEvents() {
  await rejectJoinSession();
  const { rows } = await query(
    `SELECT payload, deleted_at FROM members WHERE confirmed_at IS NOT NULL`
  );
  return rows.map((row) => {
    let joinedOn = '';
    try {
      joinedOn = decryptMember(row.payload).joinedOn ?? '';
    } catch (error) {
      void reportFailure('mitglied beitritt', error);
      joinedOn = '';
    }
    return { joinedOn, leftOn: row.deleted_at ? berlinDay(row.deleted_at) : '' };
  });
}

export function foldMemberName(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('de');
}

export async function memberNameExists(givenName, familyName, exceptId = null) {
  const given = foldMemberName(givenName);
  const family = foldMemberName(familyName);
  if (!given || !family) return false;
  const { rows } = await query(`SELECT id, payload FROM members WHERE deleted_at IS NULL`);
  for (const row of rows) {
    if (exceptId != null && Number(row.id) === Number(exceptId)) continue;
    try {
      const data = decryptMember(row.payload);
      if (foldMemberName(data.givenName) === given && foldMemberName(data.familyName) === family) {
        return true;
      }
    } catch (error) {
      void reportFailure(`mitglied ${row.id}`, error);
    }
  }
  return false;
}

function memberPayloadSql(confirmedOnly) {
  return confirmedOnly
    ? `SELECT payload FROM members WHERE deleted_at IS NULL AND confirmed_at IS NOT NULL`
    : `SELECT payload FROM members WHERE deleted_at IS NULL`;
}

export async function memberEmailExists(email, { confirmedOnly = false } = {}) {
  const wanted = foldMemberName(email);
  if (!wanted || !wanted.includes('@')) return false;
  const { rows } = await query(memberPayloadSql(confirmedOnly));
  for (const row of rows) {
    try {
      const data = decryptMember(row.payload);
      const used = splitEmails(data.email).some((part) => foldMemberName(part) === wanted);
      if (used) return true;
    } catch (error) {
      void reportFailure('mitglied mail', error);
    }
  }
  return false;
}

export async function memberIbanExists(iban, { confirmedOnly = false } = {}) {
  const wanted = cleanIban(iban);
  if (!wanted) return false;
  const { rows } = await query(memberPayloadSql(confirmedOnly));
  for (const row of rows) {
    try {
      const data = decryptMember(row.payload);
      if (cleanIban(data.iban) === wanted) return true;
    } catch (error) {
      void reportFailure('mitglied iban', error);
    }
  }
  return false;
}

export async function memberHolderExists(accountHolder, { confirmedOnly = false } = {}) {
  const wanted = foldMemberName(accountHolder);
  if (!wanted) return false;
  const { rows } = await query(memberPayloadSql(confirmedOnly));
  for (const row of rows) {
    try {
      const data = decryptMember(row.payload);
      const holder = foldMemberName(data.accountHolder);
      const given = foldMemberName(data.givenName);
      const family = foldMemberName(data.familyName);
      const forward = [given, family].filter(Boolean).join(' ');
      const reverse = [family, given].filter(Boolean).join(' ');
      const listed = family && given ? foldMemberName(`${family}, ${given}`) : '';
      if (
        (holder && wanted === holder) ||
        (forward && wanted === forward) ||
        (reverse && wanted === reverse) ||
        (listed && wanted === listed)
      ) {
        return true;
      }
    } catch (error) {
      void reportFailure('mitglied inhaber', error);
    }
  }
  return false;
}

export async function countMembers() {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS count FROM members WHERE deleted_at IS NULL AND confirmed_at IS NOT NULL`
  );
  return rows[0]?.count ?? 0;
}

export async function listMembers() {
  await rejectJoinSession();
  const { rows } = await query(activeMembersSql);
  return readRows(rows, false).sort(compareMembers);
}

function pendingLetter(data) {
  return familyLetter(filingName(data));
}

function pendingMembers(rows) {
  return rows.flatMap((row) => {
    try {
      const data = decryptMember(row.payload);
      return [
        {
          id: `antrag-${row.id}`,
          memberNumber: data.memberNumber ?? '',
          familyName: data.familyName ?? '',
          givenName: data.givenName ?? '',
          email: data.email ?? '',
          contributionCents: data.contributionCents ?? null,
          joinedOn: data.joinedOn ?? '',
          accountHolder: data.accountHolder ?? '',
          letter: pendingLetter(data),
          pending: true,
          draft: false,
          confirmationNote: '',
        },
      ];
    } catch (error) {
      void reportFailure(`beitritt ${row.id}`, error);
      return [];
    }
  });
}

const activeMembersSql = `SELECT id, payload, confirmed_at, confirmation_note FROM members WHERE deleted_at IS NULL`;
const deletedMembersSql = `SELECT id, payload FROM members WHERE deleted_at IS NOT NULL`;
const pendingJoinsSql = `SELECT id, payload FROM join_requests WHERE expires_at > NOW() ORDER BY created_at`;

export async function listPendingJoins() {
  await rejectJoinSession();
  const { rows } = await query(pendingJoinsSql);
  return pendingMembers(rows);
}

export async function memberDirectory({ deleted = false } = {}) {
  await rejectJoinSession();
  const [active, pendingResult, removed] = await Promise.all([
    query(activeMembersSql),
    query(pendingJoinsSql),
    deleted ? query(deletedMembersSql) : Promise.resolve({ rows: [] }),
  ]);
  const members = readRows(active.rows, false).sort(compareMembers);
  const removedMembers = readRows(removed.rows, false);
  const pending = pendingMembers(pendingResult.rows);
  return {
    members,
    pending,
    deleted: asDeleted(removedMembers),
    nextNumber: nextFreeNumber([members, removedMembers, pending]),
  };
}

export async function listMemberRecords() {
  await rejectJoinSession();
  const { rows } = await query(
    `SELECT id, payload, confirmed_at, confirmation_note
     FROM members
     WHERE deleted_at IS NULL AND confirmed_at IS NOT NULL`
  );
  return readRows(rows, true).filter(collectableMember).sort(compareMembers);
}

export async function listDeletedMembers() {
  await rejectJoinSession();
  const { rows } = await query(deletedMembersSql);
  return asDeleted(readRows(rows, false));
}

export async function getMember(id) {
  await rejectJoinSession();
  const { rows } = await query(
    `SELECT id, payload, confirmed_at, confirmation_note
     FROM members
     WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  if (!rows[0]) return null;
  try {
    return withStatus(rows[0], { id: rows[0].id, ...decryptMember(rows[0].payload) });
  } catch (error) {
    await reportFailure(`mitglied ${id}`, error);
    return null;
  }
}

export function compareMembers(a, b) {
  const family = filingName(a).localeCompare(filingName(b), 'de');
  if (family) return family;
  const given = String(a.givenName ?? '').localeCompare(String(b.givenName ?? ''), 'de');
  if (given) return given;
  return String(a.accountHolder ?? '').localeCompare(String(b.accountHolder ?? ''), 'de');
}

function limited(value, max) {
  return String(value ?? '')
    .trim()
    .slice(0, max);
}

function cleanIban(value) {
  return String(value ?? '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
}

export function memberFromFields(fields) {
  const familyName = limited(fields.familyName, 80);
  const givenName = limited(fields.givenName, 80);
  const accountHolder = limited(fields.accountHolder, 170);
  const email = limited(fields.email, 240);
  const iban = cleanIban(fields.iban);
  const ibanParts = iban ? sepaIbanParts(iban) : null;
  const joinedOn = limited(fields.joinedOn, 10);
  const contributionCents = parseEuroToCents(fields.contribution);
  const minimumCents = fields.minimumCents === 1 ? 1 : 2500;
  const addresses = email.split(/[;,\s]+/).filter(Boolean);
  if (
    accountHolder.length < 1 ||
    contributionCents == null ||
    contributionCents < minimumCents ||
    contributionCents > 100000 ||
    addresses.some((part) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part)) ||
    (fields.ibanRequired !== false && !ibanParts) ||
    (iban && !ibanParts) ||
    (ibanParts && !ibanParts.eea && !validBic(fields.bic)) ||
    (joinedOn && !/^\d{4}-\d{2}-\d{2}$/.test(joinedOn))
  ) {
    return null;
  }
  const data = {
    memberNumber: limited(fields.memberNumber, 20),
    familyName,
    givenName,
    email,
    contributionCents,
    joinedOn,
    bic: limited(fields.bic, 11).toUpperCase(),
    bankName: limited(fields.bankName, 120),
    iban,
    accountHolder,
  };
  return data;
}

export async function insertMember(userId, data, options = {}) {
  const sealed = sealMember(data);
  if (!sealed) return null;
  const draft = Boolean(options.draft);
  const result = await query(
    `INSERT INTO members (
       payload, created_by, confirmed_at, confirm_hash, confirm_expires_at, confirmation_note,
       joined_on, account_holder, iban
     )
     VALUES (
       $1, $2,
       CASE WHEN $3 THEN NULL ELSE NOW() END,
       $4,
       CASE WHEN $3 THEN NOW() + INTERVAL '48 hours' ELSE NULL END,
       $5, $6, $7, $8
     )
     RETURNING id`,
    [
      sealed.payload,
      userId,
      draft,
      options.confirmHash ?? null,
      options.note || null,
      sealed.joinedOn,
      sealed.accountHolder,
      sealed.iban,
    ]
  );
  return result.rows[0].id;
}

export async function replaceDraftConfirmation(id, data, confirmHash, note) {
  const sealed = sealMember(data);
  if (!sealed) return false;
  const result = await query(
    `UPDATE members
     SET payload = $2, confirm_hash = $3, confirm_expires_at = NOW() + INTERVAL '48 hours',
         confirmation_note = $4, joined_on = $5, account_holder = $6, iban = $7
     WHERE id = $1 AND confirmed_at IS NULL AND deleted_at IS NULL`,
    [
      id,
      sealed.payload,
      confirmHash,
      note || null,
      sealed.joinedOn,
      sealed.accountHolder,
      sealed.iban,
    ]
  );
  return result.rowCount > 0;
}

export async function updateMember(id, data) {
  const sealed = sealMember(data);
  if (!sealed) return false;
  const result = await query(
    `UPDATE members
     SET payload = $2, joined_on = $3, account_holder = $4, iban = $5
     WHERE id = $1`,
    [id, sealed.payload, sealed.joinedOn, sealed.accountHolder, sealed.iban]
  );
  return result.rowCount > 0;
}

export async function markMemberDeleted(id) {
  const result = await query(
    `UPDATE members SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  return result.rowCount > 0;
}

/** Permanently remove a draft that never confirmed — must not count as Austritt. */
export async function purgeUnconfirmedMember(id) {
  const result = await query(
    `DELETE FROM members
     WHERE id = $1 AND deleted_at IS NULL AND confirmed_at IS NULL`,
    [id]
  );
  return result.rowCount > 0;
}

export async function restoreMember(id) {
  const result = await query(
    `UPDATE members SET deleted_at = NULL WHERE id = $1 AND deleted_at IS NOT NULL`,
    [id]
  );
  return result.rowCount > 0;
}
