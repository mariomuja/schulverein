'use client';

import { addProtocols, removeProtocol, saveProtocolDate } from '../app/actions';
import StoredFiles from './StoredFiles';

export default function Protocols({
  files,
  canChange = false,
  canAdd = canChange,
  sort = 'asc',
  column = 'name',
}) {
  return (
    <StoredFiles
      files={files}
      canChange={canChange}
      canAdd={canAdd}
      addAction={addProtocols}
      removeAction={removeProtocol}
      fields={[
        { name: 'sort', value: sort },
        { name: 'spalte', value: column },
      ]}
      removeField="fileId"
      previewPath="/protokoll"
      addLabel="Protokoll hinzufügen"
      loupeHint="Zum Vergrößern mit der Maus über das Protokoll fahren."
      icon="bi-journal-text"
      dates={{ sort, column, action: saveProtocolDate }}
    />
  );
}
