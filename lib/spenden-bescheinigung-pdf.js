import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { formatEuro } from './money.js';

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 42;
const ink = rgb(0.04, 0.05, 0.06);
const club = [
  'Schulverein des Gymnasiums Heidberg e.V.',
  'Fritz-Schumacher-Allee 200',
  '22417 Hamburg',
];
const liability = [
  'Wer vorsätzlich oder grob fahrlässig eine unrichtige Zuwendungsbestätigung erstellt oder veranlasst, dass Zuwendungen nicht zu den in der Zuwendungsbestätigung angegebenen steuerbegünstigten Zwecken verwendet werden, haftet für die entgangene Steuer (§ 10b Abs. 4 EStG, § 9 Abs. 3 KStG, § 9 Nr. 5 GewStG).',
  'Diese Bestätigung wird nicht als Nachweis für die steuerliche Berücksichtigung der Zuwendung anerkannt, wenn das Datum des Freistellungsbescheides länger als 5 Jahre bzw. das Datum der Feststellung der Einhaltung der satzungsmäßigen Voraussetzungen nach § 60a Abs. 1 AO länger als 3 Jahre seit Ausstellung des Bescheides zurückliegt (§ 63 Abs. 5 AO).',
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

export async function buildSpendenbescheinigungPdf(receipt) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Spendenbescheinigung');
  pdf.setAuthor(club[0]);
  const page = pdf.addPage([pageWidth, pageHeight]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const width = pageWidth - margin * 2;
  let y = pageHeight - margin;

  function text(value, size, face = font, gap = 3) {
    for (const line of wrap(value, face, size, width)) {
      y -= size + 2;
      page.drawText(line, { x: margin, y, size, font: face, color: ink });
    }
    y -= gap;
  }

  text('Aussteller (Bezeichnung und Anschrift der steuerbegünstigten Einrichtung)', 8, bold, 2);
  for (const line of club) text(line, 10, bold, 0);
  y -= 8;
  text('Bestätigung über Geldzuwendungen/Mitgliedsbeitrag', 11, bold, 1);
  text(
    'im Sinne des § 10b des Einkommensteuergesetzes an eine der in § 5 Abs. 1 Nr. 9 des Körperschaftsteuergesetzes bezeichneten Körperschaften, Personenvereinigungen oder Vermögensmassen',
    8,
    font,
    6
  );
  text('Name und Anschrift des Zuwendenden', 9, bold, 1);
  for (const line of receipt.donor) text(line, 10, font, 0);
  y -= 6;
  text(`Betrag der Zuwendung – in Ziffern – ${formatEuro(receipt.cents)} EUR`, 10, font, 1);
  text(`– in Buchstaben – ${receipt.words}`, 10, font, 1);
  text(`Tag der Zuwendung: ${receipt.donatedOn}`, 10, font, 4);
  text('Es handelt sich um den Verzicht auf Erstattung von Aufwendungen', 9, font, 2);
  const box = 8;
  let markX = margin;
  function choice(label, marked) {
    page.drawRectangle({
      x: markX,
      y: y - 1,
      width: box,
      height: box,
      borderWidth: 0.8,
      borderColor: ink,
    });
    if (marked) page.drawText('X', { x: markX + 1.4, y: y + 0.2, size: 8, font: bold, color: ink });
    const labelX = markX + box + 4;
    page.drawText(label, { x: labelX, y, size: 9, font, color: ink });
    markX = labelX + font.widthOfTextAtSize(label, 9) + 14;
  }
  choice('Ja', false);
  choice('Nein', true);
  y -= 16;
  text(
    `Es wird bestätigt, dass die Zuwendung nur zur Förderung ${receipt.purpose} verwendet wird.`,
    9,
    font,
    6
  );
  text(
    `Wir sind wegen Förderung der Erziehung, Volks- und Berufsbildung nach dem Freistellungsbescheid bzw. nach der Anlage zum Körperschaftsteuerbescheid des Finanzamtes Hamburg-Nord, StNr. 17/443/04365, vom ${receipt.exemptOn} für den letzten Veranlagungszeitraum ${receipt.period} nach § 5 Abs. 1 Nr. 9 des Körperschaftsteuergesetzes von der Körperschaftsteuer und nach § 3 Nr. 6 des Gewerbesteuergesetzes von der Gewerbesteuer befreit.`,
    9,
    font,
    10
  );
  text(`Hamburg, ${receipt.donatedOn}`, 10, font, 14);
  page.drawLine({
    start: { x: margin, y },
    end: { x: margin + 220, y },
    thickness: 0.6,
    color: ink,
  });
  y -= 12;
  text('Ort, Datum und Unterschrift des Zuwendungsempfängers', 8, font, 8);
  text('Hinweis:', 8, bold, 1);
  for (const paragraph of liability) text(paragraph, 7.5, font, 3);
  text(
    '034122 Bestätigung über Geldzuwendung / steuerbegünstigte Einrichtung / Verein (2013)',
    7,
    font,
    0
  );
  return pdf.save();
}
