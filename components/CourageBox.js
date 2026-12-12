"use client"

import { useEffect, useState } from "react"
import { courageLines } from "./courage-lines"

export const couragePauseMs = 11000

export { courageLines }

// Überlebt den Seitenwechsel: der Spruch und die Restzeit bleiben, bis das Intervall abläuft.
const hold = {
  index: null,
  flipped: false,
  nextAt: 0,
  timer: 0,
}

export function resetCourageHold() {
  window.clearTimeout(hold.timer)
  hold.timer = 0
  hold.index = null
  hold.flipped = false
  hold.nextAt = 0
}

function drawHold(now) {
  if (hold.index == null) {
    hold.index = Math.floor(Math.random() * courageLines.length)
    hold.flipped = false
    hold.nextAt = now + couragePauseMs
    return
  }
  while (now >= hold.nextAt) {
    hold.index = (hold.index + 1) % courageLines.length
    hold.flipped = false
    hold.nextAt += couragePauseMs
  }
}

function advanceHold() {
  hold.index = (hold.index + 1) % courageLines.length
  hold.flipped = false
  hold.nextAt = Date.now() + couragePauseMs
}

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
  const elapsed = line ? Math.min(couragePauseMs, Math.max(0, Date.now() - (hold.nextAt - couragePauseMs))) : 0

  useEffect(() => {
    drawHold(Date.now())
    setIndex(hold.index)
    setFlipped(hold.flipped)
    const arm = () => {
      const wait = Math.max(0, hold.nextAt - Date.now())
      hold.timer = window.setTimeout(() => {
        advanceHold()
        setFlipped(false)
        setIndex(hold.index)
        arm()
      }, wait)
    }
    arm()
    return () => window.clearTimeout(hold.timer)
  }, [])

  return (
    <div
      className={`courage-box mb-3${line ? " is-fading" : ""}${flipped ? " is-held" : ""}`}
      key={line ? line.text : "wait"}
      style={line ? {
        "--courage-pause": `${couragePauseMs}ms`,
        "--courage-elapsed": `${elapsed}ms`,
      } : undefined}
    >
      {canTranslate ? (
        <button
          type="button"
          className={`courage-flip${flipped ? " is-flipped" : ""}`}
          aria-label={flipped ? line.german : `${line.text}. Auf Deutsch zeigen.`}
          onClick={() => {
            hold.flipped = true
            setFlipped(true)
          }}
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
