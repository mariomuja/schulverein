import { PDFDocument, StandardFonts, rgb } from "pdf-lib"
import QRCode from "qrcode"
import { joinFormUrl } from "./join-form-url"

const title = "Werde Mitglied im Schulverein des Gymnasiums Heidberg e.V."
const pageWidth = 595.28
const pageHeight = 841.89

function wrap(text, font, size, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean)
  const lines = []
  let current = ""
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next
    else {
      if (current) lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

export async function joinPosterPdf() {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([pageWidth, pageHeight])
  const font = await pdf.embedFont(StandardFonts.HelveticaBold)
  const margin = 48
  const maxWidth = pageWidth - margin * 2
  const size = 32
  const lines = wrap(title, font, size, maxWidth)
  const lineHeight = size * 1.25
  let y = pageHeight - margin - size
  for (const line of lines) {
    const width = font.widthOfTextAtSize(line, size)
    page.drawText(line, {
      x: (pageWidth - width) / 2,
      y,
      size,
      font,
      color: rgb(0, 0, 0),
    })
    y -= lineHeight
  }
  const qrSize = Math.min(maxWidth, y - margin - 28)
  const png = await QRCode.toBuffer(joinFormUrl, {
    type: "png",
    margin: 1,
    width: 900,
    errorCorrectionLevel: "M",
  })
  const image = await pdf.embedPng(png)
  page.drawImage(image, {
    x: (pageWidth - qrSize) / 2,
    y: margin + (y - margin - 28 - qrSize) / 2,
    width: qrSize,
    height: qrSize,
  })
  return pdf.save()
}
