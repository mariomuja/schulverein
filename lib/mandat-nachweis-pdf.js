import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 46;
const lead = 3;
const ink = rgb(0.04, 0.05, 0.06);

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

export async function buildMandatNachweisPdf(document) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(document.title);
  pdf.setAuthor(document.club[0]);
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

  for (const line of document.club) text(line, 12, bold, 1);
  y -= 10;
  text(document.title, 15, bold, 10);
  text(document.explanation, 11, font, 12);
  for (const line of document.facts) text(line, 11, font, 2);
  y -= 8;
  text('Wortlaut des erteilten Mandats', 12, bold, 6);
  text(document.mandateText, 11, font, 4);
  return pdf.save();
}
