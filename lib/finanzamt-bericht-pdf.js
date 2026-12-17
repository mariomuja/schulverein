import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { buildFinanzamtBerichtModel } from './finanzamt-bericht.mjs';

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 36;

/** White paper; dark-tone palette for strong contrast (no pastels). */
const paper = rgb(1, 1, 1);
/** Nearly black — figures, amounts, booking rows. */
const data = rgb(0.04, 0.05, 0.06);
/** Deep navy — legal / explanatory prose. */
const legal = rgb(0.07, 0.16, 0.34);
/** Midnight navy — section and document headings. */
const headingInk = rgb(0.05, 0.12, 0.26);
/** Chimney / Kaminrot — accent rules and table header bar. */
const kamin = rgb(0.42, 0.13, 0.12);
/** Dark slate — captions, meta. */
const caption = rgb(0.16, 0.2, 0.26);
/** Medium-dark rule — table row separators (readable on white). */
const rule = rgb(0.38, 0.4, 0.44);
/** Off-white text on dark table header. */
const onDark = rgb(0.96, 0.95, 0.93);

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

/** Small space before headings — scales slightly with level. */
function spaceBeforeHeading(size) {
  if (size >= 15) return 16;
  if (size >= 13) return 12;
  if (size >= 11) return 10;
  return 8;
}

