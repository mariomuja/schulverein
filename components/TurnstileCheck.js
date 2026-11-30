"use client"

import { useEffect, useRef, useState } from "react"
import FieldHelp from "./FieldHelp"

export default function TurnstileCheck({ siteKey, resetKey, onToken }) {
  const holder = useRef(null)
  const onTokenRef = useRef(onToken)
  const [failed, setFailed] = useState(false)
  onTokenRef.current = onToken

  useEffect(() => {
    if (!siteKey) return undefined
    const node = holder.current
    if (!node) return undefined
    let widgetId = null
    let cancelled = false
    let solved = false

    function render() {
      if (cancelled || widgetId != null || !window.turnstile || !node.isConnected) return
      setFailed(false)
      widgetId = window.turnstile.render(node, {
        sitekey: siteKey,
        language: "de",
        theme: "light",
        callback: (token) => {
          if (cancelled || !token) return
          solved = true
          setFailed(false)
          onTokenRef.current(token)
        },
        "expired-callback": () => {
          if (cancelled) return
          solved = false
          onTokenRef.current("")
        },
        "error-callback": () => {
          if (cancelled || solved) return
          onTokenRef.current("")
          setFailed(true)
        },
      })
    }

    if (window.turnstile) {
      render()
    } else {
      let script = document.querySelector("script[data-turnstile]")
      if (!script) {
        script = document.createElement("script")
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        script.async = true
        script.dataset.turnstile = "1"
        document.head.appendChild(script)
      }
      script.addEventListener("load", render)
      if (window.turnstile) render()
    }

    return () => {
      cancelled = true
      if (widgetId != null && window.turnstile) window.turnstile.remove(widgetId)
    }
  }, [siteKey, resetKey])

  if (!siteKey) return null

  return (
    <div className="mb-3">
      <div className="d-flex align-items-center gap-2">
        <div ref={holder} />
        <FieldHelp
          align="end"
          label="Erklärung der Cloudflare-Prüfung"
          text="Das ist eine Prüfung von Cloudflare. Sie erkennt, ob ein Mensch das Formular sendet, und hält automatische Einträge fern."
        />
      </div>
      {failed ? (
        <div className="alert alert-warning mt-2 mb-0" role="alert">
          Die Prüfung, ob ein Mensch das Formular sendet, konnte nicht geladen werden. Bitte lade die Seite neu.
        </div>
      ) : null}
    </div>
  )
}
