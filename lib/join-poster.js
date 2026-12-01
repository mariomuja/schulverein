import { PDFDocument, StandardFonts, rgb } from "pdf-lib"
import QRCode from "qrcode"
import { joinFormUrl } from "./join-form-url"

const title = "Werde Mitglied im Schulverein des Gymnasiums Heidberg e.V."
const notice =
  "Bitte geht verantwortungsvoll mit dieser Seite um. Bei Benutzung des Beitrittsformulars werden Mails an den Schulverein versendet. Die Vertraulichkeit Eurer Daten ist uns sehr wichtig. Alle Daten werden verschlüsselt auf einem deutschen Server gespeichert und nur die Mitgliederverwaltung im Schulverein hat Zugriff darauf. Liebe Grüße, Euer Schulverein"
const footerLines = [
  "Schulverein des Gymnasiums Heidberg e.V. | Fritz-Schumacher-Allee 200 | 22417 Hamburg",
  "schulverein@gymnasium-heidberg.de",
]
const pageWidth = 595.28
const pageHeight = 841.89
const muted = rgb(108 / 255, 117 / 255, 125 / 255)
const line = rgb(222 / 255, 226 / 255, 230 / 255)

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
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const margin = 48
  const maxWidth = pageWidth - margin * 2
  const titleSize = 32
  const titleLines = wrap(title, bold, titleSize, maxWidth)
  const titleLeading = titleSize * 1.25
  let y = pageHeight - margin - titleSize
  for (const titleLine of titleLines) {
    const width = bold.widthOfTextAtSize(titleLine, titleSize)
    page.drawText(titleLine, {
      x: (pageWidth - width) / 2,
      y,
      size: titleSize,
      font: bold,
      color: rgb(0, 0, 0),
    })
    y -= titleLeading
  }

  const qrSize = 280
  const png = await QRCode.toBuffer(joinFormUrl, {
    type: "png",
    margin: 1,
    width: 840,
    errorCorrectionLevel: "M",
  })
  const image = await pdf.embedPng(png)
  const qrBottom = y - 28 - qrSize
  page.drawImage(image, {
    x: (pageWidth - qrSize) / 2,
    y: qrBottom,
    width: qrSize,
    height: qrSize,
  })

  const noticeSize = 12
  const noticeLeading = 17
  const noticeX = (pageWidth - qrSize) / 2
  const noticeLines = wrap(notice, font, noticeSize, qrSize)
  let textY = qrBottom - 48 - noticeSize
  for (const noticeLine of noticeLines) {
    page.drawText(noticeLine, {
      x: noticeX,
      y: textY,
      size: noticeSize,
      font,
      color: rgb(0, 0, 0),
    })
    textY -= noticeLeading
  }

  const footerSize = 9
  const footerLeading = 13
  page.drawLine({
    start: { x: margin, y: 56 },
    end: { x: pageWidth - margin, y: 56 },
    thickness: 0.6,
    color: line,
  })
  footerLines.forEach((footerLine, index) => {
    const width = font.widthOfTextAtSize(footerLine, footerSize)
    page.drawText(footerLine, {
      x: (pageWidth - width) / 2,
      y: 38 - index * footerLeading,
      size: footerSize,
      font,
      color: muted,
    })
  })

  return pdf.save()
}
