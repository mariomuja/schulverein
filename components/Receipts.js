'use client';

import { addReceipts, removeReceipt } from '../app/actions';
import StoredFiles from './StoredFiles';

export default function Receipts({ application, user }) {
  const canWrite = Boolean(user.can_write);
  const locked = Boolean(application.sealed) && !Boolean(application.voting_closed);
  return (
    <StoredFiles
      files={application.files ?? []}
      canAdd={canWrite}
      canChange={canWrite && !locked}
      addAction={addReceipts}
      removeAction={removeReceipt}
      fields={[{ name: 'applicationId', value: application.id }]}
      removeField="fileId"
      previewPath="/beleg"
      addLabel="Beleg hinzufügen"
      loupeHint="Zum Vergrößern mit der Maus über den Beleg fahren."
    />
  );
}
