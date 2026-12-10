"use client"

import { useEffect, useState } from "react"
import { courageLines } from "./courage-lines"

export const couragePauseMs = 7000

export { courageLines }

export default function CourageBox() {
  const [index, setIndex] = useState(null)
  const line = index == null ? null : courageLines[index]

  useEffect(() => {
    const start = Math.floor(Math.random() * courageLines.length)
    setIndex(start)
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % courageLines.length)
    }, couragePauseMs)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div
      className={`courage-box mb-3${line ? " is-fading" : ""}`}
      key={line ? line.text : "wait"}
      style={line ? { "--courage-pause": `${couragePauseMs}ms` } : undefined}
    >
      {line ? (
        <>
          <span className="courage-box-mark" aria-hidden="true">{line.mark}</span>
          <p className="mb-0">{line.text}</p>
        </>
      ) : null}
    </div>
  )
}
