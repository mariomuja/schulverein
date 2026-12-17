'use server';

import { randomBytes } from 'crypto';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { requestOrigin } from '../../lib/account-links';
import { query, withTransaction } from '../../lib/db';
import { reportFailure } from '../../lib/failure';
import { givenName } from '../../lib/names';
import { appendLog } from '../../lib/seal';
import {
  boardAreasForRole,
  boardRoles,
  canAdministerUsers,
  roleLabelFromIds,
} from '../../lib/access';
import { validEmail } from '../../lib/patterns.mjs';
import { hashSecret } from '../../lib/secret';
import { redirectWithFlash } from '../../lib/board-flash';
import { usersHaveBackupAccessColumn } from '../../lib/user-columns.mjs';
import {
  boardActor,
  cleanName,
  postedAreas,
  applicationsChoice,
  applicationLabel,
  areaSentence,
  userId,
} from './_shared';

function cleanUserEmail(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 240);
}

export async function addUser(formData) {
  const user = await boardActor();
  if (!canAdministerUsers(user)) await redirectWithFlash('/', 'recht');

  const name = givenName(cleanName(formData.get('name')));
  const email = cleanUserEmail(formData.get('email'));
  const roleIds = [...new Set(formData.getAll('roles').map(String))].filter((id) =>
    boardRoles.some(([roleId]) => roleId === id)
  );
  const roleLabel = roleLabelFromIds(roleIds);
  const applicationsAccess = applicationsChoice(formData);
  const canWrite = applicationsAccess === 'write';
  const membersAccess = ['read', 'write'].includes(String(formData.get('membersAccess')))
    ? String(formData.get('membersAccess'))
    : 'none';
  const areas = postedAreas(formData, boardAreasForRole(roleLabel));
  if (name.length < 1 || name.length > 120 || roleIds.length === 0 || !areas) {
    await redirectWithFlash('/', 'benutzer');
  }
  if (email && !validEmail(email)) await redirectWithFlash('/', 'email');
  const isTreasurer = roleIds.includes('schatzmeister');

  const token = randomBytes(32).toString('base64url');
  let created;
  try {
    created = await withTransaction(async (q) => {
      const withBackup = await usersHaveBackupAccessColumn(q);
      const inserted = await q(
        withBackup
          ? `INSERT INTO users (
           name, role_label, can_write, members_access,
           documents_access, changes_access, mails_access, stats_access, emails_access,
           is_treasurer, sort_order, login_token, applications_access, ledger_access, backup_access,
           email
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
           (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM users),
           $11, $12, $13, $14, $15
         )
         RETURNING id`
          : `INSERT INTO users (
           name, role_label, can_write, members_access,
           documents_access, changes_access, mails_access, stats_access, emails_access,
           is_treasurer, sort_order, login_token, applications_access, ledger_access, email
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
           (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM users),
           $11, $12, $13, $14
         )
         RETURNING id`,
        withBackup
          ? [
              name,
              roleLabel,
              canWrite,
              membersAccess,
              areas.documentsAccess,
              areas.changesAccess,
              areas.mailsAccess,
              areas.statsAccess,
              areas.emailsAccess,
              isTreasurer,
              hashSecret(token),
              applicationsAccess,
              areas.ledgerAccess,
              areas.backupAccess,
              email || null,
            ]
          : [
              name,
              roleLabel,
              canWrite,
              membersAccess,
              areas.documentsAccess,
              areas.changesAccess,
              areas.mailsAccess,
              areas.statsAccess,
              areas.emailsAccess,
              isTreasurer,
              hashSecret(token),
              applicationsAccess,
              areas.ledgerAccess,
              email || null,
            ]
      );
      await appendLog(q, {
        user,
        action: 'benutzer_angelegt',
        detail: `${name}, ${roleLabel}, Förderanträge ${applicationLabel(applicationsAccess)}, Mitglieder ${membersAccess}, ${areaSentence(areas)}.`,
      });
      return inserted.rows[0];
    });
  } catch (error) {
    await reportFailure('benutzer anlegen', error);
    await redirectWithFlash('/', 'benutzer');
  }
  revalidatePath('/');
  return { id: created.id, name, loginUrl: `${await requestOrigin()}/${token}` };
}

