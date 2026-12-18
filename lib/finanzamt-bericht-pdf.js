import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { buildFinanzamtBerichtModel } from './finanzamt-bericht.mjs';
import { closedSparkontoAccount, closedSparkontoNotice } from './ledger-view.mjs';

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
const noticeSize = 12;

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

  function heading(value, size = 14, { spaceBefore = true, keep = bodyLeading * 3 } = {}) {
    const before = spaceBefore ? spaceBeforeHeading(size) : 0;
    const block = before + size + 8 + keep;
    const contentHeight = pageHeight - margin * 2;
    if (y < pageHeight - margin - 0.5 && block <= contentHeight && y - block < margin) {
      newPage();
    }
    if (before && y < pageHeight - margin - 0.5) y -= before;
    page.drawText(pdfText(value), { x: margin, y, size, font: bold, color: headingInk });
    y -= size + 8;
  }

  /** Usable height still open on this page. */
  function roomLeft() {
    return y - margin;
  }

  /**
   * Start a chapter on the next page when the open space would only hold a small part of it.
   * A chapter that fits entirely in the open space stays on this page.
   */
  function placeChapter(height) {
    if (y >= pageHeight - margin - 0.5) return;
    if (roomLeft() >= height) return;
    const scantRoom = (pageHeight - margin * 2) / 3;
    if (roomLeft() < scantRoom) newPage();
  }

  function blockHeight(value, size = bodySize, weight = font) {
    const leading = size === bodySize ? bodyLeading : size + 4;
    return wrap(value, weight, size, contentWidth).length * leading;
  }

  function headingBlock(size) {
    return spaceBeforeHeading(size) + size + 8;
  }

  const bookingColumns = [
    { title: 'Datum', width: 64, key: 'date' },
    { title: 'Auszug Nr', width: 58, key: 'statement' },
    { title: 'Verwendungszweck', width: contentWidth - 64 - 58 - 88, key: 'purpose' },
    { title: 'Betrag', width: 88, align: 'right', key: 'amount' },
  ];
  const applicationColumns = [
    { title: 'Datum des Förderantrags', width: 72, key: 'date' },
    { title: 'Antragsteller', width: 110, key: 'applicant' },
    { title: 'Verwendungszweck', width: contentWidth - 72 - 110 - 78, key: 'purpose' },
    { title: 'Betrag', width: 78, align: 'right', key: 'amount' },
  ];

  function rowBlock(row, columns) {
    const cellLines = columns.map((column) =>
      wrap(row[column.key], font, tableSize, column.width - 8)
    );
    const rowHeight = Math.max(16, ...cellLines.map((lines) => lines.length * 12 + 4));
    return { cellLines, rowHeight };
  }

  function tableHeight(rows, columns) {
    const headerLines = columns.map((column) => wrap(column.title, bold, 8, column.width - 8));
    const lineCount = Math.max(1, ...headerLines.map((lines) => lines.length));
    let height = headingBlock(12) + (lineCount - 1) * 11 + 18;
    if (rows.length === 0) return height + blockHeight('Keine Buchungen.', tableSize);
    for (const row of rows) height += rowBlock(row, columns).rowHeight;
    return height + 8;
  }

  function provisionHeight(provision) {
    return (
      headingBlock(11) +
      blockHeight(`Anforderung: ${provision.requirement}`) +
      blockHeight(`Einhaltung: ${provision.compliance}`)
    );
  }

  function showsBookingTable(rows, transfers) {
    return rows.length > 0 || transfers.length === 0;
  }

  function accountHeight(account) {
    const transfers = account.transfers ?? [];
    const notice =
      String(account.accountNumber) === closedSparkontoAccount
        ? blockHeight(closedSparkontoNotice, noticeSize, bold)
        : 0;
    let height =
      headingBlock(12) +
      notice +
      blockHeight(`Einnahmen: ${account.incomeLabel}`, bodySize, bold) +
      blockHeight(`Ausgaben: ${account.expenseLabel}`, bodySize, bold) +
      (account.openedLabel ? blockHeight(account.openedLabel, bodySize, bold) : 0) +
      (account.closingLabel ? blockHeight(account.closingLabel, bodySize, bold) : 0);
    for (const row of transfers) height += blockHeight(row.note);
    if (showsBookingTable(account.income, transfers)) {
      height += tableHeight(account.income, bookingColumns);
    }
    if (showsBookingTable(account.expenses, transfers)) {
      height += tableHeight(account.expenses, bookingColumns);
    }
    return height;
  }

  function taetigkeitHeight(chapter) {
    let height = headingBlock(13) + blockHeight(chapter.legal);
    for (const lineText of chapter.lines) height += blockHeight(lineText);
    if (chapter.rows.length > 0) height += tableHeight(chapter.rows, applicationColumns);
    return height;
  }

  function drawTable(title, rows, columns) {
    const headerLines = columns.map((column) => wrap(column.title, bold, 8, column.width - 8));
    const lineCount = Math.max(1, ...headerLines.map((lines) => lines.length));
    const headerHeight = lineCount * 11 + 8;
    const companion = rows.length === 0 ? tableSize + 4 : rowBlock(rows[0], columns).rowHeight;
    heading(title, 12, { keep: headerHeight + 8 + companion });
    need(headerHeight + 8);
    const rectBottom = y - (lineCount - 1) * 11 - 6;
    page.drawRectangle({
      x: margin,
      y: rectBottom,
      width: contentWidth,
      height: headerHeight,
      color: kamin,
    });
    let x = margin;
    headerLines.forEach((lines, index) => {
      const column = columns[index];
      lines.forEach((line, lineIndex) => {
        const titleWidth = bold.widthOfTextAtSize(pdfText(line), 8);
        const titleX = column.align === 'right' ? x + column.width - titleWidth - 4 : x + 4;
        page.drawText(pdfText(line), {
          x: titleX,
          y: y - lineIndex * 11,
          size: 8,
          font: bold,
          color: onDark,
        });
      });
      x += column.width;
    });
    y = rectBottom - 12;
    if (rows.length === 0) {
      paragraph('Keine Buchungen.', tableSize, font, caption);
      return;
    }
    for (const row of rows) {
      const { cellLines, rowHeight } = rowBlock(row, columns);
      need(rowHeight);
      x = margin;
      columns.forEach((column, index) => {
        const lines = cellLines[index];
        if (column.align === 'right' && lines.length === 1) {
          const value = pdfText(lines[0]);
          const valueWidth = font.widthOfTextAtSize(value, tableSize);
          page.drawText(value, {
            x: x + column.width - valueWidth - 4,
            y,
            size: tableSize,
            font,
            color: data,
          });
        } else {
          lines.forEach((line, lineIndex) => {
            page.drawText(pdfText(line), {
              x: x + 4,
              y: y - lineIndex * 12,
              size: tableSize,
              font,
              color: data,
            });
          });
        }
        x += column.width;
      });
      y -= rowHeight;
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
    placeChapter(provisionHeight(provision));
    heading(`${provision.cite} — ${provision.title}`, 11);
    body(`Anforderung: ${provision.requirement}`, legal);
    body(`Einhaltung: ${provision.compliance}`, legal);
  }

  for (const section of model.yearSections) {
    // Page break before each calendar year (FA report must not spill gaps; years start clean).
    newPage();
    heading(`Kalenderjahr ${section.year}`, 15, { rule: true, spaceBefore: false });
    const { jahresabschluss, taetigkeitsbericht } = section.chapters;

    if (jahresabschluss) {
      heading(jahresabschluss.title, 13);
      body(jahresabschluss.legal, legal);
      body(jahresabschluss.note, legal);
      need(8);
      y -= 8;
      body(`Einnahmen gesamt: ${jahresabschluss.incomeLabel}`, data, bold);
      body(`Ausgaben gesamt: ${jahresabschluss.expenseLabel}`, data, bold);
      body(`Überschuss / Fehlbetrag: ${jahresabschluss.surplusLabel}`, data, bold);
      for (const account of jahresabschluss.accounts) {
        placeChapter(accountHeight(account));
        heading(account.label, 12);
        if (account.openedLabel) body(account.openedLabel, data, bold);
        if (String(account.accountNumber) === closedSparkontoAccount) {
          paragraph(closedSparkontoNotice, noticeSize, bold, data);
        }
        body(`Einnahmen: ${account.incomeLabel}`, data, bold);
        body(`Ausgaben: ${account.expenseLabel}`, data, bold);
        if (account.closingLabel) body(account.closingLabel, data, bold);
        for (const row of account.transfers ?? []) body(row.note, data);
        const transfers = account.transfers ?? [];
        if (showsBookingTable(account.income, transfers)) {
          drawTable('Einnahmen', account.income, bookingColumns);
        }
        if (showsBookingTable(account.expenses, transfers)) {
          placeChapter(tableHeight(account.expenses, bookingColumns));
          drawTable('Ausgaben', account.expenses, bookingColumns);
        }
      }
    }

    placeChapter(taetigkeitHeight(taetigkeitsbericht));
    heading(taetigkeitsbericht.title, 13);
    body(taetigkeitsbericht.legal, legal);
    for (const lineText of taetigkeitsbericht.lines) body(lineText, data);
    if (taetigkeitsbericht.rows.length > 0) {
      placeChapter(tableHeight(taetigkeitsbericht.rows, applicationColumns));
      drawTable('Förderanträge', taetigkeitsbericht.rows, applicationColumns);
    }
  }

  // Intentionally omit model.gaps / model.globalGaps — internal only, never for Finanzamt.

  return pdf.save();
}
