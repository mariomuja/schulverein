"use client"

import { useEffect, useState } from "react"
import { courageLines } from "./courage-lines"

export const couragePauseMs = 11000

export { courageLines }

function LineFace({ mark, text, hidden }) {
  return (
    <span className={`courage-flip-face${hidden ? " courage-flip-back" : ""}`}>
      <span className="courage-box-mark" aria-hidden="true">{mark}</span>
      <span>{text}</span>
    </span>
  )
}

export default function CourageBox() {
  const [index, setIndex] = useState(null)
  const [flipped, setFlipped] = useState(false)
  const line = index == null ? null : courageLines[index]
  const canTranslate = Boolean(line && line.language !== "de")

  useEffect(() => {
    const start = Math.floor(Math.random() * courageLines.length)
    setIndex(start)
    const timer = window.setInterval(() => {
      setFlipped(false)
      setIndex((current) => (current + 1) % courageLines.length)
    }, couragePauseMs)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div
      className={`courage-box mb-3${line ? " is-fading" : ""}${flipped ? " is-held" : ""}`}
      key={line ? line.text : "wait"}
      style={line ? { "--courage-pause": `${couragePauseMs}ms` } : undefined}
    >
      {canTranslate ? (
        <button
          type="button"
          className={`courage-flip${flipped ? " is-flipped" : ""}`}
          aria-label={flipped ? line.german : `${line.text}. Auf Deutsch zeigen.`}
          onClick={() => setFlipped(true)}
        >
          <span className="courage-flip-inner">
            <LineFace mark={line.mark} text={line.text} />
            <LineFace mark={line.mark} text={line.german} hidden />
          </span>
        </button>
      ) : line ? (
        <>
          <span className="courage-box-mark" aria-hidden="true">{line.mark}</span>
          <p className="mb-0">{line.text}</p>
        </>
      ) : null}
    </div>
  )
}
