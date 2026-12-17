import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { buildFinanzamtBerichtModel } from './finanzamt-bericht.mjs';

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 36;
const ink = rgb(0.13, 0.15, 0.16);
const muted = rgb(0.29, 0.33, 0.36);
const line = rgb(0.87, 0.89, 0.9);
const headerFill = rgb(0.945, 0.953, 0.961);

function pdfText(value) {
  return String(value ?? '').replace(/[^\u0000-\u00FF]/g, ' '); // eslint-disable-line no-control-regex
}

function wrap(text, font, size, maxWidth) {
  const words = pdfText(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      current = word;
      continue;
    }
    let chunk = '';
    for (const char of word) {
      const grown = chunk + char;
      if (font.widthOfTextAtSize(grown, size) <= maxWidth) chunk = grown;
      else {
        if (chunk) lines.push(chunk);
        chunk = char;
      }
    }
    current = chunk;
  }
  if (current) lines.push(current);
  return lines;
}

export async function buildFinanzamtBerichtPdf(input) {
  const model = buildFinanzamtBerichtModel(input);
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Freistellung Bericht ${model.years.join('-') || 'ohne-Jahre'}`);
  pdf.setAuthor(model.clubName);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const contentWidth = pageWidth - margin * 2;

  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  function need(height) {
    if (y - height >= margin) return;
    page = pdf.addPage([pageWidth, pageHeight]);
    y = pageHeight - margin;
  }

  function paragraph(value, size = 10, weight = font, color = ink) {
    const lines = wrap(value, weight, size, contentWidth);
    for (const textLine of lines) {
      need(size + 4);
      page.drawText(pdfText(textLine), { x: margin, y, size, font: weight, color });
      y -= size + 4;
    }
  }

  function heading(value, size = 14) {
    need(size + 10);
    page.drawText(pdfText(value), { x: margin, y, size, font: bold, color: ink });
    y -= size + 8;
  }

  function drawTable(title, rows) {
    heading(title, 12);
    const dateWidth = 72;
    const amountWidth = 92;
    const purposeWidth = contentWidth - dateWidth - amountWidth;
    const columns = [
      { title: 'Datum', width: dateWidth },
      { title: 'Verwendungszweck', width: purposeWidth },
      { title: 'Betrag', width: amountWidth, align: 'right' },
    ];
    const headerHeight = 18;
    need(headerHeight + 8);
    page.drawRectangle({
      x: margin,
      y: y - 4,
      width: contentWidth,
      height: headerHeight,
      color: headerFill,
    });
    let x = margin;
    for (const column of columns) {
      const titleWidth = bold.widthOfTextAtSize(pdfText(column.title), 9);
      const titleX = column.align === 'right' ? x + column.width - titleWidth - 4 : x + 4;
      page.drawText(pdfText(column.title), { x: titleX, y, size: 9, font: bold, color: ink });
      x += column.width;
    }
    y -= headerHeight;
    if (rows.length === 0) {
      paragraph('Keine Buchungen.', 9, font, muted);
      return;
    }
    for (const row of rows) {
      const purposeLines = wrap(row.purpose, font, 9, purposeWidth - 8);
      const rowHeight = Math.max(16, purposeLines.length * 12 + 4);
      need(rowHeight);
      x = margin;
      columns.forEach((column, index) => {
        if (index === 1) {
          purposeLines.forEach((purposeLine, lineIndex) => {
            page.drawText(pdfText(purposeLine), {
              x: x + 4,
              y: y - lineIndex * 12,
              size: 9,
              font,
              color: ink,
            });
          });
        } else {
          const value = pdfText(index === 0 ? row.date : row.amount);
          const valueWidth = font.widthOfTextAtSize(value, 9);
          const valueX = column.align === 'right' ? x + column.width - valueWidth - 4 : x + 4;
          page.drawText(value, { x: valueX, y, size: 9, font, color: ink });
        }
        x += column.width;
      });
      y -= rowHeight;
      page.drawLine({
        start: { x: margin, y: y + 6 },
        end: { x: margin + contentWidth, y: y + 6 },
        thickness: 0.4,
        color: line,
      });
    }
    y -= 8;
  }

  heading(model.clubName, 16);
  paragraph(`Erstellt am ${model.generatedOn} (Europe/Berlin)`, 9, font, muted);
  paragraph(
    model.years.length
      ? `Berichtsjahre: ${model.years.join(', ')}`
      : 'Keine Berichtsjahre ausgewählt.',
    10,
    bold
  );
  y -= 4;
  for (const lineText of model.intro) paragraph(lineText, 10);

  for (const section of model.yearSections) {
    need(40);
    y -= 6;
    heading(`Kalenderjahr ${section.year}`, 15);
    const { jahresabschluss, taetigkeitsbericht, vermoegen } = section.chapters;

    heading(jahresabschluss.title, 13);
    paragraph(jahresabschluss.legal, 9, font, muted);
    paragraph(jahresabschluss.note, 9, font, muted);
    paragraph(`Einnahmen gesamt: ${jahresabschluss.incomeLabel}`, 10, bold);
    paragraph(`Ausgaben gesamt: ${jahresabschluss.expenseLabel}`, 10, bold);
    paragraph(`Überschuss / Fehlbetrag: ${jahresabschluss.surplusLabel}`, 10, bold);
    drawTable('Einnahmen', jahresabschluss.income);
    drawTable('Ausgaben', jahresabschluss.expenses);

    heading(taetigkeitsbericht.title, 13);
    paragraph(taetigkeitsbericht.legal, 9, font, muted);
    for (const lineText of taetigkeitsbericht.lines) paragraph(lineText, 10);

    heading(vermoegen.title, 13);
    paragraph(vermoegen.legal, 9, font, muted);
    paragraph(vermoegen.note, 9, font, muted);
    for (const summary of vermoegen.summaries) paragraph(summary, 10);
    if (vermoegen.accounts.length > 0) {
      paragraph(
        `Konten mit Buchungen in ${section.year}: ${vermoegen.accounts.map((account) => account.label).join('; ')}`,
        10
      );
    }

    heading(`Hinweise / Datenlücken ${section.year}`, 12);
    for (const gap of section.gaps) paragraph(`• ${gap}`, 9, font, muted);
  }

  heading('Gesamthinweise für die Freistellung', 13);
  for (const gap of model.globalGaps) paragraph(`• ${gap}`, 10, font, muted);

  return pdf.save();
}
