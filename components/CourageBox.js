"use client"

import { useEffect, useState } from "react"

export const couragePauseMs = 7000

export const courageLines = [
  { mark: "🌟", text: "You've got this." },
  { mark: "🚀", text: "Small steps still move a whole school." },
  { mark: "💛", text: "Kind work counts more than you think." },
  { mark: "🎯", text: "Showing up is already brave." },
  { mark: "🌱", text: "Today's care grows into tomorrow's thank-you." },
  { mark: "✨", text: "Keep going. The good bits add up." },
  { mark: "🎈", text: "One yes can open a door for a child." },
  { mark: "☀️", text: "You make this place brighter." },
  { mark: "💪", text: "Brave looks a lot like staying kind." },
  { mark: "🙌", text: "Your steady hands keep this going." },
  { mark: "🍀", text: "A quiet thank-you is already on its way." },
  { mark: "😄", text: "You are allowed to be proud of this." },
  { mark: "🌈", text: "Helping once still changes a Tuesday." },
  { mark: "🏫", text: "The school is luckier because you are here." },
  { mark: "👣", text: "Progress likes people who come back." },
  { mark: "🔔", text: "Even a small yes has a long echo." },
  { mark: "🧡", text: "You turned up. That already matters." },
  { mark: "🎉", text: "Good boards are built from good moods." },
  { mark: "💡", text: "Leave a little more light than you found." },
  { mark: "🖱️", text: "Courage can be as small as one more click." },
  { mark: "📚", text: "Someone will learn because you cared." },
  { mark: "🚪", text: "Keep the door open. A child is coming through." },
  { mark: "🛠️", text: "Your effort is doing quiet, real work." },
  { mark: "😊", text: "Smile. The hard part already likes you." },
]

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
