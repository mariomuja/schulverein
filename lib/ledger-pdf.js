import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  ledgerAccountLabel,
  ledgerAmountLabel,
  ledgerDateLabel,
  ledgerPurposeLabel,
  ledgerSummaryLines,
  sortLedgerEntries,
  statementNumberLabel,
} from './ledger-view.mjs';

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 36;
const ink = rgb(0.13, 0.15, 0.16);
const muted = rgb(0.29, 0.33, 0.36);
const line = rgb(0.87, 0.89, 0.9);
const headerFill = rgb(0.945, 0.953, 0.961);

export function ledgerReportSections(entries, balances = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const row = (entry) => ({
    date: ledgerDateLabel(entry.bookedOn),
    statement: statementNumberLabel(entry.statementNumber),
    purpose: ledgerPurposeLabel(entry.purpose),
    amount: ledgerAmountLabel(entry.amountCents),
  });
  const numbers = [...new Set(list.map((entry) => String(entry.accountNumber ?? '')))];
  numbers.sort((left, right) => left.localeCompare(right, 'de', { numeric: true }));
  const accounts = numbers.map((accountNumber) => {
    const rows = list.filter((entry) => String(entry.accountNumber ?? '') === accountNumber);
    return {
      accountNumber,
      label: ledgerAccountLabel(accountNumber) || accountNumber,
      income: sortLedgerEntries(
        rows.filter((entry) => entry.kind === 'income'),
        'date',
        'desc'
      ).map(row),
      expenses: sortLedgerEntries(
        rows.filter((entry) => entry.kind === 'expense'),
        'date',
        'desc'
      ).map(row),
    };
  });
  return {
    summaries: ledgerSummaryLines(balances),
    accounts,
  };
}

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

export async function buildLedgerPdf(entries, balances = {}) {
  const sections = ledgerReportSections(entries, balances);
  const pdf = await PDFDocument.create();
  pdf.setTitle('Einnahmen und Ausgaben');
  pdf.setAuthor('Schulverein des Gymnasiums Heidberg e.V.');
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const contentWidth = pageWidth - margin * 2;
  const dateWidth = 64;
  const statementWidth = 58;
  const amountWidth = 88;
  const purposeWidth = contentWidth - dateWidth - statementWidth - amountWidth;
  const columns = [
    { title: 'Datum', width: dateWidth },
    { title: 'Auszug Nr', width: statementWidth },
    { title: 'Verwendungszweck', width: purposeWidth },
    { title: 'Betrag', width: amountWidth, align: 'right' },
  ];

  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  function need(height) {
    if (y - height >= margin) return;
    page = pdf.addPage([pageWidth, pageHeight]);
    y = pageHeight - margin;
  }

  function freshPage() {
    page = pdf.addPage([pageWidth, pageHeight]);
    y = pageHeight - margin;
  }

  function text(value, x, size, weight, color = ink) {
    page.drawText(pdfText(value), { x, y, size, font: weight, color });
  }

  text('Einnahmen und Ausgaben', margin, 16, bold);
  y -= 22;
  for (const summary of sections.summaries) {
    need(16);
    text(summary, margin, 10, font);
    y -= 14;
  }
  y -= 8;

  function drawTable(title, rows) {
    need(28);
    text(title, margin, 13, bold);
    y -= 18;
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
      need(16);
      text('Keine Buchungen.', margin + 4, 9, font, muted);
      y -= 16;
      return;
    }
    for (const row of rows) {
      const purposeLines = wrap(row.purpose, font, 9, purposeWidth - 8);
      const rowHeight = Math.max(16, purposeLines.length * 12 + 4);
      need(rowHeight);
      const values = [row.date, row.statement, purposeLines, row.amount];
      x = margin;
      columns.forEach((column, index) => {
        if (index === 2) {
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
          const value = pdfText(values[index]);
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
    y -= 10;
  }

  sections.accounts.forEach((account, index) => {
    if (index > 0) freshPage();
    text(account.label || account.accountNumber, margin, 14, bold);
    y -= 20;
    drawTable('Einnahmen', account.income);
    drawTable('Ausgaben', account.expenses);
  });
  return pdf.save();
}
