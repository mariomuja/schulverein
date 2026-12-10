"use client"

import { useEffect, useId, useState } from "react"
import { createPortal } from "react-dom"
import { onlineRoster } from "../lib/chat-text"

const smileys = [
  "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "😉", "😊", "😇",
  "🥰", "😍", "🤩", "😘", "😗", "😚", "😙", "😋", "😛", "😜", "🤪", "😝",
  "🤑", "🤗", "🤭", "🤫", "🤔", "🤐", "🤨", "😐", "😑", "😶", "😏", "😒",
  "🙄", "😬", "🤥", "😌", "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕", "🤢",
  "🥵", "🥶", "🥴", "😵", "🤯", "🤠", "🥳", "😎", "🤓", "🧐", "😕", "😟",
  "🙁", "😮", "😯", "😲", "😳", "🥺", "😦", "😧", "😨", "😰", "😥", "😢",
  "😭", "😱", "😖", "😣", "😞", "😓", "😩", "😫", "🥱", "😤", "😡", "😠",
  "🤬", "😈", "👿", "💀", "💩", "🤡", "👻", "😺", "😸", "😹", "😻", "😼",
  "😽", "🙀", "😿", "😾", "👋", "🤚", "✋", "🖖", "👌", "🤌", "🤏", "✌️",
  "🤞", "🤟", "🤘", "🤙", "👈", "👉", "👆", "👇", "☝️", "👍", "👎", "✊",
  "👊", "🤛", "🤜", "👏", "🙌", "🫶", "👐", "🤲", "🤝", "🙏", "❤️", "🧡",
  "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "❣️", "💕", "💞", "💓",
  "💗", "💖", "💘", "💝", "💟", "💯", "💢", "💥", "💫", "💦", "💨", "💬",
  "🔥", "✨", "🌟", "⭐", "✅", "❌", "❓", "❗", "🎉", "🎊", "🎈", "🎁",
  "🏆", "🥇", "🎯", "📌", "☀️", "🌙", "🌈", "⚡",
]

function androidChat() {
  return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent)
}

function applyChat(data) {
  return {
    notice: typeof data?.notice === "string" ? data.notice : "",
    messages: Array.isArray(data?.messages) ? data.messages : [],
    self: typeof data?.self === "string" ? data.self : "",
    online: Array.isArray(data?.online) ? data.online : [],
  }
}

export default function BoardChat() {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [notice, setNotice] = useState("")
  const [selfName, setSelfName] = useState("")
  const [online, setOnline] = useState([])
  const [messages, setMessages] = useState([])
  const [text, setText] = useState("")
  const titleId = useId()
  const fieldId = useId()

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    function openFromGreeting() {
      setOpen(true)
    }
    window.addEventListener("sv-open-chat", openFromGreeting)
    return () => window.removeEventListener("sv-open-chat", openFromGreeting)
  }, [])

  useEffect(() => {
    let stopped = false

    async function load() {
      try {
        const response = await fetch("/api/chat", { cache: "no-store" })
        if (!response.ok) return
        const next = applyChat(await response.json())
        if (stopped) return
        setNotice(next.notice)
        setSelfName(next.self)
        setOnline(next.online)
        setMessages(next.messages)
      } catch {
        // Der nächste Abruf versucht es erneut.
      }
    }

    load()
    const timer = window.setInterval(load, 5000)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!open) return undefined
    function onKeyDown(event) {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [open])

  function insertSmiley(smiley) {
    setText((current) => `${current}${smiley}`.slice(0, 500))
  }

  function onMessageKeyDown(event) {
    if (event.key !== "Enter" || event.shiftKey) return
    event.preventDefault()
    send(event)
  }

  async function send(event) {
    event.preventDefault()
    const body = text.trim()
    if (!body) return
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: body }),
      })
      if (!response.ok) return
      const next = applyChat(await response.json())
      setText("")
      setNotice(next.notice)
      setSelfName(next.self)
      setOnline(next.online)
      setMessages(next.messages)
    } catch {
      // Der Text bleibt im Feld.
    }
  }

  const title = notice ? `${notice} Zum Chatten tippen.` : "Chat"

  return (
    <>
      <button
        className={`board-chat-button${notice ? " is-live" : ""}`}
        type="button"
        title={title}
        aria-label="Chat"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <i className="bi bi-chat-dots-fill" aria-hidden="true" />
      </button>
      {open && mounted
        ? createPortal(
          <>
            <div className="modal-backdrop fade show" onClick={() => setOpen(false)} />
            <div className="modal fade show d-block" role="presentation" onClick={() => setOpen(false)}>
              <div
                className={`modal-dialog modal-dialog-scrollable board-chat-dialog${androidChat() ? " is-android" : ""}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="modal-content">
                  <div className="modal-header align-items-start">
                    <div>
                      <h2 className="modal-title h5" id={titleId}>Chat</h2>
                      <p className="board-chat-online small mb-0 mt-1">
                        <span className="board-chat-dot" aria-hidden="true" />
                        Gerade online: {onlineRoster(selfName, online) || "—"}
                      </p>
                    </div>
                    <button className="btn-close" type="button" aria-label="Schließen" onClick={() => setOpen(false)} />
                  </div>
                  <div className="modal-body">
                    <div className="board-chat-log">
                      {messages.length === 0 ? <p className="text-secondary mb-0">Noch keine Nachricht.</p> : null}
                      {messages.map((message) => (
                        <p className="board-chat-line mb-2" key={message.id}>
                          <strong>{message.name}</strong>
                          {message.at ? <span className="text-secondary"> {message.at}</span> : null}
                          <br />
                          {message.text}
                        </p>
                      ))}
                    </div>
                  </div>
                  <form className="modal-footer flex-column align-items-stretch" onSubmit={send}>
                    <label className="form-label mb-1" htmlFor={fieldId}>Neue Nachricht:</label>
                    <textarea
                      id={fieldId}
                      className="form-control"
                      rows={2}
                      maxLength={500}
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                      onKeyDown={onMessageKeyDown}
                    />
                    <div className="board-chat-smileys">
                      {smileys.map((smiley) => (
                        <button key={smiley} type="button" aria-label={smiley} onClick={() => insertSmiley(smiley)}>
                          {smiley}
                        </button>
                      ))}
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </>,
          document.body,
        )
        : null}
    </>
  )
}
