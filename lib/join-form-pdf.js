import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 36;
const ink = rgb(0.08, 0.08, 0.08);
const red = rgb(0.75, 0.12, 0.16);
const blue = rgb(0.12, 0.28, 0.55);
const line = rgb(0.55, 0.55, 0.55);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const sepaText =
  'Ich/wir ermächtige(n) den Schulverein des Gymnasiums Heidberg e.V., Zahlungen von meinem/unserem Konto mittels Lastschrift einzuziehen (unsere Gläubiger-Identifikationsnummer: DE64ZZZ00000104062). Zugleich weise(n) ich/wir mein/unser Kreditinstitut an, die vom Schulverein des Gymnasiums Heidberg e.V. auf mein/unser Konto gezogenen Lastschriften einzulösen. Ich kann/Wir können innerhalb von acht Wochen, beginnend mit dem Belastungsdatum, die Erstattung des belasteten Betrages verlangen. Es gelten dabei die mit meinem/unserem Kreditinstitut vereinbarten Bedingungen.';

function wrap(text, font, size, maxWidth) {
  const lines = [];
  let current = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const next = current ? `${current} ${word}` : word;
    if (!current || font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
    else {
      lines.push(current);
      current = word;
    }
  }
  lines.push(current);
  return lines;
}

function field(page, font, label, x, y, width) {
  page.drawText(label, { x, y: y - 12, size: 11, font, color: ink });
  page.drawRectangle({
    x,
    y: y - 36,
    width,
    height: 20,
    borderColor: line,
    borderWidth: 0.8,
  });
  return y - 46;
}

