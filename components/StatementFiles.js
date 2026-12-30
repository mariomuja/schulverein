'use client';

import { addStatementFiles, removeStatementFile } from '../app/actions/ledger-files';
import StoredFiles from './StoredFiles';

export default function StatementFiles({ files, canChange = false }) {
  return (
    <StoredFiles
      files={files}
      canChange={canChange}
      addAction={addStatementFiles}
      removeAction={removeStatementFile}
      fields={[]}
      removeField="fileId"
      previewPath="/kontoauszug"
      addLabel="Kontoauszug hinzufügen"
      loupeHint="Zum Vergrößern mit der Maus über den Kontoauszug fahren."
      icon="bi-file-earmark-pdf"
    />
  );
}