export async function deactivateUserToken(formData) {
  const user = await boardActor();
  if (!canAdministerUsers(user)) await redirectWithFlash('/', 'recht');

  const id = userId(formData);
  if (!id) await redirectWithFlash('/', 'benutzer');
  const target = await query(`SELECT join_link FROM users WHERE id = $1`, [id]);
  if (!target.rows[0]) await redirectWithFlash('/', 'benutzer');
  if (target.rows[0].join_link) await redirectWithFlash('/', 'recht');

  const updated = await withTransaction(async (q) => {
    const result = await q(
      `UPDATE users
       SET login_token = NULL
       WHERE id = $1 AND login_token IS NOT NULL
       RETURNING name`,
      [id]
    );
    if (result.rowCount === 0) return result;
    await q(`DELETE FROM sessions WHERE user_id = $1`, [id]);
    await appendLog(q, {
      user,
      action: 'token_deaktiviert',
      detail: `Anmeldetoken für ${result.rows[0].name} deaktiviert.`,
    });
    return result;
  });
  if (updated.rowCount === 0) {
    const exists = await query(`SELECT id FROM users WHERE id = $1`, [id]);
    await redirectWithFlash('/', exists.rows[0] ? 'recht' : 'benutzer');
  }
  revalidatePath('/');
}

export async function renewUserToken(formData) {
  const actor = await boardActor();
  if (!actor) redirect('/');
  const id = userId(formData);
  if (!id) await redirectWithFlash('/', 'benutzer');
  if (!canAdministerUsers(actor) && id !== actor.id) await redirectWithFlash('/', 'recht');
  const target = await query(`SELECT join_link FROM users WHERE id = $1`, [id]);
  if (!target.rows[0]) await redirectWithFlash('/', 'benutzer');
  if (target.rows[0].join_link) await redirectWithFlash('/', 'recht');
  const user = actor;

  const token = randomBytes(32).toString('base64url');
  const sessionId = hashSecret((await cookies()).get('sv_session')?.value ?? '');
  const updated = await withTransaction(async (q) => {
    const result = await q(
      `UPDATE users
       SET login_token = $2
       WHERE id = $1
       RETURNING name, join_link`,
      [id, hashSecret(token)]
    );
    if (result.rowCount === 0) return result;
    await q(`DELETE FROM sessions WHERE user_id = $1 AND id IS DISTINCT FROM $2`, [id, sessionId]);
    await appendLog(q, {
      user,
      action: 'token_erneuert',
      detail: `Neues Anmeldetoken für ${result.rows[0].name} erstellt.`,
    });
    return result;
  });
  if (updated.rowCount === 0) {
    const exists = await query(`SELECT id FROM users WHERE id = $1`, [id]);
    await redirectWithFlash('/', exists.rows[0] ? 'recht' : 'benutzer');
  }
  revalidatePath('/');
  return {
    id,
    name: updated.rows[0].name,
    joinLink: updated.rows[0].join_link === true,
    loginUrl: `${await requestOrigin()}/${token}`,
  };
}

export async function removeUser(formData) {
  const user = await boardActor();
  if (!canAdministerUsers(user)) await redirectWithFlash('/', 'recht');

  const id = Number(formData.get('userId'));
  if (!Number.isInteger(id) || id <= 0) await redirectWithFlash('/', 'benutzer');

  const found = await query(
    `SELECT join_link, (
        EXISTS (SELECT 1 FROM votes WHERE user_id = $1)
        OR EXISTS (SELECT 1 FROM vote_record_ballots WHERE user_id = $1)
      ) AS has_voted
     FROM users
     WHERE id = $1`,
    [id]
  );
  if (!found.rows[0]) await redirectWithFlash('/', 'benutzer');
  if (found.rows[0].join_link) await redirectWithFlash('/', 'recht');
  if (found.rows[0].has_voted) await redirectWithFlash('/', 'stimme');

  try {
    await withTransaction(async (q) => {
      await q(`DELETE FROM sessions WHERE user_id = $1`, [id]);
      const result = await q(
        `DELETE FROM users
         WHERE id = $1
           AND join_link = FALSE
           AND NOT EXISTS (SELECT 1 FROM votes WHERE user_id = $1)
           AND NOT EXISTS (SELECT 1 FROM vote_record_ballots WHERE user_id = $1)
           AND NOT EXISTS (SELECT 1 FROM vote_records WHERE closed_by_user_id = $1)
         RETURNING name`,
        [id]
      );
      if (result.rowCount === 0) throw new Error('KEEP');
      await appendLog(q, {
        user,
        action: 'benutzer_entfernt',
        detail: `${result.rows[0].name} entfernt.`,
      });
      return result;
    });
  } catch (error) {
    if (error?.message === 'KEEP') await redirectWithFlash('/', 'stimme');
    await reportFailure('benutzer entfernen', error);
    await redirectWithFlash('/', 'benutzer');
  }
  revalidatePath('/');
}

