"use client"

import { createContext, useEffect, useRef, useState } from "react"
import { loadMailbox } from "../app/emails/load.js"
import { mailboxTask, resetMailboxTask } from "../lib/mailbox-task.js"

export const MailboxContext = createContext(null)

export default function MailboxProvider({ enabled = false, initial, children }) {
  const [snapshot, setSnapshot] = useState(initial ?? null)
  const [pending, setPending] = useState(false)
  const alive = useRef(true)

  useEffect(() => () => {
    alive.current = false
  }, [])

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

  const reload = () => {
    setPending(true)
    resetMailboxTask()
    mailboxTask(loadMailbox).then((result) => {
      if (!alive.current) return
      setSnapshot(result)
      setPending(false)
    })
  }

  return (
    <MailboxContext.Provider value={{ snapshot, reload, pending }}>
      {children}
    </MailboxContext.Provider>
  )
}
