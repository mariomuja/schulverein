import { cleanIban } from "./iban.mjs"
import { paymentFromInvoiceText } from "./invoice-payment.mjs"

export function pdfItemBox(item) {
  const x = Number(item?.transform?.[4])
  const y = Number(item?.transform?.[5])
  const width = Number(item?.width)
  const height = Number(item?.height) || Math.abs(Number(item?.transform?.[3] ?? 0))
  if (!Number.isFinite(x) || !Number.isFinite(y) || !(width > 0) || !(height > 0)) return null
  return { x0: x, y0: y, x1: x + width, y1: y + height }
}

export function unionBox(boxes) {
  const list = (boxes ?? []).filter(Boolean)
  if (!list.length) return null
  return list.reduce((sum, box) => ({
    x0: Math.min(sum.x0, box.x0),
    y0: Math.min(sum.y0, box.y0),
    x1: Math.max(sum.x1, box.x1),
    y1: Math.max(sum.y1, box.y1),
  }))
}

export function expandBox(box, pad) {
  if (!box) return null
  return {
    x0: box.x0 - pad,
    y0: box.y0 - pad,
    x1: box.x1 + pad,
    y1: box.y1 + pad,
  }
}

function lineText(entries) {
  return cleanIban(entries.map((entry) => entry.text).join(""))
}

function groupLines(entries, tolerance) {
  const lines = []
  const ordered = [...entries].sort((a, b) => b.box.y0 - a.box.y0 || a.box.x0 - b.box.x0)
  for (const entry of ordered) {
    const line = lines.find((group) => {
      if (Math.abs(group.y - entry.box.y0) >= tolerance) return false
      return entry.box.x0 - group.box.x1 < 48
    })
    if (line) {
      line.entries.push(entry)
      line.box = unionBox([line.box, entry.box])
    } else {
      lines.push({ y: entry.box.y0, entries: [entry], box: entry.box })
    }
  }
  return lines
}

function matchingLine(lines, iban) {
  const target = cleanIban(iban)
  if (target.length < 8) return -1
  return lines.findIndex((line) => lineText(line.entries).includes(target))
}

export function paymentSpot(box, page, origin) {
  if (!page?.width || !page?.height || !box) return "body"
  const y = (box.y0 + box.y1) / 2
  const x = (box.x0 + box.x1) / 2
  const footer = origin === "pixel" ? y > page.height * 0.68 : y < page.height * 0.32
  if (footer) return "footer"
  if (x > page.width * 0.58) return "right"
  return "body"
}

function lineString(line) {
  return [...line.entries].sort((a, b) => a.box.x0 - b.box.x0).map((entry) => entry.text).join(" ")
}

export function paymentFromItems(items, page, origin = "pdf") {
  const entries = []
  for (const item of items ?? []) {
    const box = origin === "pixel"
      ? (item.box?.x1 > item.box?.x0 && item.box?.y1 > item.box?.y0 ? item.box : null)
      : pdfItemBox(item)
    if (!box) continue
    entries.push({ text: String(origin === "pixel" ? item.text : item.str ?? ""), box })
  }
  const lines = groupLines(entries, origin === "pixel" ? 8 : 3)
  const ranked = ["footer", "right", "body"]
  for (const spot of ranked) {
    const group = lines
      .filter((line) => paymentSpot(line.box, page, origin) === spot)
      .sort((a, b) => b.y - a.y || a.box.x0 - b.box.x0)
    if (!group.length) continue
    const found = paymentFromInvoiceText(group.map(lineString).join("\n"))
    if (found?.iban) return found
  }
  return null
}

function ibanColumn(lines, hit, vertical) {
  const anchor = lines[hit].box
  const stacked = lines.filter((line) => {
    const overlaps = line.box.x1 > anchor.x0 && line.box.x0 < anchor.x1
    return overlaps && Math.abs(line.y - lines[hit].y) <= vertical
  })
  const height = unionBox(stacked.map((line) => line.box))
  return expandBox({
    x0: anchor.x0,
    x1: anchor.x1,
    y0: height.y0,
    y1: height.y1,
  }, 4)
}

export function bankRegionFromItems(items, iban) {
  const entries = []
  for (const item of items ?? []) {
    const box = pdfItemBox(item)
    if (!box) continue
    entries.push({ text: String(item?.str ?? ""), box })
  }
  const lines = groupLines(entries, 3)
  const hit = matchingLine(lines, iban)
  if (hit < 0) return null
  return ibanColumn(lines, hit, 80)
}

export function pixelRegionFromLines(lines, iban, width, height) {
  const entries = []
  for (const line of lines ?? []) {
    const box = line?.bbox
    const x0 = Number(box?.x0)
    const y0 = Number(box?.y0)
    const x1 = Number(box?.x1)
    const y1 = Number(box?.y1)
    if (!Number.isFinite(x0) || !Number.isFinite(y0) || !(x1 > x0) || !(y1 > y0)) continue
    entries.push({ text: String(line.text ?? ""), box: { x0, y0, x1, y1 } })
  }
  const grouped = groupLines(entries, 8)
  const hit = matchingLine(grouped, iban)
  if (hit < 0) return null
  const expanded = ibanColumn(grouped, hit, 100)
  if (!expanded || !(width > 0) || !(height > 0)) return expanded
  return {
    x0: Math.max(0, expanded.x0),
    y0: Math.max(0, expanded.y0),
    x1: Math.min(width, expanded.x1),
    y1: Math.min(height, expanded.y1),
  }
}
