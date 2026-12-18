import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { auditClarificationLead, auditConfirmation, auditScope } from './kassenpruefung.mjs';

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 46;
const lead = 3;
const ink = rgb(0.04, 0.05, 0.06);
const club = [
  'Schulverein des Gymnasiums Heidberg e.V.',
  'Fritz-Schumacher-Allee 200',
  '22417 Hamburg',
];

function pieces(word, font, size, maxWidth) {
  if (font.widthOfTextAtSize(word, size) <= maxWidth) return [word];
  const parts = [];
  let chunk = '';
  for (const char of word) {
    const grown = chunk + char;
    if (font.widthOfTextAtSize(grown, size) <= maxWidth) chunk = grown;
    else {
      parts.push(chunk);
      chunk = char;
    }
  }
  parts.push(chunk);
  return parts;
}

function wrap(text, font, size, maxWidth) {
  const lines = [];
  let current = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    for (const part of pieces(word, font, size, maxWidth)) {
      const next = current ? `${current} ${part}` : part;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
      else {
        lines.push(current);
        current = part;
      }
    }
  }
  lines.push(current);
  return lines;
}

export async function buildKassenpruefungPdf(certificate) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Bescheinigung über die Kassenprüfung');
  pdf.setAuthor(club[0]);
  let page = pdf.addPage([pageWidth, pageHeight]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const width = pageWidth - margin * 2;
  let y = pageHeight - margin;

  function ensure(height) {
    if (y >= margin + height) return;
    page = pdf.addPage([pageWidth, pageHeight]);
    y = pageHeight - margin;
  }

  function text(value, size, face = font, gap = 4) {
    const blocks = String(value).split('\n');
    for (let index = 0; index < blocks.length; index += 1) {
      for (const line of wrap(blocks[index], face, size, width)) {
        ensure(size + lead);
        y -= size + lead;
        if (line) page.drawText(line, { x: margin, y, size, font: face, color: ink });
      }
      if (index < blocks.length - 1) y -= 2;
    }
    y -= gap;
  }

  text('Bescheinigung über die Kassenprüfung', 15, bold, 10);
  text(
    `Die unterzeichnenden Kassenprüfer haben am ${certificate.examinedOn} die Kasse und die Buchführung des Vereins geprüft.`,
    12,
    font,
    8
  );
  for (const line of club) text(line, 13, bold, 1);
  y -= 10;
  text('Kassenprüfer', 12, bold, 3);
  for (const name of certificate.auditors) text(name, 12, font, 1);
  y -= 8;
  text(auditScope, 12, font, 10);
  text('Ergebnis', 12, bold, 3);
  if (certificate.clarification === 'ja') {
    text(auditClarificationLead, 12, font, 3);
    text(certificate.note, 12, font, 12);
  } else {
    text(auditConfirmation, 12, font, 12);
  }
  text(`Hamburg, ${certificate.examinedOn}`, 12, font, 8);

  const block = certificate.auditors.length * 58;
  if (pdf.getPageCount() === 1 && y > margin + block + 8) y = margin + block;
  for (const name of certificate.auditors) {
    ensure(58);
    y -= 20;
    page.drawLine({
      start: { x: margin, y },
      end: { x: margin + 240, y },
      thickness: 0.8,
      color: ink,
    });
    text(name, 12, font, 1);
    text('Unterschrift', 10, font, 8);
  }
  return pdf.save();
}
