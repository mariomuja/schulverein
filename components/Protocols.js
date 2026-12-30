'use client';

import { addProtocols, removeProtocol, saveProtocolDate } from '../app/actions/documents';
import StoredFiles from './StoredFiles';

export default function Protocols({
  files,
  canChange = false,
  canAdd = canChange,
  sort = 'asc',
  column = 'name',
  openId = 0,
}) {
  return (
    <StoredFiles
      files={files}
      canChange={canChange}
      canAdd={canAdd}
      openId={openId}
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
