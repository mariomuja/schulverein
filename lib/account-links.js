import { headers } from 'next/headers';
import { applicationsLevel, areaLevel } from './access';
import { loadAccounts } from './board';

export async function requestOrigin() {
  const headerStore = await headers();
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host');
  const proto =
    headerStore.get('x-forwarded-proto') ?? (host?.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

function shownArea(account, field) {
  const level = areaLevel(account, field);
  if (level === 'none') return 'none';
  if (level === 'write') return 'write';
  return 'read';
}

export async function accountLinks() {
  const accounts = await loadAccounts();
  return accounts
    .filter((account) => account.join_link !== true)
    .map((account) => ({
      id: account.id,
      name: account.name,
      roleLabel: account.role_label,
      canWrite: applicationsLevel(account) === 'write',
      applicationsAccess: applicationsLevel(account),
      membersAccess:
        account.members_access === 'read' || account.members_access === 'write'
          ? account.members_access
          : 'none',
      documentsAccess: shownArea(account, 'documents_access'),
      changesAccess: areaLevel(account, 'changes_access') === 'none' ? 'none' : 'read',
      mailsAccess: shownArea(account, 'mails_access'),
      emailsAccess: areaLevel(account, 'emails_access') === 'none' ? 'none' : 'read',
      statsAccess: areaLevel(account, 'stats_access') === 'none' ? 'none' : 'read',
      ledgerAccess: areaLevel(account, 'ledger_access') === 'none' ? 'none' : 'read',
      hasVoted: account.has_voted,
      tokenActive: account.token_active,
      joinLink: account.join_link === true,
    }));
}