/** Papierformular für den Beitritt, wenn das Online-Verfahren nicht genutzt wird. */
export async function buildJoinFormPdf() {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Beitrittserklärung');
  pdf.setAuthor('Schulverein des Gymnasiums Heidberg e.V.');
  const page = pdf.addPage([pageWidth, pageHeight]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const width = pageWidth - margin * 2;
  const logo = await pdf.embedPng(readFileSync(join(root, 'public', 'logo.png')));
  const logoWidth = 168;
  const logoHeight = (logo.height / logo.width) * logoWidth;

  page.drawImage(logo, {
    x: margin,
    y: pageHeight - 28 - logoHeight,
    width: logoWidth,
    height: logoHeight,
  });

  const boxWidth = 148;
  const boxX = pageWidth - margin - boxWidth;
  const boxTop = pageHeight - 36;
  page.drawRectangle({
    x: boxX,
    y: boxTop - 52,
    width: boxWidth,
    height: 52,
    borderColor: blue,
    borderWidth: 1.2,
  });
  page.drawText('Mitgliedsnummer:', {
    x: boxX + 8,
    y: boxTop - 16,
    size: 10,
    font: bold,
    color: blue,
  });
  page.drawText('(wird vom Verein ausgefüllt)', {
    x: boxX + 8,
    y: boxTop - 32,
    size: 8,
    font,
    color: blue,
  });

  let y = pageHeight - 36 - logoHeight - 14;
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageWidth - margin, y },
    thickness: 1.4,
    color: red,
  });

  y -= 28;
  page.drawText('Beitrittserklärung', { x: margin, y, size: 18, font: bold, color: ink });
  y -= 18;
  for (const lineText of wrap(
    'Bitte in Druckbuchstaben schreiben und den vollständig ausgefüllten Antrag im Sekretariat abgeben!',
    font,
    10,
    width
  )) {
    page.drawText(lineText, { x: margin, y, size: 10, font, color: ink });
    y -= 13;
  }
  for (const lineText of wrap(
    'Der Beitrag ist unabhängig von der Zahl der Kinder am Gymnasium Heidberg.',
    font,
    10,
    width
  )) {
    page.drawText(lineText, { x: margin, y, size: 10, font, color: ink });
    y -= 13;
  }
  for (const lineText of wrap(
    'Mit Ihrer Unterschrift bestätigen Sie, die Satzung des Vereins anzuerkennen und stimmen der Verarbeitung ihrer Daten gemäß unserer Datenschutzerklärung zu.',
    font,
    10,
    width
  )) {
    page.drawText(lineText, { x: margin, y, size: 10, font, color: ink });
    y -= 13;
  }

  y -= 10;
  page.drawText('Antragsteller/Mitglied (Elternteil/Eltern)', {
    x: margin,
    y,
    size: 12,
    font: bold,
    color: ink,
  });
  y -= 8;
  y = field(page, font, 'Kontoinhaber:', margin, y, width);
  y = field(page, font, 'E-Mail*:', margin, y, width);
  y -= 4;
  page.drawText('(* : freiwillige Angabe)', { x: margin, y, size: 8, font, color: ink });

  y -= 16;
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageWidth - margin, y },
    thickness: 1,
    color: ink,
  });

  y -= 20;
  page.drawText('Ich zahle pro Schuljahr einen Beitrag von:', {
    x: margin,
    y,
    size: 11,
    font: bold,
    color: ink,
  });
  y -= 22;
  const checks = [
    ['22,00 €', '(Mindestbeitrag)'],
    ['25,00 €', '(empfohlen)'],
    ['oder: ________ €', '(freiwillig höherer Beitrag)'],
  ];
  for (const [amount, note] of checks) {
    page.drawRectangle({
      x: margin,
      y: y - 3,
      width: 11,
      height: 11,
      borderColor: ink,
      borderWidth: 0.9,
    });
    page.drawText(amount, { x: margin + 18, y, size: 11, font: bold, color: ink });
    page.drawText(note, {
      x: margin + 18 + bold.widthOfTextAtSize(amount, 11) + 8,
      y,
      size: 10,
      font,
      color: ink,
    });
    y -= 20;
  }

  y -= 18;
  page.drawLine({
    start: { x: margin, y },
    end: { x: margin + 220, y },
    thickness: 0.8,
    color: ink,
  });
  page.drawLine({
    start: { x: margin + 260, y },
    end: { x: pageWidth - margin, y },
    thickness: 0.8,
    color: ink,
  });
  page.drawText('Ort, Datum', { x: margin, y: y - 14, size: 10, font, color: ink });
  page.drawText('Unterschrift', { x: margin + 260, y: y - 14, size: 10, font, color: ink });

  y -= 36;
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageWidth - margin, y },
    thickness: 1,
    color: ink,
  });

  y -= 20;
  page.drawText('SEPA-Lastschriftmandat', { x: margin, y, size: 12, font: bold, color: ink });
  y -= 16;
  for (const lineText of wrap(sepaText, font, 9, width)) {
    page.drawText(lineText, { x: margin, y, size: 9, font, color: ink });
    y -= 12;
  }

  y -= 4;
  y = field(page, font, 'IBAN:', margin, y, width);

  y -= 10;
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageWidth - margin, y },
    thickness: 0.8,
    color: ink,
  });
  page.drawText('Ort, Datum, Unterschrift (Kontoinhaber)', {
    x: margin,
    y: y - 14,
    size: 10,
    font,
    color: ink,
  });

  const footerY = 36;
  page.drawLine({
    start: { x: margin, y: footerY + 22 },
    end: { x: pageWidth - margin, y: footerY + 22 },
    thickness: 0.6,
    color: line,
  });
  const footer =
    'Schulverein des Gymnasiums Heidberg e.V. | Gymnasium Heidberg | Fritz-Schumacher-Allee 200 | D-22417 Hamburg';
  const footerWidth = font.widthOfTextAtSize(footer, 8);
  page.drawText(footer, {
    x: (pageWidth - footerWidth) / 2,
    y: footerY + 8,
    size: 8,
    font,
    color: ink,
  });
  const mail = 'schulverein@gymnasium-heidberg.de';
  const mailWidth = font.widthOfTextAtSize(mail, 8);
  page.drawText(mail, {
    x: (pageWidth - mailWidth) / 2,
    y: footerY - 4,
    size: 8,
    font,
    color: ink,
  });

  return pdf.save();
}
