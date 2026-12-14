import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import { joinFormPublicUrl, joinFormUrl } from './join-form-url';

const title = 'Werde Mitglied im Schulverein des Gymnasiums Heidberg e.V.';
const membershipHeading = 'Was bedeutet die Mitgliedschaft im Schulverein?';
const membershipText =
  'Du unterstützt den Schulverein mit einem kleinen finanziellen Beitrag, den du selbst festlegst und den wir jährlich von deinem Konto abbuchen. Alle Kinder profitieren von diesem Geld, von dem z.B. Workshops, Bastel-Materialien oder Instrumente bezahlt werden. Die Mitgliedschaft im Schulverein verpflichtet nicht zur Teilnahme an unseren Versammlungen oder zur Übernahme irgendwelcher Aufgaben.';
const notice =
  'Bitte geht verantwortungsvoll mit dieser Seite um. Bei Benutzung des Beitrittsformulars werden Mails versendet. Die Vertraulichkeit Eurer Daten ist uns sehr wichtig. Alle Daten werden verschlüsselt auf einem deutschen Server gespeichert und nur die Mitgliederverwaltung im Schulverein hat Zugriff darauf.';
const noticeClosing = ['Liebe Grüße,', 'Euer Schulverein'];
const footerLines = [
  'Schulverein des Gymnasiums Heidberg e.V. | Fritz-Schumacher-Allee 200 | 22417 Hamburg',
  'schulverein@gymnasium-heidberg.de',
];
const pageWidth = 595.28;
const pageHeight = 841.89;
const muted = rgb(108 / 255, 117 / 255, 125 / 255);
const line = rgb(222 / 255, 226 / 255, 230 / 255);
const linkBlue = rgb(13 / 255, 110 / 255, 253 / 255);

export function wrap(text, font, size, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function joinPosterPdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([pageWidth, pageHeight]);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  const titleSize = 32;
  const titleLines = wrap(title, bold, titleSize, maxWidth);
  const titleLeading = titleSize * 1.25;
  let y = pageHeight - margin - titleSize;
  for (const titleLine of titleLines) {
    const width = bold.widthOfTextAtSize(titleLine, titleSize);
    page.drawText(titleLine, {
      x: (pageWidth - width) / 2,
      y,
      size: titleSize,
      font: bold,
      color: rgb(0, 0, 0),
    });
    y -= titleLeading;
  }

  y -= 12;
  const gutter = 24;
  const columnWidth = (maxWidth - gutter) / 2;
  const columnTop = y;
  const headingSize = 13;
  const headingLeading = 17;
  const textSize = 12;
  const textLeading = 16;
  const leftX = margin;
  const rightX = margin + columnWidth + gutter;

  let headingBottom = columnTop;
  for (const headingLine of wrap(membershipHeading, bold, headingSize, columnWidth)) {
    page.drawText(headingLine, {
      x: leftX,
      y: headingBottom,
      size: headingSize,
      font: bold,
      color: rgb(0, 0, 0),
    });
    headingBottom -= headingLeading;
  }
  const paragraphTop = headingBottom - 4;
  let leftBottom = paragraphTop;
  for (const bodyLine of wrap(membershipText, font, textSize, columnWidth)) {
    page.drawText(bodyLine, {
      x: leftX,
      y: leftBottom,
      size: textSize,
      font,
      color: rgb(0, 0, 0),
    });
    leftBottom -= textLeading;
  }

  let rightBottom = paragraphTop;
  for (const noticeLine of wrap(notice, font, textSize, columnWidth)) {
    page.drawText(noticeLine, {
      x: rightX,
      y: rightBottom,
      size: textSize,
      font,
      color: rgb(0, 0, 0),
    });
    rightBottom -= textLeading;
  }
  rightBottom -= textLeading;
  for (const closingLine of noticeClosing) {
    page.drawText(closingLine, {
      x: rightX,
      y: rightBottom,
      size: textSize,
      font,
      color: rgb(0, 0, 0),
    });
    rightBottom -= textLeading;
  }

  const blockBottom = Math.min(leftBottom, rightBottom);
  const gapBeforeUrl = 20;
  const urlSize = 12;
  const gapUrlToQr = 8;
  const footerClearance = 78;
  const qrSize = Math.min(250, blockBottom - gapBeforeUrl - urlSize - gapUrlToQr - footerClearance);
  const png = await QRCode.toBuffer(joinFormUrl, {
    type: 'png',
    margin: 1,
    width: 960,
    errorCorrectionLevel: 'M',
  });
  const image = await pdf.embedPng(png);
  const qrBottom = blockBottom - gapBeforeUrl - urlSize - gapUrlToQr - qrSize;
  const urlWidth = bold.widthOfTextAtSize(joinFormPublicUrl, urlSize);
  page.drawText(joinFormPublicUrl, {
    x: (pageWidth - urlWidth) / 2,
    y: qrBottom + qrSize + gapUrlToQr,
    size: urlSize,
    font: bold,
    color: linkBlue,
  });
  page.drawImage(image, {
    x: (pageWidth - qrSize) / 2,
    y: qrBottom,
    width: qrSize,
    height: qrSize,
  });

  const footerSize = 9;
  const footerLeading = 13;
  page.drawLine({
    start: { x: margin, y: 56 },
    end: { x: pageWidth - margin, y: 56 },
    thickness: 0.6,
    color: line,
  });
  footerLines.forEach((footerLine, index) => {
    const width = font.widthOfTextAtSize(footerLine, footerSize);
    page.drawText(footerLine, {
      x: (pageWidth - width) / 2,
      y: 38 - index * footerLeading,
      size: footerSize,
      font,
      color: muted,
    });
  });

  return pdf.save();
}
