"use client"

import { createContext, useEffect, useState } from "react"
import { loadMailbox } from "../app/emails/load.js"
import { mailboxTask } from "../lib/mailbox-task.js"

export const MailboxContext = createContext(null)

export default function MailboxProvider({ enabled = false, initial, children }) {
  const [snapshot, setSnapshot] = useState(initial ?? null)

  useEffect(() => {
    if (initial || !enabled) return undefined
    let active = true
    mailboxTask(loadMailbox).then((result) => {
      if (active) setSnapshot(result)
    })
    return () => {
      active = false
    }
  }, [enabled, initial])

  return <MailboxContext.Provider value={snapshot}>{children}</MailboxContext.Provider>
}
