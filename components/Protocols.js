"use client"

import { addProtocols, removeProtocol } from "../app/actions"
import StoredFiles from "./StoredFiles"

export default function Protocols({ files, canChange = false, sort = "asc" }) {
  return (
    <StoredFiles
      files={files}
      canChange={canChange}
      addAction={addProtocols}
      removeAction={removeProtocol}
      fields={[{ name: "sort", value: sort }]}
      removeField="fileId"
      previewPath="/protokoll"
      addLabel="Protokoll hinzufügen"
      loupeHint="Zum Vergrößern mit der Maus über das Protokoll fahren."
      icon="bi-journal-text"
    />
  )
}
