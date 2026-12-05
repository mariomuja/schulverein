export function cleanChatText(value) {
  const text = String(value ?? "").replace(/\r\n/g, "\n").trim()
  if (!text || text.length > 500) return ""
  return text
}

export function freshChatNotices(previous, messages, selfId) {
  const list = Array.isArray(messages) ? messages : []
  const first = !Array.isArray(previous)
  const seen = new Set(first ? [] : previous)
  const known = []
  const lines = []
  const announced = new Set()
  for (const message of list) {
    if (!message || message.id == null) continue
    known.push(message.id)
    if (first || seen.has(message.id)) continue
    seen.add(message.id)
    const name = String(message.name ?? "").trim()
    const own = selfId != null && message.userId != null && String(message.userId) === String(selfId)
    if (!name || own || announced.has(name)) continue
    announced.add(name)
    lines.push(`Eine neue Nachricht im Chat von ${name}.`)
  }
  return { known, lines }
}

export function arrivedNames(previous, online) {
  const people = Array.isArray(online) ? online : []
  const known = people.map((person) => (person ? person.id : undefined))
  if (!Array.isArray(previous)) return { known, names: [] }
  const seen = new Set(previous)
  const names = []
  for (const person of people) {
    const name = String(person && person.name != null ? person.name : "").trim()
    const id = person ? person.id : undefined
    if (!name || seen.has(id)) continue
    seen.add(id)
    names.push(name)
  }
  return { known, names }
}

export function onlineRoster(selfName, others) {
  const names = []
  const you = String(selfName ?? "").trim()
  if (you) names.push(`${you} (du)`)
  for (const person of Array.isArray(others) ? others : []) {
    const name = String(person && person.name != null ? person.name : "").trim()
    if (name) names.push(name)
  }
  return names.join(", ")
}

export function onlineNotice(names) {
  const list = names.filter(Boolean)
  if (list.length === 0) return ""
  if (list.length === 1) return `${list[0]} ist online.`
  if (list.length === 2) return `${list[0]} und ${list[1]} sind online.`
  return `${list.slice(0, -1).join(", ")} und ${list.at(-1)} sind online.`
}

export function chatTime(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}
