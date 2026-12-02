"use client"

import { useId, useState } from "react"
import { submitJoinFeedback } from "../app/actions"

export default function JoinFeedback({ children, copy }) {
  const messages = {
    leer: copy.feedbackEmpty,
    lang: copy.feedbackLong,
    rate: copy.feedbackRate,
    mail: copy.feedbackMail,
    recht: copy.feedbackMail,
  }
  const titleId = useId()
  const formId = `join-feedback-${titleId.replace(/:/g, "")}`
  const [message, setMessage] = useState("")
  const [sent, setSent] = useState(false)
  const [pending, setPending] = useState(false)

  async function send(formData) {
    setPending(true)
    setMessage("")
    try {
      const result = await submitJoinFeedback(formData)
      if (result?.ok) {
        setSent(true)
        return
      }
      setSent(false)
      setMessage(messages[result?.error] ?? messages.mail)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="join-side">
      <div className="join-side-main">
        {children}
        <section className="mt-3" aria-labelledby={titleId}>
          <h2 className="h6" id={titleId}>
            {copy.feedbackTitle}
          </h2>
          <form
            id={formId}
            action={send}
            onSubmit={() => {
              setMessage("")
              setPending(true)
            }}
          >
            <label className="visually-hidden" htmlFor={`${titleId}-text`}>
              {copy.feedbackLabel}
            </label>
            <textarea
              id={`${titleId}-text`}
              className="form-control"
              name="feedback"
              rows={4}
              maxLength={2000}
              required
            />
            {message ? (
              <div className="alert alert-warning mt-2 mb-0" role="alert">
                {message}
              </div>
            ) : null}
            <div className="d-flex flex-wrap align-items-start gap-2 mt-2">
              <button className="btn btn-primary" type="submit" disabled={pending} aria-busy={pending}>
                {pending ? copy.feedbackSending : copy.feedbackSend}
              </button>
              {sent ? (
                <div className="alert alert-warning d-flex align-items-center mb-0 py-2" role="status">
                  {copy.feedbackThanks}
                </div>
              ) : null}
            </div>
          </form>
        </section>
      </div>
    </div>
  )
}
