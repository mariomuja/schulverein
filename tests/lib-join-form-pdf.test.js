import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildJoinFormPdf } from '../lib/join-form-pdf.js';

async function pdfText(data) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({
    data: Uint8Array.from(data),
    isEvalSupported: false,
    useWorkerFetch: false,
  }).promise;
  const page = await doc.getPage(1);
  const content = await page.getTextContent();
  return { pages: doc.numPages, text: content.items.map((item) => item.str).join(' ') };
}

describe('beitrittsformular', () => {
  it('fragt nur Kontoinhaber, E-Mail und IBAN ab', async () => {
    const built = await pdfText(await buildJoinFormPdf());
    const offered = await pdfText(readFileSync('public/join/beitrittserklaerung.pdf'));
    for (const result of [built, offered]) {
      expect(result.pages).toBe(1);
      expect(result.text).toContain('Beitrittserklärung');
      expect(result.text).toContain('Antragsteller/Mitglied (Elternteil/Eltern)');
      expect(result.text).toContain('Kontoinhaber:');
      expect(result.text).toContain('E-Mail*:');
      expect(result.text).toContain('IBAN:');
      expect(result.text).toContain('DE64ZZZ00000104062');
      expect(result.text).toContain('Ort, Datum, Unterschrift (Kontoinhaber)');
      expect(result.text).not.toContain('Kind/Kinder');
      expect(result.text).not.toContain('Telefon');
      expect(result.text).not.toContain('Straße');
      expect(result.text).not.toContain('Hausnummer');
      expect(result.text).not.toContain('PLZ');
      expect(result.text).not.toContain('Name der Bank');
      expect(result.text).not.toContain('BIC');
      expect(result.text).not.toContain('Name, Vorname');
      expect(result.text).not.toContain('falls abweichend');
    }
  });
});
