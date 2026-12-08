import { validEmail } from "../lib/patterns.mjs"

export default function ApplicantAddress({ applicant }) {
  const text = String(applicant ?? "").trim()
  if (!text) return null
  if (!validEmail(text)) return <span className="small">{text}</span>
  return (
    <a className="small" href={`mailto:${encodeURIComponent(text)}`}>
      {text}
    </a>
  )
}
