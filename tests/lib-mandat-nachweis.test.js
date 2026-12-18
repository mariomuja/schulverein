import { describe, expect, it } from 'vitest';
import { mandateText } from '../lib/mandate.mjs';
import {
  mandateProofDocument,
  mandateProofExplanation,
  mandateProofTitle,
} from '../lib/mandat-nachweis.mjs';
import { buildMandatNachweisPdf } from '../lib/mandat-nachweis-pdf.js';

const member = {
  givenName: 'Ada',
  familyName: 'Beispiel',
  email: 'ada@example.de',
  accountHolder: 'Ada Beispiel',
  iban: 'de89 3704 0044 0532 0130 00',
  memberNumber: '7',
  joinedOn: '2026-12-18',
  mandateAcceptedAt: '2026-12-18T15:55:00.000Z',
  mandateText: mandateText({
    amount: '25,00 EUR',
    accountHolder: 'Ada Beispiel',
    memberNumber: '7',
  }),
};

describe('Mandatsnachweis', () => {
  it('baut den Nachweis nur aus einer gespeicherten Bestätigung', () => {
    expect(mandateProofDocument(null)).toBeNull();
    expect(mandateProofDocument({})).toBeNull();
    expect(mandateProofDocument({ ...member, mandateAcceptedAt: 'gestern' })).toBeNull();
    expect(mandateProofDocument({ ...member, mandateAcceptedAt: '' })).toBeNull();
    expect(mandateProofDocument({ ...member, mandateText: '  ' })).toBeNull();
    expect(mandateProofDocument({ ...member, accountHolder: ' ' })).toBeNull();
    expect(mandateProofDocument({ ...member, iban: null })).toBeNull();
    expect(mandateProofDocument({ ...member, memberNumber: '' })).toBeNull();

    const proof = mandateProofDocument(member);
    expect(proof.title).toBe(mandateProofTitle);
    expect(proof.club).toEqual([
      'Schulverein des Gymnasiums Heidberg e.V.',
      'Fritz-Schumacher-Allee 200',
      '22417 Hamburg',
    ]);
    expect(proof.explanation).toBe(mandateProofExplanation);
    expect(proof.facts).toContain('Mitglied: Ada Beispiel');
    expect(proof.facts).toContain('Mitgliedsnummer: 7');
    expect(proof.facts).toContain('E-Mail-Adresse: ada@example.de');
    expect(proof.facts).toContain('Kontoinhaber: Ada Beispiel');
    expect(proof.facts).toContain('IBAN: DE89 3704 0044 0532 0130 00');
    expect(proof.facts).toContain('Mandatsreferenz: 7Schulverein');
    expect(proof.facts).toContain('Gläubiger-Identifikationsnummer: DE64ZZZ00000104062');
    expect(proof.facts).toContain('Eintritt: 18.12.2026');
    expect(proof.facts).toContain('Bestätigt am: 18.12.2026, 16:55 Uhr');
    expect(proof.explanation).toContain('zahlungspflichtig bestellen');
    expect(proof.mandateText).toContain('DE64ZZZ00000104062');

    const holderOnly = mandateProofDocument({
      ...member,
      givenName: ' ',
      familyName: null,
      email: null,
      joinedOn: null,
    });
    expect(holderOnly.facts).toContain('Mitglied: Ada Beispiel');
    expect(holderOnly.facts).toContain('E-Mail-Adresse: nicht gespeichert');
    expect(holderOnly.facts).toContain('Eintritt: nicht gespeichert');
    expect(mandateProofDocument({ ...member, joinedOn: '2026-02-31' }).facts).toContain(
      'Eintritt: nicht gespeichert'
    );
    expect(
      mandateProofDocument({ ...member, joinedOn: '' }).facts.some((line) =>
        line.endsWith('nicht gespeichert')
      )
    ).toBe(true);
  });

  it('schreibt den Nachweis in ein PDF', async () => {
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

    const proof = mandateProofDocument(member);
    const file = await read(await buildMandatNachweisPdf(proof));
    expect(file.pages).toBe(1);
    expect(file.text).toContain(mandateProofTitle);
    expect(file.text).toContain('Schulverein des Gymnasiums Heidberg e.V.');
    expect(file.text).toContain('Fritz-Schumacher-Allee 200');
    expect(file.text).toContain('Ada Beispiel');
    expect(file.text).toContain('7Schulverein');
    expect(file.text).toContain('18.12.2026, 16:55 Uhr');
    expect(file.text).toContain('zahlungspflichtig bestellen');
    expect(file.text).toContain('Wortlaut des erteilten Mandats');
    expect(file.text).toContain('acht Wochen');

    const long = await read(
      await buildMandatNachweisPdf({
        ...proof,
        mandateText: `${'A'.repeat(180)}\n\n${'Der Mandatstext geht weiter. '.repeat(80)}`,
      })
    );
    expect(long.pages).toBeGreaterThan(1);
    expect(long.text.replaceAll(' ', '')).toContain('A'.repeat(180));
  });
});
