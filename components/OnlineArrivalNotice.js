"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { arrivedNames, freshChatNotices } from "../lib/chat-text"

export default function OnlineArrivalNotice() {
  const known = useRef(null)
  const knownMessages = useRef(null)
  const hideTimer = useRef(null)
  const messageTimer = useRef(null)
  const [lines, setLines] = useState([])
  const [messageLines, setMessageLines] = useState([])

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
        if (result.names.length > 0) {
          setLines(result.names.map((name) => `${name} ist jetzt online`))
          window.clearTimeout(hideTimer.current)
          hideTimer.current = window.setTimeout(() => setLines([]), 5000)
        }
        const fresh = freshChatNotices(knownMessages.current, data?.messages, data?.selfId)
        knownMessages.current = fresh.known
        if (fresh.lines.length === 0) return
        setMessageLines(fresh.lines)
        window.clearTimeout(messageTimer.current)
        messageTimer.current = window.setTimeout(() => setMessageLines([]), 5000)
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
      window.clearTimeout(messageTimer.current)
    }
  }, [])

  if (lines.length === 0 && messageLines.length === 0) return null

  return (
    <>
      {lines.length > 0 ? (
        <div className="alert alert-warning new-application-notice" role="status" data-notice="online">
          {lines.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      ) : null}
      {messageLines.length > 0 ? <ChatMessageNotice lines={messageLines} /> : null}
    </>
  )
}

function openChat() {
  window.dispatchEvent(new Event("sv-open-chat"))
}

function ChatMessageNotice({ lines }) {
  const banner = (
    <div
      className="alert alert-warning new-application-notice chat-message-notice d-flex align-items-center justify-content-between gap-2"
      role="status"
      data-notice="nachricht"
      onClick={openChat}
    >
      <div className="min-w-0">
        {lines.map((line) => (
          <div key={line}>{line}</div>
        ))}
      </div>
      <button className="btn btn-sm btn-dark flex-shrink-0" type="button">
        Antworten
      </button>
    </div>
  )
  const anchor = typeof document === "undefined" ? null : document.getElementById("sv-chat-message-notice")
  if (anchor) return createPortal(banner, anchor)
  return banner
}