export async function updateUserAccess(formData) {
  const user = await boardActor();
  if (!canAdministerUsers(user)) await redirectWithFlash('/', 'recht');
  const id = userId(formData);
  const applicationsAccess = applicationsChoice(formData);
  const applicationsWrite = applicationsAccess === 'write';
  const membersAccess = String(formData.get('membersAccess') ?? 'none');
  const areas = postedAreas(formData);
  if (!id || !['none', 'read', 'write'].includes(membersAccess) || !areas)
    await redirectWithFlash('/', 'benutzer');
  const target = await query(`SELECT join_link FROM users WHERE id = $1`, [id]);
  if (!target.rows[0] || target.rows[0].join_link) await redirectWithFlash('/', 'recht');
  let saved = false;
  try {
    saved = await withTransaction(async (q) => {
      const withBackup = await usersHaveBackupAccessColumn(q);
      const updated = await q(
        withBackup
          ? `UPDATE users
         SET can_write = $2, members_access = $3,
             documents_access = $4, changes_access = $5, mails_access = $6, stats_access = $7,
             emails_access = $8, applications_access = $9, ledger_access = $10, backup_access = $11
         WHERE id = $1
         RETURNING name`
          : `UPDATE users
         SET can_write = $2, members_access = $3,
             documents_access = $4, changes_access = $5, mails_access = $6, stats_access = $7,
             emails_access = $8, applications_access = $9, ledger_access = $10
         WHERE id = $1
         RETURNING name`,
        withBackup
          ? [
              id,
              applicationsWrite,
              membersAccess,
              areas.documentsAccess,
              areas.changesAccess,
              areas.mailsAccess,
              areas.statsAccess,
              areas.emailsAccess,
              applicationsAccess,
              areas.ledgerAccess,
              areas.backupAccess,
            ]
          : [
              id,
              applicationsWrite,
              membersAccess,
              areas.documentsAccess,
              areas.changesAccess,
              areas.mailsAccess,
              areas.statsAccess,
              areas.emailsAccess,
              applicationsAccess,
              areas.ledgerAccess,
            ]
      );
      if (!updated.rows[0]) return false;
      await q(
        `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
         VALUES ($1, $2, 'rechte', $3)`,
        [
          user.id,
          user.name,
          `${updated.rows[0].name}: Förderanträge ${applicationLabel(applicationsAccess)}, Mitglieder ${membersAccess}, ${areaSentence(areas)}.`,
        ]
      );
      return true;
    });
  } catch (error) {
    await reportFailure('rechte', error);
    await redirectWithFlash('/', 'benutzer');
  }
  if (!saved) await redirectWithFlash('/', 'benutzer');
  revalidatePath('/', 'layout');
}

export async function updateUserEmail(formData) {
  const user = await boardActor();
  if (!canAdministerUsers(user)) await redirectWithFlash('/', 'recht');
  const id = userId(formData);
  const email = cleanUserEmail(formData.get('email'));
  if (!id) await redirectWithFlash('/', 'benutzer');
  if (email && !validEmail(email)) await redirectWithFlash('/', 'email');
  const target = await query(`SELECT join_link, email FROM users WHERE id = $1`, [id]);
  if (!target.rows[0] || target.rows[0].join_link) await redirectWithFlash('/', 'recht');
  const previous = String(target.rows[0].email ?? '').trim();
  if (previous === email) {
    revalidatePath('/', 'layout');
    return { ok: true };
  }
  let saved = false;
  try {
    saved = await withTransaction(async (q) => {
      const updated = await q(
        `UPDATE users
         SET email = $2
         WHERE id = $1 AND join_link = FALSE
         RETURNING name`,
        [id, email || null]
      );
      if (!updated.rows[0]) return false;
      await appendLog(q, {
        user,
        action: 'benutzer_email',
        detail: email
          ? `E-Mail für ${updated.rows[0].name} gesetzt.`
          : `E-Mail für ${updated.rows[0].name} entfernt.`,
      });
      return true;
    });
  } catch (error) {
    await reportFailure('benutzer email', error);
    await redirectWithFlash('/', 'benutzer');
  }
  if (!saved) await redirectWithFlash('/', 'benutzer');
  revalidatePath('/', 'layout');
  return { ok: true };
}
