"use client"

import { useEffect, useState } from "react"

export const courageLines = [
  { mark: "🌟", text: "You've got this." },
  { mark: "🚀", text: "Small steps still move a whole school." },
  { mark: "💛", text: "Kind work counts more than you think." },
  { mark: "🎯", text: "Showing up is already brave." },
  { mark: "🌱", text: "Today's care grows into tomorrow's thank-you." },
  { mark: "✨", text: "Keep going. The good bits add up." },
  { mark: "🎈", text: "One yes can open a door for a child." },
  { mark: "☀️", text: "You make this place brighter." },
]

export default function CourageBox() {
  const [index, setIndex] = useState(0)
  const line = courageLines[index]

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % courageLines.length)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="courage-box mb-3">
      <span className="courage-box-mark" aria-hidden="true">{line.mark}</span>
      <p className="mb-0" key={line.text}>{line.text}</p>
    </div>
  )
}
