'use client';

import { addReceipts, removeReceipt } from '../app/actions';
import StoredFiles from './StoredFiles';

export default function Receipts({ application, user }) {
  return (
    <StoredFiles
      files={application.files ?? []}
      canChange={user.can_write && !application.sealed && !application.voting_closed}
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
