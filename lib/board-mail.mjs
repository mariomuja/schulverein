import { query } from './db.js';
import { validEmail } from './patterns.mjs';
import { usersHaveEmailColumn } from './user-columns.mjs';

/**
 * Named board roles → substrings matched against `users.role_label` (de, lowercased).
 * Code targets these keys; runtime resolves emails of users whose label matches.
 */
export const boardRoleMatchers = {
  vorsitz: ['vorsitz'],
  stellvertretung: ['stellvertret'],
  schatzmeister: ['schatzmeister'],
  beisitz: ['beisitz'],
  kassenpruefung: ['kassenpr'],
  mitglieder: ['mitglieder'],
};

/** Förderantrag voters / antrag mail recipients. */
export const applicationVoterRoleKeys = ['vorsitz', 'stellvertretung', 'beisitz'];

/** Board notifications (neues Mitglied, Beitrittsfehler, …). */
export const boardNotifyRoleKeys = Object.keys(boardRoleMatchers);

/**
 * @param {unknown} roleLabel
 * @param {Iterable<string>} roleKeys
 */
export function roleLabelMatchesKeys(roleLabel, roleKeys) {
  const role = String(roleLabel ?? '')
    .trim()
    .toLocaleLowerCase('de');
  if (!role) return false;
  for (const key of roleKeys ?? []) {
    const needles = boardRoleMatchers[key];
    if (!needles) continue;
    if (needles.some((needle) => role.includes(needle))) return true;
  }
  return false;
}

/**
 * Emails of Benutzerverwaltung users assigned any of the named roles.
 * Ordered by sort_order; duplicates dropped. No hard-coded addresses.
 *
 * @param {Iterable<string>} roleKeys
 */
export async function emailsForBoardRoles(roleKeys) {
  const keys = [...(roleKeys ?? [])];
  if (keys.length === 0) return [];
  if (!(await usersHaveEmailColumn())) return [];
  const { rows } = await query(
    `SELECT email, role_label
     FROM users
     WHERE join_link = FALSE
       AND email IS NOT NULL
       AND btrim(email) <> ''
     ORDER BY sort_order, id`
  );
  const seen = new Set();
  const addresses = [];
  for (const row of rows) {
    if (!roleLabelMatchesKeys(row.role_label, keys)) continue;
    const address = String(row.email ?? '')
      .replace(/[\r\n]+/g, ' ')
      .trim();
    if (!validEmail(address)) continue;
    const key = address.toLocaleLowerCase('de');
    if (seen.has(key)) continue;
    seen.add(key);
    addresses.push(address);
  }
  return addresses;
}
