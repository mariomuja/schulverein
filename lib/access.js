// @ts-check

/**
 * @typedef {'none' | 'read' | 'write'} AccessLevel
 * @typedef {'documents_access' | 'changes_access' | 'mails_access' | 'emails_access' | 'stats_access' | 'ledger_access' | 'backup_access'} AreaField
 * @typedef {{
 *   join_link?: boolean,
 *   members_access?: string,
 *   role_label?: string,
 *   is_treasurer?: boolean,
 *   applications_access?: string,
 *   can_write?: boolean,
 *   documents_access?: string,
 *   changes_access?: string,
 *   mails_access?: string,
 *   emails_access?: string,
 *   stats_access?: string,
 *   ledger_access?: string,
 *   backup_access?: string,
 * }} BoardUser
 */

/**
 * @param {BoardUser | null | undefined} user
 * @returns {AccessLevel}
 */
function membersAccess(user) {
  if (!user || user.join_link === true) return 'none';
  const access = String(user.members_access ?? '');
  if (access === 'read' || access === 'write') return access;
  return 'none';
}

/** @param {BoardUser | null | undefined} user */
export function canEditMembers(user) {
  return membersAccess(user) === 'write';
}

/** @param {BoardUser | null | undefined} user */
export function canReadMembers(user) {
  const access = membersAccess(user);
  return access === 'read' || access === 'write';
}

/** @param {BoardUser | string | null | undefined} userOrLabel */
export function isChairRole(userOrLabel) {
  if (userOrLabel && typeof userOrLabel === 'object') {
    if (userOrLabel.join_link === true) return false;
    return String(userOrLabel.role_label ?? '')
      .trim()
      .toLocaleLowerCase('de')
      .includes('vorsitz');
  }
  return String(userOrLabel ?? '')
    .trim()
    .toLocaleLowerCase('de')
    .includes('vorsitz');
}

/** @param {BoardUser | null | undefined} user */
export function canManageApplications(user) {
  return applicationsLevel(user) === 'write';
}

/** @param {BoardUser | null | undefined} user */
export function isTreasurer(user) {
  if (!user || user.join_link === true) return false;
  if (user.is_treasurer === true) return true;
  return String(user.role_label ?? '')
    .trim()
    .toLocaleLowerCase('de')
    .includes('schatzmeister');
}

/** @param {BoardUser | null | undefined} user */
export function canCloseVoting(user) {
  return isTreasurer(user);
}

/** @param {BoardUser | null | undefined} user */
function canHandleMemberBank(user) {
  if (!canReadMembers(user)) return false;
  return canEditMembers(user) || isTreasurer(user);
}

export const boardAreas = [
  ['documentsAccess', 'documents_access', 'Dokumente'],
  ['changesAccess', 'changes_access', 'Änderungen'],
  ['mailsAccess', 'mails_access', 'Vorlagen'],
  ['emailsAccess', 'emails_access', 'eMails'],
  ['statsAccess', 'stats_access', 'Statistik'],
  ['ledgerAccess', 'ledger_access', 'Einnahmen & Ausgaben'],
  ['backupAccess', 'backup_access', 'Backup & Restore'],
];

export const boardRoles = [
  ['vorsitz', 'Vorsitzende(r)'],
  ['stellvertretung', 'stellvertretende(r) Vorsitzende(r)'],
  ['schatzmeister', 'Schatzmeister'],
  ['beisitz', 'Beisitzer im Vorstand'],
  ['kassenpruefung', 'Kassenprüfung'],
  ['mitglieder', 'Mitgliederverwaltung'],
];

const boardRoleIds = new Set(boardRoles.map(([id]) => id));

/** @param {Iterable<unknown> | null | undefined} ids */
export function roleLabelFromIds(ids) {
  const chosen = new Set();
  for (const id of ids ?? []) {
    const key = String(id);
    if (boardRoleIds.has(key)) chosen.add(key);
  }
  return boardRoles
    .filter(([id]) => chosen.has(id))
    .map(([, label]) => label)
    .join(', ');
}

/** @param {BoardUser | string | null | undefined} roleLabel */
export function boardAreasForRole(roleLabel) {
  const access = isChairRole(roleLabel) ? 'write' : 'read';
  return {
    documentsAccess: access,
    changesAccess: 'read',
    mailsAccess: access,
    emailsAccess: 'read',
    statsAccess: 'read',
    ledgerAccess: 'read',
    // Snapshot/Restore: alle Vorstandsrollen starten mit Schreibrecht.
    backupAccess: 'write',
  };
}

/** @param {unknown} value @returns {AccessLevel | ''} */
export function chosenArea(value) {
  if (value == null || value === '') return 'read';
  const text = String(value);
  if (text === 'read' || text === 'write' || text === 'none') return text;
  return '';
}

