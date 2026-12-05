"use client"

import { useEffect, useRef, useState } from "react"
import { arrivedNames } from "../lib/chat-text"

export default function OnlineArrivalNotice() {
  const known = useRef(null)
  const hideTimer = useRef(null)
  const [lines, setLines] = useState([])

  useEffect(() => {
    let stopped = false

    async function look() {
      try {
        const response = await fetch("/api/chat", { cache: "no-store" })
        if (!response.ok) return
        const data = await response.json()
        if (stopped) return
        const result = arrivedNames(known.current, data?.online)
        known.current = result.known
        if (result.names.length === 0) return
        setLines(result.names.map((name) => `${name} ist jetzt online`))
        window.clearTimeout(hideTimer.current)
        hideTimer.current = window.setTimeout(() => setLines([]), 5000)
      } catch {
        // Der nächste Abruf versucht es erneut.
      }
    }

    look()
    const timer = window.setInterval(look, 5000)
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.clearTimeout(hideTimer.current)
    }
  }, [])

  if (lines.length === 0) return null

  return (
    <div className="alert alert-warning new-application-notice" role="status" data-notice="online">
      {lines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
  )
}
