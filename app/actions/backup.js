'use server';

import { revalidatePath } from 'next/cache';
import { canManageBackup } from '../../lib/access';
import { blobConfigured } from '../../lib/backup-blob.mjs';
import { createBackupSnapshot, restoreBackupSnapshot } from '../../lib/backup-restore.mjs';
import { reportFailure } from '../../lib/failure';
import { boardActor } from './_shared';

/** @returns {Promise<{ ok: boolean, flash: string }>} */
export async function createBoardSnapshot() {
  const user = await boardActor();
  if (!canManageBackup(user)) return { ok: false, flash: 'recht' };
  if (!blobConfigured()) return { ok: false, flash: 'backup-blob' };
  try {
    await createBackupSnapshot({ user });
  } catch (error) {
    await reportFailure('backup snapshot', error);
    return { ok: false, flash: 'backup-fail' };
  }
  revalidatePath('/backup');
  return { ok: true, flash: 'backup-ok' };
}

/** @returns {Promise<{ ok: boolean, flash: string }>} */
export async function restoreBoardSnapshot(formData) {
  const user = await boardActor();
  if (!canManageBackup(user)) return { ok: false, flash: 'recht' };
  if (!blobConfigured()) return { ok: false, flash: 'backup-blob' };
  // Prefer FormData (serializable from the client). Plain string remains supported.
  const pathname = String(
    (typeof formData === 'string' ? formData : null) ??
      formData?.get?.('pathname') ??
      formData?.pathname ??
      ''
  ).trim();
  if (!pathname) return { ok: false, flash: 'backup-fail' };
  let result;
  try {
    result = await restoreBackupSnapshot({ pathname, user });
  } catch (error) {
    await reportFailure('backup restore', error);
    return { ok: false, flash: 'backup-fail' };
  }
  if (!result?.ok) return { ok: false, flash: 'backup-fail' };
  revalidatePath('/backup');
  return { ok: true, flash: 'backup-restored' };
}
