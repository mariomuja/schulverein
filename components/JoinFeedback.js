"use client"

import { useId, useState } from "react"
import { useFormStatus } from "react-dom"
import { submitJoinFeedback } from "../app/actions"

const messages = {
  leer: "Bitte einen kurzen Hinweis schreiben.",
  lang: "Bitte den Hinweis auf 2000 Zeichen kürzen.",
  rate: "Es wurden zu viele Hinweise gesendet. Bitte versuche es später erneut.",
  mail: "Das Feedback konnte nicht gesendet werden. Bitte versuche es später erneut.",
  recht: "Das Feedback konnte nicht gesendet werden. Bitte versuche es später erneut.",
}

function FeedbackButton() {
  const { pending } = useFormStatus()
  return (
    <button className="btn btn-primary" type="submit" disabled={pending} aria-busy={pending}>
      {pending ? "Wird gesendet…" : "Feedback senden"}
    </button>
  )
}

export default function JoinFeedback() {
  const titleId = useId()
  const [message, setMessage] = useState("")
  const [sent, setSent] = useState(false)

  async function send(formData) {
    setMessage("")
    const result = await submitJoinFeedback(formData)
    if (result?.ok) {
      setSent(true)
      return
    }
    setMessage(messages[result?.error] ?? messages.mail)
  }

  return (
    <section className="mt-3" aria-labelledby={titleId}>
      <h2 className="h6" id={titleId}>
        Hat hier etwas nicht funktioniert? Bitte schicke uns etwas Feedback - ganz lieben Dank!
      </h2>
      {sent ? (
        <div className="alert alert-success mb-0" role="status">
          Danke, dein Feedback ist unterwegs.
        </div>
      ) : (
        <form action={send}>
          <label className="visually-hidden" htmlFor={`${titleId}-text`}>
            Feedback
          </label>
          <textarea
            id={`${titleId}-text`}
            className="form-control"
            name="feedback"
            rows={4}
            maxLength={2000}
            required
          />
          <div className="mt-2">
            <FeedbackButton />
          </div>
          {message ? (
            <div className="alert alert-warning mt-2 mb-0" role="alert">
              {message}
            </div>
          ) : null}
        </form>
      )}
    </section>
  )
}
