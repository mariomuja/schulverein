'use server';

import { revalidatePath } from 'next/cache';
import { canManageBackup } from '../../lib/access';
import { blobConfigured } from '../../lib/backup-blob.mjs';
import { createBackupSnapshot, restoreBackupSnapshot } from '../../lib/backup-restore.mjs';
import { redirectWithFlash } from '../../lib/board-flash';
import { reportFailure } from '../../lib/failure';
import { boardActor } from './_shared';

export async function createBoardSnapshot() {
  const user = await boardActor();
  if (!canManageBackup(user)) await redirectWithFlash('/backup', 'recht');
  if (!blobConfigured()) await redirectWithFlash('/backup', 'backup-blob');
  try {
    await createBackupSnapshot({ user });
    revalidatePath('/backup');
    await redirectWithFlash('/backup', 'backup-ok');
  } catch (error) {
    await reportFailure('backup snapshot', error);
    await redirectWithFlash('/backup', 'backup-fail');
  }
}

export async function restoreBoardSnapshot(formData) {
  const user = await boardActor();
  if (!canManageBackup(user)) await redirectWithFlash('/backup', 'recht');
  if (!blobConfigured()) await redirectWithFlash('/backup', 'backup-blob');
  const pathname = String(formData.get('pathname') ?? '').trim();
  const confirm = String(formData.get('confirm') ?? '').trim();
  try {
    const result = await restoreBackupSnapshot({ pathname, confirm, user });
    if (!result.ok) {
      await redirectWithFlash(
        '/backup',
        result.error === 'confirm' ? 'backup-confirm' : 'backup-fail'
      );
    }
    revalidatePath('/backup');
    await redirectWithFlash('/backup', 'backup-restored');
  } catch (error) {
    await reportFailure('backup restore', error);
    await redirectWithFlash('/backup', 'backup-fail');
  }
}
