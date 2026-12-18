import { describe, expect, it } from 'vitest';
import { donationReceipt, euroInWords } from '../lib/spenden-bescheinigung.mjs';
import { buildSpendenbescheinigungPdf } from '../lib/spenden-bescheinigung-pdf.js';

const base = {
  donor: 'Ada Beispiel\nWeg 1\n\n22417 Hamburg',
  donatedOn: '2026-03-01',
  purpose: 'Schulbücher',
  amount: '25,50',
  exemptOn: '2025-11-02',
  period: '2024',
};

describe('spendenbescheinigung', () => {
  it('nennt den Betrag in Buchstaben', () => {
    expect(euroInWords(0)).toBe('');
    expect(euroInWords(1.5)).toBe('');
    expect(euroInWords(100_000_000)).toBe('');
    expect(euroInWords(1)).toBe('ein Cent');
    expect(euroInWords(2)).toBe('zwei Cent');
    expect(euroInWords(100)).toBe('ein Euro');
    expect(euroInWords(101)).toBe('ein Euro und ein Cent');
    expect(euroInWords(150)).toBe('ein Euro und fünfzig Cent');
    expect(euroInWords(200)).toBe('zwei Euro');
    expect(euroInWords(201)).toBe('zwei Euro und ein Cent');
    expect(euroInWords(2550)).toBe('fünfundzwanzig Euro und fünfzig Cent');
    expect(euroInWords(2000)).toBe('zwanzig Euro');
    expect(euroInWords(2100)).toBe('einundzwanzig Euro');
    expect(euroInWords(10_000)).toBe('einhundert Euro');
    expect(euroInWords(20_000)).toBe('zweihundert Euro');
    expect(euroInWords(10_100)).toBe('einhundertein Euro');
    expect(euroInWords(25_000)).toBe('zweihundertfünfzig Euro');
    expect(euroInWords(100_000)).toBe('eintausend Euro');
    expect(euroInWords(100_100)).toBe('eintausendein Euro');
    expect(euroInWords(200_000)).toBe('zweitausend Euro');
    expect(euroInWords(200_100)).toBe('zweitausendein Euro');
    expect(euroInWords(132_200)).toBe('eintausenddreihundertzweiundzwanzig Euro');
    expect(euroInWords(99_999_999)).toContain('Euro');
  });

  it('prüft die Angaben und übernimmt den Verein nicht vom Spender', () => {
    expect(donationReceipt(null).error).toBe('Name und Anschrift des Spenders fehlen.');
    expect(donationReceipt({ ...base, donor: '   \n  ' }).error).toBe(
      'Name und Anschrift des Spenders fehlen.'
    );
    expect(donationReceipt({ ...base, donor: 'a\nb\nc\nd\ne' }).error).toBe(
      'Die Anschrift des Spenders ist zu lang.'
    );
    expect(donationReceipt({ ...base, donor: 'x'.repeat(81) }).error).toBe(
      'Die Anschrift des Spenders ist zu lang.'
    );
    expect(donationReceipt({ ...base, donatedOn: undefined }).error).toBe(
      'Das Datum der Zuwendung fehlt oder ist ungültig.'
    );
    expect(donationReceipt({ ...base, donatedOn: '01.03.2026' }).error).toBe(
      'Das Datum der Zuwendung fehlt oder ist ungültig.'
    );
    expect(donationReceipt({ ...base, donatedOn: '2026-02-31' }).error).toBe(
      'Das Datum der Zuwendung fehlt oder ist ungültig.'
    );
    expect(donationReceipt({ ...base, donatedOn: '1899-01-01' }).error).toBe(
      'Das Datum der Zuwendung fehlt oder ist ungültig.'
    );
    expect(donationReceipt({ ...base, donatedOn: '2101-01-01' }).error).toBe(
      'Das Datum der Zuwendung fehlt oder ist ungültig.'
    );
    expect(donationReceipt({ ...base, purpose: undefined }).error).toBe(
      'Der Verwendungszweck fehlt.'
    );
    expect(donationReceipt({ ...base, purpose: '  ' }).error).toBe('Der Verwendungszweck fehlt.');
    expect(donationReceipt({ ...base, purpose: 'x'.repeat(141) }).error).toBe(
      'Der Verwendungszweck ist zu lang.'
    );
    expect(donationReceipt({ ...base, amount: '0,00' }).error).toBe(
      'Der Betrag fehlt oder ist ungültig.'
    );
    expect(donationReceipt({ ...base, amount: '1.000.000,00' }).error).toBe(
      'Der Betrag fehlt oder ist ungültig.'
    );
    expect(donationReceipt({ ...base, exemptOn: 'gestern' }).error).toBe(
      'Das Datum des Freistellungsbescheids fehlt oder ist ungültig.'
    );
    expect(donationReceipt({ ...base, period: undefined }).error).toBe(
      'Der letzte Veranlagungszeitraum fehlt oder ist zu lang.'
    );
    expect(donationReceipt({ ...base, period: ' ' }).error).toBe(
      'Der letzte Veranlagungszeitraum fehlt oder ist zu lang.'
    );
    expect(donationReceipt({ ...base, period: 'x'.repeat(21) }).error).toBe(
      'Der letzte Veranlagungszeitraum fehlt oder ist zu lang.'
    );

    const result = donationReceipt(base);
    expect(result.receipt).toMatchObject({
      donor: ['Ada Beispiel', 'Weg 1', '22417 Hamburg'],
      donatedOn: '01.03.2026',
      purpose: 'Schulbücher',
      cents: 2550,
      words: 'fünfundzwanzig Euro und fünfzig Cent',
      exemptOn: '02.11.2025',
      period: '2024',
    });
  });

  it('schreibt die Bescheinigung auf eine Seite', async () => {
    const longPurpose = 'X'.repeat(140);
    const bytes = await buildSpendenbescheinigungPdf(donationReceipt(base).receipt);
    const wide = await buildSpendenbescheinigungPdf(
      donationReceipt({ ...base, purpose: longPurpose, amount: '1.322,00' }).receipt
    );
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    async function read(data) {
      const doc = await pdfjs.getDocument({
        data: Uint8Array.from(data),
        isEvalSupported: false,
        useWorkerFetch: false,
      }).promise;
      expect(doc.numPages).toBe(1);
      const page = await doc.getPage(1);
      const content = await page.getTextContent();
      const text = content.items.map((item) => item.str).join(' ');
      const lowest = Math.min(...content.items.map((item) => item.transform[5]));
      expect(lowest).toBeGreaterThan(24);
      return text;
    }
    const text = await read(bytes);
    expect(text).toContain('Schulverein des Gymnasiums Heidberg e.V.');
    expect(text).toContain('Fritz-Schumacher-Allee 200');
    expect(text).toContain('Ada Beispiel');
    expect(text).toContain('25,50 EUR');
    expect(text).toContain('fünfundzwanzig Euro und fünfzig Cent');
    expect(text).toContain('01.03.2026');
    expect(text).toContain('Schulbücher');
    expect(text).toContain('Finanzamtes Hamburg-Nord');
    expect(text).toContain('17/443/04365');
    expect(text).toContain('02.11.2025');
    expect(text).toContain('Veranlagungszeitraum 2024');
    expect(text).toContain('Ja');
    expect(text).toContain('Nein');
    expect(text).toContain('X');
    expect(text).toContain('§ 10b Abs. 4 EStG');
    expect(text).toContain('§ 63 Abs. 5 AO');
    expect(text).toContain('034122');
    const wideText = await read(wide);
    expect(wideText.replaceAll(' ', '')).toContain(longPurpose);
    expect(wideText).toContain('eintausenddreihundertzweiundzwanzig Euro');
  });
});
