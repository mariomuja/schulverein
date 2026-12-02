"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"

export default function JoinLanguage({ label, languages }) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const current = params.get("sprache") || "de"
  const selected = languages.some((language) => language.id === current) ? current : "de"

  function change(event) {
    const next = new URLSearchParams(params.toString())
    const id = event.target.value
    if (id === "de") next.delete("sprache")
    else next.set("sprache", id)
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname)
  }

  return (
    <label className="join-language">
      <span className="visually-hidden">{label}</span>
      <select className="form-select" value={selected} onChange={change} aria-label={label}>
        {languages.map((language) => (
          <option key={language.id} value={language.id}>
            {`${language.flag} ${language.label}`}
          </option>
        ))}
      </select>
    </label>
  )
}
