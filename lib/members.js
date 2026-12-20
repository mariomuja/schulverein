import { getJoinUser } from './auth';
import { lookupDigest, memberLookupKeys } from './blind-index';
import { query, withTransaction } from './db';
import { reportFailure } from './failure';
import { sepaIbanParts, validSepaIban } from './iban.mjs';
import { decryptMember, encryptMember } from './member-secret';
import { mandateReference } from './mandate.mjs';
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

/** Entfernt eine separat gespeicherte Mandatsreferenz; sie wird bei Verwendung abgeleitet. */
export function storedMemberData(data) {
  if (!data || typeof data !== 'object') return data;
  const copy = { ...data };
  delete copy.mandateId;
  return copy;
}

function withDerivedMandateId(data) {
  const stored = storedMemberData(data) ?? {};
  return { ...stored, mandateId: mandateReference(stored.memberNumber) };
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
      ...storedMemberData(data),
      accountHolder: duty.accountHolder,
      joinedOn: duty.joinedOn || '',
      iban: duty.iban,
    }),
  };
}

function numericNumber(value) {
  const number = Number(String(value ?? '').trim());
  return Number.isInteger(number) && number > 0 ? number : 0;
}

function payloadNumber(payload) {
  try {
    return numericNumber(decryptMember(payload).memberNumber);
  } catch (error) {
    void reportFailure('mitglied nummer', error);
    return 0;
  }
}

function chooseNumber(taken, wanted) {
  if (wanted && !taken.has(wanted)) return wanted;
  return taken.size === 0 ? 1 : Math.max(...taken) + 1;
}

export async function claimMemberNumber(q, number, { memberId = null, requestId = null } = {}) {
  const value = numericNumber(number);
  if (!value || (memberId == null && requestId == null)) return false;
  await q(`SELECT pg_advisory_xact_lock(840221)`);
  if (memberId != null) {
    await q(`DELETE FROM member_numbers WHERE member_id = $1 AND number <> $2`, [memberId, value]);
    const inserted = await q(
      `INSERT INTO member_numbers (number, member_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING
       RETURNING number`,
      [value, memberId]
    );
    return holdClaimedNumber(q, inserted, value, { memberId });
  }
  await q(`DELETE FROM member_numbers WHERE request_id = $1 AND number <> $2`, [requestId, value]);
  const inserted = await q(
    `INSERT INTO member_numbers (number, request_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING
     RETURNING number`,
    [value, requestId]
  );
  return holdClaimedNumber(q, inserted, value, { requestId });
}

async function holdClaimedNumber(q, inserted, value, { memberId = null, requestId = null }) {
  if (inserted.rows.length > 0) return true;
  const owner = await q(`SELECT member_id, request_id FROM member_numbers WHERE number = $1`, [
    value,
  ]);
  const row = owner.rows[0];
  const sameMember = memberId != null && Number(row?.member_id) === Number(memberId);
  const sameRequest = requestId != null && Number(row?.request_id) === Number(requestId);
  if (sameMember || sameRequest) return true;
  const error = new Error('mitgliedsnummer belegt');
  error.code = 'nummer';
  throw error;
}

