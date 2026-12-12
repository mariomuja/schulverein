export function cleanChatText(value) {
  const text = String(value ?? "").replace(/\r\n/g, "\n").trim()
  if (!text || text.length > 500) return ""
  return text
}

export function chatNoticeLine(name) {
  const clean = String(name ?? "").trim()
  if (!clean) return ""
  return `Eine neue Nachricht im Chat von ${clean}.`
}

function foldChars(value) {
  return String(value ?? "")
    .toLocaleLowerCase("de-DE")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
}

function matchedLength(tail, name) {
  const target = foldChars(name)
  if (!target) return 0
  let folded = ""
  for (let index = 0; index < tail.length; index += 1) {
    folded += foldChars(tail[index])
    if (folded === target) return index + 1
    if (!target.startsWith(folded)) return 0
  }
  return 0
}

function mentionBoundary(tail, length) {
  const next = tail[length] ?? ""
  if (next && /[\p{L}\p{N}_'’-]/u.test(next)) return false
  if (next === "." && /[\p{L}]/u.test(tail[length + 1] ?? "")) return false
  return true
}

export function mentionedUsers(text, people) {
  const list = (Array.isArray(people) ? people : [])
    .map((person) => ({ id: person?.id, name: String(person?.name ?? "").trim() }))
    .filter((person) => person.name)
  const source = String(text ?? "")
  const found = []
  const seen = new Set()
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] !== "@") continue
    if (index > 0 && /[\p{L}\p{N}_]/u.test(source[index - 1])) continue
    const tail = source.slice(index + 1)
    let best = ""
    let bestLength = 0
    for (const person of list) {
      const length = matchedLength(tail, person.name)
      if (!length || !mentionBoundary(tail, length)) continue
      const folded = foldChars(person.name)
      if (folded.length <= best.length) continue
      best = folded
      bestLength = length
    }
    if (!best) continue
    for (const person of list) {
      if (foldChars(person.name) !== best) continue
      const key = String(person.id)
      if (seen.has(key)) continue
      seen.add(key)
      found.push(person)
    }
    index += bestLength
  }
  return found
}

export function mentionRecipients(text, people, senderId) {
  return mentionedUsers(text, people).filter((person) => senderId == null || String(person.id) !== String(senderId))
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
    lines.push(chatNoticeLine(name))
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

export function typingLine(names) {
  const list = []
  const seen = new Set()
  for (const name of Array.isArray(names) ? names : []) {
    const clean = String(name ?? "").trim()
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    list.push(clean)
  }
  if (list.length === 0) return ""
  if (list.length === 1) return `${list[0]} schreibt...`
  if (list.length === 2) return `${list[0]} und ${list[1]} schreiben...`
  return `${list[0]}, ${list[1]} und weitere schreiben...`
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
