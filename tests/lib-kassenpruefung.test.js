import { describe, expect, it } from 'vitest';
import {
  auditClarificationLead,
  auditConfirmation,
  cashAuditCertificate,
} from '../lib/kassenpruefung.mjs';
import { buildKassenpruefungPdf } from '../lib/kassenpruefung-pdf.js';

const base = {
  examinedOn: '2026-03-18',
  auditors: 'Erika Beispiel\nMax Beispiel',
  clarification: 'nein',
};

describe('kassenprüfung', () => {
  it('prüft Datum, Prüfer und Klärungsbedarf', () => {
    expect(cashAuditCertificate().error).toBe('Das Datum der Prüfung fehlt oder ist ungültig.');
    expect(cashAuditCertificate({ examinedOn: '18.03.2026' }).error).toBe(
      'Das Datum der Prüfung fehlt oder ist ungültig.'
    );
    expect(cashAuditCertificate({ examinedOn: '1980-01-01' }).error).toBe(
      'Das Datum der Prüfung fehlt oder ist ungültig.'
    );
    expect(cashAuditCertificate({ examinedOn: '2101-01-01' }).error).toBe(
      'Das Datum der Prüfung fehlt oder ist ungültig.'
    );
    expect(cashAuditCertificate({ examinedOn: '2026-02-31' }).error).toBe(
      'Das Datum der Prüfung fehlt oder ist ungültig.'
    );
    expect(cashAuditCertificate({ examinedOn: '2026-03-18' }).error).toBe(
      'Mindestens ein Kassenprüfer fehlt.'
    );
    expect(
      cashAuditCertificate({
        examinedOn: '2026-03-18',
        auditors: 'A\nB\nC\nD\nE\nF',
      }).error
    ).toBe('Die Namen der Kassenprüfer sind zu lang.');
    expect(
      cashAuditCertificate({
        examinedOn: '2026-03-18',
        auditors: `Ada\n${'N'.repeat(81)}`,
      }).error
    ).toBe('Die Namen der Kassenprüfer sind zu lang.');
    expect(cashAuditCertificate({ examinedOn: '2026-03-18', auditors: 'Ada Beispiel' }).error).toBe(
      'Bitte angeben, ob die Prüfung Klärungsbedarf ergeben hat.'
    );
    expect(cashAuditCertificate({ ...base, clarification: 'vielleicht' }).error).toBe(
      'Bitte angeben, ob die Prüfung Klärungsbedarf ergeben hat.'
    );
    expect(cashAuditCertificate({ ...base, clarification: 'ja', note: '  ' }).error).toBe(
      'Der Klärungsbedarf muss näher erläutert werden.'
    );
    expect(
      cashAuditCertificate({ ...base, clarification: 'ja', note: 'x'.repeat(1201) }).error
    ).toBe('Die Erläuterung ist zu lang.');

    const clear = cashAuditCertificate({ ...base, note: 'wird nicht übernommen' });
    expect(clear.certificate).toEqual({
      examinedOn: '18.03.2026',
      auditors: ['Erika Beispiel', 'Max Beispiel'],
      clarification: 'nein',
      note: '',
    });
    const open = cashAuditCertificate({
      examinedOn: ' 2026-03-18 ',
      auditors: ' Erika Beispiel \r\n\n Max Beispiel ',
      clarification: ' ja ',
      note: ' Beleg 12 fehlt. ',
    });
    expect(open.certificate).toEqual({
      examinedOn: '18.03.2026',
      auditors: ['Erika Beispiel', 'Max Beispiel'],
      clarification: 'ja',
      note: 'Beleg 12 fehlt.',
    });
  });

  it('bestätigt die Kasse oder nennt den Klärungsbedarf', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    async function read(data) {
      const doc = await pdfjs.getDocument({
        data: Uint8Array.from(data),
        isEvalSupported: false,
        useWorkerFetch: false,
      }).promise;
      let text = '';
      for (let number = 1; number <= doc.numPages; number += 1) {
        const page = await doc.getPage(number);
        const content = await page.getTextContent();
        text += content.items.map((item) => item.str).join(' ');
      }
      return { pages: doc.numPages, text };
    }

    const clear = await read(await buildKassenpruefungPdf(cashAuditCertificate(base).certificate));
    expect(clear.pages).toBe(1);
    expect(clear.text).toContain('Bescheinigung über die Kassenprüfung');
    expect(clear.text).toContain('Schulverein des Gymnasiums Heidberg e.V.');
    expect(clear.text).toContain('Fritz-Schumacher-Allee 200');
    expect(clear.text).toContain('18.03.2026');
    expect(clear.text).toContain('Erika Beispiel');
    expect(clear.text).toContain('Max Beispiel');
    expect(clear.text).toContain('§ 27 Abs. 3 BGB');
    expect(clear.text).toContain('keine Abschlussprüfung');
    expect(clear.text).toContain(auditConfirmation);
    expect(clear.text).toContain('Unterschrift');
    expect(clear.text).not.toContain(auditClarificationLead);

    const open = await read(
      await buildKassenpruefungPdf(
        cashAuditCertificate({
          ...base,
          auditors: 'A\nB\nC\nD\nE',
          clarification: 'ja',
          note: `${'Beleg fehlt. '.repeat(40)}\n\n${'X'.repeat(180)}`,
        }).certificate
      )
    );
    expect(open.pages).toBeGreaterThan(1);
    expect(open.text).toContain(auditClarificationLead);
    expect(open.text).toContain('Beleg fehlt.');
    expect(open.text.replaceAll(' ', '')).toContain('X'.repeat(180));
    expect(open.text).not.toContain(auditConfirmation);

    const long = await read(
      await buildKassenpruefungPdf({
        examinedOn: '18.03.2026',
        auditors: ['Erika Beispiel'],
        clarification: 'ja',
        note: 'Hinweis zur Kasse. '.repeat(400),
      })
    );
    expect(long.pages).toBeGreaterThan(1);
    expect(long.text).toContain('Hinweis zur Kasse.');
    expect(long.text).toContain('Unterschrift');
  });
});
