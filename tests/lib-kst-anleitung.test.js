import { describe, expect, it } from 'vitest';
import { formatEuro } from '../lib/money.js';
import {
  buildKstAnleitung,
  isKstAccountTransfer,
  isKstInterestIncome,
  isKstReceipt,
  kstYearFigures,
  kstYearLimitCents,
  ledgerYearResultLines,
} from '../lib/kst-anleitung.mjs';

describe('kst anleitung', () => {
  it('trennt Zinsen, Umbuchungen und die übrigen Einnahmen', () => {
    expect(isKstInterestIncome(null)).toBe(false);
    expect(isKstInterestIncome({ kind: 'expense', purpose: 'Zinsen' })).toBe(false);
    expect(isKstInterestIncome({ kind: 'income', purpose: 'Beitrag' })).toBe(false);
    expect(isKstInterestIncome({ kind: 'income' })).toBe(false);
    expect(isKstInterestIncome({ kind: 'income', purpose: 'Habenzins Termingeld' })).toBe(true);
    expect(isKstAccountTransfer(null)).toBe(false);
    expect(isKstAccountTransfer({ purpose: 'Zinsen 31838740' })).toBe(false);
    expect(isKstAccountTransfer({ purpose: 'Übertrag Sparkonto' })).toBe(true);
    expect(isKstAccountTransfer({ purpose: 'Umbuchung' })).toBe(true);
    expect(isKstAccountTransfer({ purpose: 'Gutschrift 1015453600' })).toBe(true);
    expect(isKstAccountTransfer({ purpose: 'Mitgliedsbeitrag' })).toBe(false);
    expect(isKstAccountTransfer({ kind: 'income', purpose: 'Neuanlage von Kto.' })).toBe(true);
    expect(isKstAccountTransfer({ kind: 'expense', purpose: 'Termingeld Neuanlage' })).toBe(true);
    expect(isKstAccountTransfer({ kind: 'income', purpose: 'Zins Neuanlage' })).toBe(false);
    expect(isKstReceipt({ kind: 'income', purpose: 'Neuanlage von Kto.' })).toBe(false);
    expect(isKstReceipt(null)).toBe(false);
    expect(isKstReceipt({ kind: 'expense', purpose: 'Material' })).toBe(false);
    expect(isKstReceipt({ kind: 'income', purpose: 'Auflösung Konto' })).toBe(false);
    expect(isKstReceipt({ kind: 'income', purpose: 'Spende' })).toBe(true);

    const figures = kstYearFigures(
      [
        null,
        { kind: 'income', bookedOn: '2025-01-02', purpose: 'Beitrag', amountCents: 2500 },
        {
          kind: 'income',
          bookedOn: '2025-02-01',
          purpose: 'Zinsen',
          amountCents: 150,
          accountNumber: '3031838740',
        },
        {
          kind: 'income',
          bookedOn: '2025-03-01',
          purpose: 'Zins',
          amountCents: 50,
          accountNumber: '3031838740',
        },
        {
          kind: 'income',
          bookedOn: '2025-04-01',
          purpose: 'Zinsen',
          amountCents: 80,
          accountNumber: '31838740',
        },
        { kind: 'income', bookedOn: '2025-05-01', purpose: 'Zinsen', amountCents: 'nope' },
        {
          kind: 'income',
          bookedOn: '2025-06-01',
          purpose: 'Gutschrift 1015453600',
          amountCents: 9000,
        },
        {
          kind: 'expense',
          bookedOn: '2025-07-01',
          purpose: 'Zinsauszahlung auf Kto.',
          amountCents: 200,
        },
        { kind: 'expense', bookedOn: '2025-08-01', purpose: 'Material', amountCents: 40 },
        { kind: 'expense', bookedOn: '2025-09-01' },
        { kind: 'income', bookedOn: '2024-01-01', purpose: 'Beitrag', amountCents: 10 },
        { kind: 'income', bookedOn: 'kein-datum', purpose: 'Beitrag', amountCents: 10 },
      ],
      2025
    );
    expect(figures.receiptCents).toBe(2500 + 150 + 50 + 80);
    expect(figures.interestCents).toBe(150 + 50 + 80);
    expect(figures.otherCents).toBe(2500);
    expect(figures.payoutCents).toBe(200);
    expect(figures.businessCents).toBe(0);
    expect(figures.interestByAccount.map((row) => row.label)).toEqual([
      'Ohne Kontonummer',
      '31838740 (Hauptkonto)',
      '3031838740 (Termingeld 6 Monate)',
    ]);
    expect(kstYearLimitCents(2025)).toBe(4_500_000);
    expect(kstYearLimitCents(2026)).toBe(5_000_000);
    expect(kstYearFigures(null, 2025).receiptCents).toBe(0);
  });

  it('ordnet die Jahre den Zeilen 9, 9a und 9b zu', () => {
    const guide = buildKstAnleitung(
      [
        { kind: 'income', bookedOn: '2026-01-02', purpose: 'Beitrag', amountCents: 1000 },
        {
          kind: 'income',
          bookedOn: '2026-02-02',
          purpose: 'Zinsen',
          amountCents: 300,
          accountNumber: '3031838741',
        },
        { kind: 'expense', bookedOn: '2026-03-02', purpose: 'Zinsauszahlung', amountCents: 300 },
        { kind: 'income', bookedOn: '2024-01-02', purpose: 'Spende', amountCents: 400 },
        { kind: 'income', bookedOn: '2022-01-02', purpose: 'Beitrag', amountCents: 700 },
      ],
      [2024, 2026, 2026, 2022, 'nope', 1899, 2200]
    );
    const zeile9 = guide.fields.find((field) => field.id === 'gem-9');
    const zeile9a = guide.fields.find((field) => field.id === 'gem-9a');
    const zeile9b = guide.fields.find((field) => field.id === 'gem-9b');
    expect(guide.latest).toBe(2026);
    expect(guide.earliest).toBe(2022);
    expect(zeile9.value).toContain('13,00 EUR');
    expect(zeile9.value).toContain('3031838741 (Termingeld 3 Monate) 3,00 EUR');
    expect(zeile9.value).toContain('kein eigenes Feld');
    expect(zeile9a.value).toContain('nicht ausgewählt');
    expect(zeile9b.value).toContain('4,00 EUR');
    expect(zeile9b.value).toContain('keine Zinseinnahmen');
    expect(guide.fields.find((field) => field.id === 'gem-10').value).toContain('50.000,00 EUR');
    expect(guide.fields.find((field) => field.id === 'gem-10').value).toContain('Nein');
    expect(guide.fields.find((field) => field.id === 'zinsauszahlung').value).toContain('3,00 EUR');
    expect(guide.fields.find((field) => field.id === 'alt-2022').value).toContain('7,00 EUR');
    expect(guide.fields.find((field) => field.id === 'alt-2022').value).toContain(
      'Dreijahresfenster'
    );
    expect(
      guide.fields.find((field) => field.zeile === '1' && field.form === 'KSt 1').value
    ).toContain('Heidberg');
    expect(guide.fields.find((field) => field.id === 'kst-steuernummer').value).toContain(
      '17/443/04365'
    );
    expect(guide.fields.find((field) => field.id === 'kst-2').value).toBe(
      'Fritz-Schumacher-Allee, Hausnummer 200'
    );
    expect(guide.fields.find((field) => field.id === 'kst-3').value).toBe('22417 Hamburg');
    expect(guide.intro).toContain('Zeile 9');

    const empty = buildKstAnleitung(null, null);
    expect(empty.latest).toBeNull();
    expect(empty.fields.find((field) => field.id === 'gem-1').value).toBe(
      'Keine Jahre ausgewählt.'
    );
    expect(empty.fields.some((field) => field.id === 'gem-9')).toBe(false);
    expect(empty.fields.find((field) => field.id === 'gem-10').value).toContain('45.000,00 EUR');
    expect(empty.fields.some((field) => field.id === 'zinsauszahlung')).toBe(false);
  });

  it('formuliert Einnahmen, Ausgaben und Überschuss wie der Finanzamt-Bericht', () => {
    expect(ledgerYearResultLines(null, '')).toEqual([]);
    expect(ledgerYearResultLines([], 'kein-jahr')).toEqual([]);
    expect(ledgerYearResultLines([], 2025)).toEqual([
      'Einnahmen gesamt: 0,00 EUR',
      'Ausgaben gesamt: 0,00 EUR',
      'Überschuss / Fehlbetrag: 0,00 EUR',
    ]);
    expect(
      ledgerYearResultLines(
        [
          { kind: 'income', bookedOn: '2024-01-01', purpose: 'Alt', amountCents: 999 },
          { kind: 'income', bookedOn: '2025-01-02', purpose: 'Beitrag', amountCents: 2500 },
          {
            kind: 'income',
            bookedOn: '2025-02-01',
            purpose: 'Neuanlage von Kto.',
            amountCents: 100000,
          },
          { kind: 'expense', bookedOn: '2025-03-01', purpose: 'Material', amountCents: 4000 },
          { kind: 'note', bookedOn: '2025-04-01', purpose: 'Hinweis', amountCents: 50 },
          { kind: 'expense', bookedOn: '2025-06-01', purpose: 'Porto', amountCents: Number.NaN },
        ],
        '2025'
      )
    ).toEqual([
      'Einnahmen gesamt: 25,00 EUR',
      `Ausgaben gesamt: ${formatEuro(4000)} EUR`,
      `Überschuss / Fehlbetrag: ${formatEuro(2500 - 4000)} EUR`,
    ]);
  });
});