export async function replaceMemberLookup(q, memberId, data) {
  if (memberId == null) return;
  await q(`DELETE FROM member_lookup WHERE member_id = $1`, [memberId]);
  for (const key of memberLookupKeys(data)) {
    await q(
      `INSERT INTO member_lookup (member_id, kind, digest) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [memberId, key.kind, key.digest]
    );
  }
}

async function payloadNumberRows(q) {
  const members = await q(`SELECT id, payload FROM members`);
  const pending = await q(`SELECT id, payload FROM join_requests WHERE expires_at > NOW()`);
  return { members: members.rows, requests: pending.rows };
}

function takePayloadNumbers(rows, exceptId, taken) {
  for (const row of rows) {
    if (exceptId != null && Number(row.id) === Number(exceptId)) continue;
    const number = payloadNumber(row.payload);
    if (number) taken.add(number);
  }
}

async function assignMemberNumber(q, data, exceptId, exceptRequestId) {
  await q(`SELECT pg_advisory_xact_lock(840221)`);
  const claimed = await q(`SELECT number, member_id, request_id FROM member_numbers`);
  const payloadShaped = claimed.rows.some((row) => row.payload != null);
  const taken = new Set();
  if (!payloadShaped && claimed.rows.some((row) => row.number != null)) {
    for (const row of claimed.rows) {
      const ownMember = exceptId != null && Number(row.member_id) === Number(exceptId);
      const ownRequest =
        exceptRequestId != null && Number(row.request_id) === Number(exceptRequestId);
      if (ownMember || ownRequest) continue;
      const number = numericNumber(row.number);
      if (number) taken.add(number);
    }
  } else {
    const scanned = await payloadNumberRows(q);
    if (!payloadShaped) {
      for (const row of scanned.members) {
        const number = payloadNumber(row.payload);
        if (!number) continue;
        const inserted = await q(
          `INSERT INTO member_numbers (number, member_id) VALUES ($1, $2)
           ON CONFLICT DO NOTHING
           RETURNING number`,
          [number, row.id]
        );
        if (!inserted.rows.length) taken.add(number);
        await replaceMemberLookup(q, row.id, decryptOrEmpty(row.payload));
      }
      for (const row of scanned.requests) {
        const number = payloadNumber(row.payload);
        if (!number) continue;
        const inserted = await q(
          `INSERT INTO member_numbers (number, request_id) VALUES ($1, $2)
           ON CONFLICT DO NOTHING
           RETURNING number`,
          [number, row.id]
        );
        if (!inserted.rows.length) taken.add(number);
      }
    }
    takePayloadNumbers(scanned.members, exceptId, taken);
    takePayloadNumbers(scanned.requests, exceptRequestId, taken);
  }
  const number = chooseNumber(taken, numericNumber(data.memberNumber));
  if (exceptId != null || exceptRequestId != null) {
    await claimMemberNumber(q, number, { memberId: exceptId, requestId: exceptRequestId });
  }
  return { ...data, memberNumber: String(number) };
}

function decryptOrEmpty(payload) {
  try {
    return decryptMember(payload);
  } catch (error) {
    void reportFailure('mitglied nummer', error);
    return {};
  }
}

export async function ensureMemberNumber(data, q = null, exceptId = null, exceptRequestId = null) {
  if (q) return assignMemberNumber(q, data, exceptId, exceptRequestId);
  return withTransaction((tx) => assignMemberNumber(tx, data, exceptId, exceptRequestId));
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
    mandateId: mandateReference(data.memberNumber),
    bankName: data.bankName ?? '',
    accountHolder: data.accountHolder ?? '',
    bicStored: Boolean(data.bic),
    ibanStored: Boolean(data.iban),
    mandateProof: Boolean(
      String(data.mandateAcceptedAt ?? '').trim() && String(data.mandateText ?? '').trim()
    ),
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
      const data = withDerivedMandateId(decryptMember(row.payload));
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

export async function memberNameExists(givenName, familyName, exceptId = null, q = null) {
  const digest = lookupDigest('name', { givenName, familyName });
  if (!digest) return false;
  return indexedExists(
    'name',
    digest,
    false,
    exceptId,
    (rows) => {
      const given = foldMemberName(givenName);
      const family = foldMemberName(familyName);
      for (const row of rows) {
        if (exceptId != null && Number(row.id) === Number(exceptId)) continue;
        try {
          const data = decryptMember(row.payload);
          if (
            foldMemberName(data.givenName) === given &&
            foldMemberName(data.familyName) === family
          ) {
            return true;
          }
        } catch (error) {
          void reportFailure(`mitglied ${row.id}`, error);
        }
      }
      return false;
    },
    q ?? query
  );
}

function existsSql(confirmedOnly) {
  const confirmed = confirmedOnly ? ' AND m.confirmed_at IS NOT NULL' : '';
  return `SELECT l.member_id
    FROM members m
    JOIN member_lookup l ON l.member_id = m.id AND l.kind = $1 AND l.digest = $2
    WHERE m.deleted_at IS NULL${confirmed}
      AND ($3::int IS NULL OR m.id <> $3)
    LIMIT 1`;
}

async function backfillLookups(run) {
  const { rows } = await run(`SELECT id, payload FROM members WHERE deleted_at IS NULL`);
  for (const row of rows) {
    if (row.payload == null) continue;
    try {
      await replaceMemberLookup(run, row.id, decryptMember(row.payload));
    } catch (error) {
      void reportFailure('mitglied index', error);
    }
  }
  await run(`UPDATE settings SET member_lookup_ready = TRUE WHERE id = 1`);
}

async function lookupNeedsBackfill(run) {
  const { rows } = await run(`SELECT member_lookup_ready FROM settings WHERE id = 1`);
  if (rows.some((row) => row.payload != null)) return false;
  return rows[0]?.member_lookup_ready !== true;
}

async function indexedExists(kind, digest, confirmedOnly, exceptId, legacy, run = query) {
  const params = [kind, digest, exceptId];
  const { rows } = await run(existsSql(confirmedOnly), params);
  if (rows.some((row) => Object.hasOwn(row, 'payload'))) return legacy(rows);
  if (rows.length > 0) return true;
  if (await lookupNeedsBackfill(run)) {
    await backfillLookups(run);
    const again = await run(existsSql(confirmedOnly), params);
    if (again.rows.some((row) => Object.hasOwn(row, 'payload'))) return legacy(again.rows);
    return again.rows.length > 0;
  }
  return false;
}

export async function memberEmailExists(email, { confirmedOnly = false, q = null } = {}) {
  const digest = lookupDigest('email', email);
  if (!digest) return false;
  return indexedExists(
    'email',
    digest,
    confirmedOnly,
    null,
    (rows) => {
      const wanted = foldMemberName(email);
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
    },
    q ?? query
  );
}

export async function memberIbanExists(iban, { confirmedOnly = false, q = null } = {}) {
  const digest = lookupDigest('iban', iban);
  if (!digest) return false;
  return indexedExists(
    'iban',
    digest,
    confirmedOnly,
    null,
    (rows) => {
      const wanted = cleanIban(iban);
      for (const row of rows) {
        try {
          const data = decryptMember(row.payload);
          if (cleanIban(data.iban) === wanted) return true;
        } catch (error) {
          void reportFailure('mitglied iban', error);
        }
      }
      return false;
    },
    q ?? query
  );
}

export async function memberHolderExists(accountHolder, { confirmedOnly = false, q = null } = {}) {
  const digest = lookupDigest('holder', accountHolder);
  if (!digest) return false;
  return indexedExists(
    'holder',
    digest,
    confirmedOnly,
    null,
    (rows) => {
      const wanted = foldMemberName(accountHolder);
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
    },
    q ?? query
  );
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
      const data = withDerivedMandateId(decryptMember(row.payload));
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
    return withStatus(rows[0], {
      id: rows[0].id,
      ...withDerivedMandateId(decryptMember(rows[0].payload)),
    });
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
  const write = async (q) => {
    const numbered = await ensureMemberNumber(data, q);
    const sealed = sealMember(numbered);
    if (!sealed) return null;
    const draft = Boolean(options.draft);
    const result = await q(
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
    const id = result.rows[0].id;
    await replaceMemberLookup(q, id, numbered);
    await claimMemberNumber(q, numbered.memberNumber, { memberId: id });
    data.memberNumber = numbered.memberNumber;
    return id;
  };
  if (options.q) return write(options.q);
  return withTransaction(write);
}

export async function replaceDraftConfirmation(id, data, confirmHash, note, q = query) {
  const sealed = sealMember(data);
  if (!sealed) return false;
  const result = await q(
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
  if (result.rowCount > 0) {
    await replaceMemberLookup(q, id, data);
    await claimMemberNumber(q, data.memberNumber, { memberId: id });
  }
  return result.rowCount > 0;
}

export async function updateMember(id, data) {
  const sealed = sealMember(data);
  if (!sealed) return false;
  return withTransaction(async (q) => {
    const result = await q(
      `UPDATE members
       SET payload = $2, joined_on = $3, account_holder = $4, iban = $5
       WHERE id = $1`,
      [id, sealed.payload, sealed.joinedOn, sealed.accountHolder, sealed.iban]
    );
    if (result.rowCount > 0) {
      await replaceMemberLookup(q, id, data);
      await claimMemberNumber(q, data.memberNumber, { memberId: id });
    }
    return result.rowCount > 0;
  });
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
