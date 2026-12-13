function membersAccess(user) {
  if (!user || user.join_link === true) return 'none';
  const access = String(user.members_access ?? '');
  return access === 'read' || access === 'write' ? access : 'none';
}

export function canEditMembers(user) {
  return membersAccess(user) === 'write';
}

export function canReadMembers(user) {
  const access = membersAccess(user);
  return access === 'read' || access === 'write';
}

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

export function canManageApplications(user) {
  if (!user || user.join_link === true) return false;
  if (user.is_treasurer === true) return true;
  const role = String(user.role_label ?? '')
    .trim()
    .toLocaleLowerCase('de');
  return role.includes('vorsitz') || role.includes('schatzmeister');
}

export function canCloseVoting(user) {
  if (!user || user.join_link === true) return false;
  if (user.is_treasurer === true) return true;
  return String(user.role_label ?? '')
    .trim()
    .toLocaleLowerCase('de')
    .includes('schatzmeister');
}

export const boardAreas = [
  ['documentsAccess', 'documents_access', 'Dokumente'],
  ['changesAccess', 'changes_access', 'Änderungen'],
  ['mailsAccess', 'mails_access', 'Vorlagen'],
  ['emailsAccess', 'emails_access', 'eMails'],
  ['statsAccess', 'stats_access', 'Statistik'],
  ['ledgerAccess', 'ledger_access', 'Einnahmen & Ausgaben'],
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

export function boardAreasForRole(roleLabel) {
  const access = isChairRole(roleLabel) ? 'write' : 'read';
  return {
    documentsAccess: access,
    changesAccess: 'read',
    mailsAccess: access,
    emailsAccess: 'read',
    statsAccess: 'read',
    ledgerAccess: 'read',
  };
}

export function chosenArea(value) {
  if (value == null || value === '') return 'read';
  const text = String(value);
  if (text === 'read' || text === 'write' || text === 'none') return text;
  return '';
}

const readOrNone = new Set(['changes_access', 'stats_access', 'emails_access', 'ledger_access']);

export function areaLevel(user, field) {
  if (!user || user.join_link === true) return 'none';
  const stored = user[field];
  if (readOrNone.has(field)) return stored === 'none' ? 'none' : 'read';
  if (stored === 'none') return 'none';
  if (stored == null || stored === '') return isChairRole(user) ? 'write' : 'read';
  return stored === 'write' ? 'write' : 'read';
}

export function applicationsLevel(user) {
  if (!user || user.join_link === true) return 'none';
  const stored = user.applications_access;
  if (stored === 'none' || stored === 'read' || stored === 'write') return stored;
  return user.can_write ? 'write' : 'read';
}

export function canReadApplications(user) {
  return applicationsLevel(user) !== 'none';
}

export function openBoardPath(user) {
  if (canReadApplications(user)) return '/';
  if (canReadMembers(user)) return '/mitglieder';
  if (canReadDocuments(user)) return '/dokumente';
  if (canReadChanges(user)) return '/aenderungen';
  if (canReadMails(user)) return '/vorlagen';
  if (canReadSentMails(user)) return '/emails';
  if (canReadStats(user)) return '/statistik';
  if (canReadLedger(user)) return '/einnahmen';
  return '';
}

export function canAdministerUsers(user) {
  return isChairRole(user);
}

export function canInviteAssembly(user) {
  return isChairRole(user);
}

export function canReadDocuments(user) {
  return areaLevel(user, 'documents_access') !== 'none';
}

export function canWriteDocuments(user) {
  return areaLevel(user, 'documents_access') === 'write';
}

export function canReadChanges(user) {
  return areaLevel(user, 'changes_access') !== 'none';
}

export function canWriteChanges(user) {
  return areaLevel(user, 'changes_access') === 'write';
}

export function canReadMails(user) {
  return areaLevel(user, 'mails_access') !== 'none';
}

export function canReadSentMails(user) {
  return areaLevel(user, 'emails_access') !== 'none';
}

export function canWriteMails(user) {
  return areaLevel(user, 'mails_access') === 'write';
}

export function canReadStats(user) {
  return areaLevel(user, 'stats_access') !== 'none';
}

export function canReadLedger(user) {
  return areaLevel(user, 'ledger_access') !== 'none';
}

export function canWriteStats(user) {
  return areaLevel(user, 'stats_access') === 'write';
}

export function canWriteProtocols(user) {
  return canWriteDocuments(user);
}

export function isMembersAdmin(user) {
  if (!user || user.join_link === true) return false;
  const role = String(user.role_label ?? '')
    .trim()
    .toLocaleLowerCase('de');
  return role.includes('mitgliederverwaltung');
}

export function isJoinAccount(user) {
  return user?.join_link === true;
}
