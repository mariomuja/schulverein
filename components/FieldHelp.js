"use client"

import { useId, useState } from "react"

export default function FieldHelp({ label, text, align = "start" }) {
  const tipId = useId()
  const [open, setOpen] = useState(false)
  const end = align === "end"
  return (
    <span className={`join-help${open ? " is-open" : ""}${end ? " join-help-end" : ""}`}>
      <button
        className="join-help-button"
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={tipId}
        onClick={(event) => {
          event.preventDefault()
          setOpen((current) => !current)
        }}
      >
        ?
      </button>
      <span className="join-help-bubble" id={tipId} role="tooltip">
        {text}
      </span>
    </span>
  )
}
