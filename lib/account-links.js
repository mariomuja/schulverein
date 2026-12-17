import { cache } from 'react';
import { headers } from 'next/headers';
import { applicationsLevel, areaLevel } from './access';
import { loadAccounts } from './board';

const fallbackOrigin = 'https://schulverein.vercel.app';
const defaultHostnames = new Set(['schulverein.vercel.app', 'localhost']);

function hostnameOf(host) {
  return String(host ?? '')
    .split(':')[0]
    .toLowerCase();
}

function isAllowedHost(host) {
  const hostname = hostnameOf(host);
  if (!hostname) return false;
  const extra = String(process.env.APP_HOSTNAMES ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return defaultHostnames.has(hostname) || extra.includes(hostname);
}

export async function requestOrigin() {
  const configured = String(process.env.APP_URL ?? '').trim();
  if (configured) return configured.replace(/\/+$/, '');

  const headerStore = await headers();
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host');
  if (!isAllowedHost(host)) return fallbackOrigin;

  const proto =
    headerStore.get('x-forwarded-proto') ?? (hostnameOf(host) === 'localhost' ? 'http' : 'https');
  return `${proto}://${host}`;
}

function shownArea(account, field) {
  const level = areaLevel(account, field);
  if (level === 'none') return 'none';
  if (level === 'write') return 'write';
  return 'read';
}

export const accountLinks = cache(async function accountLinks() {
  const accounts = await loadAccounts();
  return accounts
    .filter((account) => account.join_link !== true)
    .map((account) => ({
      id: account.id,
      name: account.name,
      email: String(account.email ?? '').trim(),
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
      backupAccess: shownArea(account, 'backup_access'),
      hasVoted: account.has_voted,
      tokenActive: account.token_active,
      joinLink: account.join_link === true,
    }));
});