const readOrNone = new Set(['changes_access', 'stats_access', 'emails_access', 'ledger_access']);

/**
 * @param {BoardUser | null | undefined} user
 * @param {AreaField} field
 * @returns {AccessLevel}
 */
export function areaLevel(user, field) {
  if (!user || user.join_link === true) return 'none';
  const stored = user[field];
  if (readOrNone.has(field)) return stored === 'none' ? 'none' : 'read';
  if (stored === 'none') return 'none';
  if (stored == null || stored === '') {
    if (field === 'backup_access') return 'write';
    return isChairRole(user) ? 'write' : 'read';
  }
  return stored === 'write' ? 'write' : 'read';
}

/**
 * @param {BoardUser | null | undefined} user
 * @returns {AccessLevel}
 */
export function applicationsLevel(user) {
  if (!user || user.join_link === true) return 'none';
  const stored = user.applications_access;
  if (stored === 'none' || stored === 'read' || stored === 'write') return stored;
  return user.can_write ? 'write' : 'read';
}

/** @param {BoardUser | null | undefined} user */
export function canReadApplications(user) {
  return applicationsLevel(user) !== 'none';
}

/** @param {BoardUser | null | undefined} user */
export function openBoardPath(user) {
  if (canReadApplications(user)) return '/';
  if (canReadMembers(user)) return '/mitglieder';
  if (canReadDocuments(user)) return '/dokumente';
  if (canReadChanges(user)) return '/aenderungen';
  if (canReadMails(user)) return '/vorlagen';
  if (canReadSentMails(user)) return '/emails';
  if (canReadStats(user)) return '/statistik';
  if (canReadLedger(user)) return '/einnahmen';
  if (canReadBackup(user)) return '/backup';
  return '';
}

/** @param {BoardUser | null | undefined} user */
export function canAdministerUsers(user) {
  return isChairRole(user);
}

/** @param {BoardUser | null | undefined} user */
export function canReadBackup(user) {
  return areaLevel(user, 'backup_access') !== 'none';
}

/** @param {BoardUser | null | undefined} user */
export function canManageBackup(user) {
  return areaLevel(user, 'backup_access') === 'write';
}

/** @param {BoardUser | null | undefined} user */
export function canInviteAssembly(user) {
  return isChairRole(user);
}

/** @param {BoardUser | null | undefined} user */
export function canReadDocuments(user) {
  return areaLevel(user, 'documents_access') !== 'none';
}

/** @param {BoardUser | null | undefined} user */
export function canWriteDocuments(user) {
  return areaLevel(user, 'documents_access') === 'write';
}

/** @param {BoardUser | null | undefined} user */
export function canReadChanges(user) {
  return areaLevel(user, 'changes_access') !== 'none';
}

/** @param {BoardUser | null | undefined} user */
export function canWriteChanges(user) {
  return areaLevel(user, 'changes_access') === 'write';
}

/** @param {BoardUser | null | undefined} user */
export function canReadMails(user) {
  return areaLevel(user, 'mails_access') !== 'none';
}

/** @param {BoardUser | null | undefined} user */
export function canReadSentMails(user) {
  return areaLevel(user, 'emails_access') !== 'none';
}

/** @param {BoardUser | null | undefined} user */
export function canWriteMails(user) {
  return areaLevel(user, 'mails_access') === 'write';
}

/** @param {BoardUser | null | undefined} user */
export function canReadStats(user) {
  return areaLevel(user, 'stats_access') !== 'none';
}

/** @param {BoardUser | null | undefined} user */
export function canReadLedger(user) {
  return areaLevel(user, 'ledger_access') !== 'none';
}

/** @param {BoardUser | null | undefined} user */
export function canWriteLedger(user) {
  return canReadLedger(user) && isTreasurer(user);
}

/** @param {BoardUser | null | undefined} user */
export function canSendMemberMail(user) {
  return canHandleMemberBank(user);
}

/** @param {BoardUser | null | undefined} user */
export function canExportSepa(user) {
  return canHandleMemberBank(user);
}

/** @param {BoardUser | null | undefined} user */
export function canModerateChat(user) {
  return isChairRole(user);
}

/** @param {BoardUser | null | undefined} user */
export function canWriteStats(user) {
  return areaLevel(user, 'stats_access') === 'write';
}

/** @param {BoardUser | null | undefined} user */
export function canWriteProtocols(user) {
  return canWriteDocuments(user);
}

/** @param {BoardUser | null | undefined} user */
export function isMembersAdmin(user) {
  if (!user || user.join_link === true) return false;
  const role = String(user.role_label ?? '')
    .trim()
    .toLocaleLowerCase('de');
  return role.includes('mitgliederverwaltung');
}

/** @param {BoardUser | null | undefined} user */
export function isJoinAccount(user) {
  return user?.join_link === true;
}
