'use client';

import { addStatementFiles, removeStatementFile } from '../app/actions';
import StoredFiles from './StoredFiles';

export default function StatementFiles({ files }) {
  return (
    <StoredFiles
      files={files}
      canChange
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
