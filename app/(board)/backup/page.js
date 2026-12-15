import { redirect } from 'next/navigation';
import BackupRestorePanel from '../../../components/BackupRestorePanel';
import { canManageBackup, canReadBackup } from '../../../lib/access';
import { blobConfigured, blobConfigStatus } from '../../../lib/backup-blob.mjs';
import { backupZipPasswordConfigured, listBackupSnapshots } from '../../../lib/backup-restore.mjs';
import { boardUser } from '../../../lib/auth';
import { reportFailure } from '../../../lib/failure';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const metadata = {
  title: 'Backup & Restore · Schulverein Gymnasium Heidberg',
};

export default async function BackupPage() {
  const user = await boardUser();
  if (!user || !canReadBackup(user)) redirect('/');

  let snapshots = [];
  const ready = blobConfigured();
  const blobStatus = blobConfigStatus();
  if (ready) {
    try {
      snapshots = await listBackupSnapshots();
    } catch (error) {
      await reportFailure('backup list', error);
      snapshots = [];
    }
  }

  return (
    <BackupRestorePanel
      snapshots={snapshots}
      blobReady={ready}
      blobStatus={blobStatus}
      zipPasswordReady={backupZipPasswordConfigured()}
      canWrite={canManageBackup(user)}
    />
  );
}