/** Body / Fließtext: one size and leading for the whole document. */
const bodySize = 10;
const bodyLeading = bodySize + 4;
const metaSize = 9;
const tableSize = 9;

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

  function paintPaper() {
    page.drawRectangle({
      x: 0,
      y: 0,
      width: pageWidth,
      height: pageHeight,
      color: paper,
    });
  }

  paintPaper();

  function need(height) {
    if (y - height >= margin) return;
    page = pdf.addPage([pageWidth, pageHeight]);
    paintPaper();
    y = pageHeight - margin;
  }

  function newPage() {
    page = pdf.addPage([pageWidth, pageHeight]);
    paintPaper();
    y = pageHeight - margin;
  }

  function paragraph(value, size = bodySize, weight = font, color = data) {
    const leading = size === bodySize ? bodyLeading : size + 4;
    const lines = wrap(value, weight, size, contentWidth);
    for (const textLine of lines) {
      need(leading);
      page.drawText(pdfText(textLine), { x: margin, y, size, font: weight, color });
      y -= leading;
    }
  }

  /** Prose on one level: same font, size, and line spacing everywhere. */
  function body(value, color = data, weight = font) {
    paragraph(value, bodySize, weight, color);
  }

  function accentRule(thickness = 1.2) {
    need(10);
    page.drawLine({
      start: { x: margin, y: y + 2 },
      end: { x: margin + contentWidth, y: y + 2 },
      thickness,
      color: kamin,
    });
    y -= 8;
  }

  function heading(value, size = 14, { rule: withRule = false, spaceBefore = true } = {}) {
    const before = spaceBefore ? spaceBeforeHeading(size) : 0;
    need(before + size + (withRule ? 16 : 10));
    if (before) y -= before;
    page.drawText(pdfText(value), { x: margin, y, size, font: bold, color: headingInk });
    y -= size + 4;
    if (withRule) accentRule(size >= 14 ? 1.6 : 1.1);
    else y -= 4;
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
      color: kamin,
    });
    let x = margin;
    for (const column of columns) {
      const titleWidth = bold.widthOfTextAtSize(pdfText(column.title), 9);
      const titleX = column.align === 'right' ? x + column.width - titleWidth - 4 : x + 4;
      page.drawText(pdfText(column.title), { x: titleX, y, size: 9, font: bold, color: onDark });
      x += column.width;
    }
    y -= headerHeight;
    if (rows.length === 0) {
      paragraph('Keine Buchungen.', tableSize, font, caption);
      return;
    }
    for (const row of rows) {
      const purposeLines = wrap(row.purpose, font, tableSize, purposeWidth - 8);
      const rowHeight = Math.max(16, purposeLines.length * 12 + 4);
      need(rowHeight);
      x = margin;
      columns.forEach((column, index) => {
        if (index === 1) {
          purposeLines.forEach((purposeLine, lineIndex) => {
            page.drawText(pdfText(purposeLine), {
              x: x + 4,
              y: y - lineIndex * 12,
              size: tableSize,
              font,
              color: data,
            });
          });
        } else {
          const value = pdfText(index === 0 ? row.date : row.amount);
          const valueWidth = font.widthOfTextAtSize(value, tableSize);
          const valueX = column.align === 'right' ? x + column.width - valueWidth - 4 : x + 4;
          page.drawText(value, { x: valueX, y, size: tableSize, font, color: data });
        }
        x += column.width;
      });
      y -= rowHeight;
      page.drawLine({
        start: { x: margin, y: y + 6 },
        end: { x: margin + contentWidth, y: y + 6 },
        thickness: 0.6,
        color: rule,
      });
    }
    y -= 8;
  }

  heading(model.clubName, 16, { rule: true, spaceBefore: false });
  paragraph(`Erstellt am ${model.generatedOn} (Europe/Berlin)`, metaSize, font, caption);
  body(
    model.years.length
      ? `Berichtsjahre: ${model.years.join(', ')}`
      : 'Keine Berichtsjahre ausgewählt.',
    data,
    bold
  );
  y -= 4;
  for (const lineText of model.intro) body(lineText, legal);

  heading('Rechtsgrundlagen der Gemeinnützigkeit (absatzweise)', 14, { rule: true });
  body(
    'Nachfolgend die für die Freistellung einschlägigen Vorschriften mit kurzer Erläuterung der Einhaltung.',
    legal
  );
  for (const provision of model.statutoryProvisions ?? []) {
    heading(`${provision.cite} — ${provision.title}`, 11);
    body(`Anforderung: ${provision.requirement}`, legal);
    body(`Einhaltung: ${provision.compliance}`, legal);
  }

  for (const section of model.yearSections) {
    // Page break before each calendar year (FA report must not spill gaps; years start clean).
    newPage();
    heading(`Kalenderjahr ${section.year}`, 15, { rule: true, spaceBefore: false });
    const { jahresabschluss, taetigkeitsbericht, vermoegen } = section.chapters;

    if (jahresabschluss) {
      heading(jahresabschluss.title, 13);
      body(jahresabschluss.legal, legal);
      body(jahresabschluss.note, legal);
      need(8);
      y -= 8;
      body(`Einnahmen gesamt: ${jahresabschluss.incomeLabel}`, data, bold);
      body(`Ausgaben gesamt: ${jahresabschluss.expenseLabel}`, data, bold);
      body(`Überschuss / Fehlbetrag: ${jahresabschluss.surplusLabel}`, data, bold);
      if (jahresabschluss.hasVermogensverwaltung) {
        const ideell = jahresabschluss.ideell;
        const vv = jahresabschluss.vermoegensverwaltung;
        heading('Ideeller Bereich', 12);
        body(`Einnahmen: ${ideell.incomeLabel}`, data, bold);
        body(`Ausgaben: ${ideell.expenseLabel}`, data, bold);
        body(`Überschuss / Fehlbetrag: ${ideell.surplusLabel}`, data, bold);
        drawTable('Ideeller Bereich — Einnahmen', ideell.income);
        drawTable('Ideeller Bereich — Ausgaben', ideell.expenses);
        heading('Vermögensverwaltung (Zinsen)', 12);
        body(`Einnahmen: ${vv.incomeLabel}`, data, bold);
        body(`Ausgaben: ${vv.expenseLabel}`, data, bold);
        body(`Überschuss / Fehlbetrag: ${vv.surplusLabel}`, data, bold);
        drawTable('Vermögensverwaltung — Einnahmen', vv.income);
        drawTable('Vermögensverwaltung — Ausgaben', vv.expenses);
      } else {
        drawTable('Einnahmen', jahresabschluss.income);
        drawTable('Ausgaben', jahresabschluss.expenses);
      }
    }

    heading(taetigkeitsbericht.title, 13);
    body(taetigkeitsbericht.legal, legal);
    for (const lineText of taetigkeitsbericht.lines) body(lineText, data);

    heading(vermoegen.title, 13);
    body(vermoegen.legal, legal);
    body(vermoegen.note, legal);
    for (const summary of vermoegen.summaries) body(summary, data);
    if (vermoegen.accounts.length > 0) {
      body(
        `Vereinskonten: ${vermoegen.accounts.map((account) => account.label).join('; ')}.`,
        data
      );
      const active = vermoegen.accounts.filter((account) => account.hadBookings);
      if (active.length > 0) {
        body(
          `Mit Buchungen in ${section.year}: ${active.map((account) => account.label).join('; ')}.`,
          data
        );
      }
    }
    for (const lineText of vermoegen.mittelverwendung ?? []) body(lineText, data);
  }

  // Intentionally omit model.gaps / model.globalGaps — internal only, never for Finanzamt.

  return pdf.save();
}
