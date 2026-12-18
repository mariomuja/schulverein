import { PDFDocument } from 'pdf-lib';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildFinanzamtBerichtModel,
  latestStatementClosingLabel,
  buildStatutoryProvisions,
  clubHasWirtschaftlicherGeschaeftsbetrieb,
  clubLegalName,
  finanzamtDerivedChapters,
  finanzamtExternalChapters,
  isVermogensverwaltungBooking,
  listApprovedApplicationYears,
  listApprovedApplicationsInYears,
  listFinanzamtBerichtGaps,
  finanzamtSelectionNotices,
} from '../lib/finanzamt-bericht.mjs';
import {
  defaultBerichtYears,
  parseBerichtYears,
  resolveBerichtYears,
  isRetiredLedgerDate,
  offeredLedgerYears,
  unionBerichtYears,
  yearsWithApplications,
  yearsWithLedgerBookings,
} from '../lib/finanzamt-bericht-years.mjs';
import { buildFinanzamtBerichtPdf } from '../lib/finanzamt-bericht-pdf.js';
import { resetAppState } from './helpers.js';

beforeEach(() => {
  resetAppState();
});

describe('finanzamt bericht years', () => {
  it('lists booking years and parses selection', () => {
    expect(yearsWithLedgerBookings([])).toEqual([]);
    expect(yearsWithLedgerBookings(null)).toEqual([]);
    expect(
      yearsWithLedgerBookings([
        { bookedOn: '2026-01-02' },
        { bookedOn: '2024-12-31' },
        { bookedOn: '2026-06-01' },
        { bookedOn: 'nope' },
        { bookedOn: '1899-01-01' },
        { bookedOn: '2101-01-01' },
        {},
      ])
    ).toEqual([2026, 2024]);

    expect(parseBerichtYears(null)).toEqual([]);
    expect(parseBerichtYears('2024, 2025;2024')).toEqual([2025, 2024]);
    expect(parseBerichtYears(['2023', 'x', '2023'])).toEqual([2023]);
    expect(parseBerichtYears(new URLSearchParams('jahre=2026&jahre=2024&jahr=2025'))).toEqual([
      2026, 2025, 2024,
    ]);
    expect(
      parseBerichtYears(
        new Map([
          ['jahre', '2022'],
          ['other', '1'],
          ['jahr', '2021'],
        ])
      )
    ).toEqual([2022, 2021]);
    expect(parseBerichtYears({ getAll: undefined, [Symbol.iterator]: undefined })).toEqual([]);
    expect(parseBerichtYears('2101')).toEqual([]);

    expect(resolveBerichtYears([], [2026, 2025, 2024])).toEqual([2026, 2025, 2024]);
    expect(resolveBerichtYears(null, [2026, 2025])).toEqual([2026, 2025]);
    expect(resolveBerichtYears([2026, 2020], [2026, 2025])).toEqual([2026]);
    expect(resolveBerichtYears([2026], null)).toEqual([]);
    expect(defaultBerichtYears([2026, 2025, 2024, 2023])).toEqual([2026, 2025, 2024]);
    expect(defaultBerichtYears([])).toEqual([]);
    expect(defaultBerichtYears(null)).toEqual([]);
    expect(yearsWithApplications(null)).toEqual([]);
    expect(
      yearsWithApplications([
        { application_date: '2023-04-01' },
        { applicationDate: '2025-01-02' },
        { application_date: '2023-12-01' },
        { application_date: 'kein-datum' },
        {},
      ])
    ).toEqual([2025, 2023]);
    expect(unionBerichtYears([2026, 2024], [2024, 2022], null, ['2020', 1899])).toEqual([
      2026, 2024, 2022, 2020,
    ]);
    expect(offeredLedgerYears([2026, 2022, 2024])).toEqual([2026, 2024]);
    expect(offeredLedgerYears(null)).toEqual([]);
    expect(isRetiredLedgerDate('2022-12-30')).toBe(true);
    expect(isRetiredLedgerDate('2023-01-01')).toBe(false);
    expect(isRetiredLedgerDate(null)).toBe(false);
    expect(unionBerichtYears()).toEqual([]);
    const mixedIterable = {
      *[Symbol.iterator]() {
        yield 'skip';
        yield ['jahre', '2020'];
      },
    };
    expect(parseBerichtYears(mixedIterable)).toEqual([2020]);
    expect(finanzamtDerivedChapters).toContain('rechtsgrundlagen');
    expect(finanzamtDerivedChapters).toContain('jahresabschluss');
    expect(finanzamtExternalChapters).toEqual(['satzung', 'mv-protokolle']);
  });
});

describe('finanzamt statutory provisions', () => {
  it('lists AO/KStG/GewStG paragraphs with compliance notes', () => {
    const provisions = buildStatutoryProvisions({
      years: [2026],
      entries: [
        {
          id: 1,
          kind: 'income',
          bookedOn: '2026-02-01',
          purpose: 'Beitrag',
          amountCents: 2500,
          accountNumber: '31838740',
        },
      ],
      applications: [
        {
          id: 9,
          application_date: '2026-04-01',
          applicant: 'Ada',
          purpose: 'Instrumente',
          amountCents: 12000,
          receiptCount: 2,
        },
      ],
      balances: { currentCents: 10000, currentOn: '2026-11-30' },
    });
    expect(provisions.length).toBeGreaterThanOrEqual(12);
    expect(
      provisions.every((row) => row.cite && row.title && row.requirement && row.compliance)
    ).toBe(true);
    expect(provisions.some((row) => row.cite.includes('§ 52'))).toBe(true);
    expect(provisions.some((row) => row.cite.includes('§ 55 Abs. 1 Nr. 5'))).toBe(true);
    expect(provisions.some((row) => row.cite.includes('§ 64 AO'))).toBe(true);
    expect(provisions.some((row) => row.cite.includes('§ 5 Abs. 1 Nr. 9 KStG'))).toBe(true);
    expect(provisions.some((row) => row.cite.includes('§ 3 Nr. 6 GewStG'))).toBe(true);
    const geschaeftsfuehrung = provisions.find((row) => row.cite === '§ 63 AO');
    expect(geschaeftsfuehrung.compliance).toMatch(/EÜR/);
    const wgb = provisions.find((row) => row.cite.includes('§ 64 AO'));
    expect(wgb.compliance).toMatch(/keinen wirtschaftlichen Geschäftsbetrieb/);
    expect(wgb.compliance).toMatch(/Vereinskonto|Waren/);
    const satzung = provisions.find((row) => row.cite.includes('§§ 59'));
    expect(satzung.evidence).toBe('external');
    expect(satzung.compliance).toMatch(/Satzung/);
    expect(satzung.compliance).not.toMatch(/erzeugt diese Unterlagen nicht|bitte beifügen/i);
    const mittel = provisions.find((row) => row.cite.includes('§ 55 Abs. 1 Nr. 2'));
    expect(mittel.compliance).toMatch(/Belege dokumentieren|genehmigte Förderzwecke/);
    expect(mittel.compliance).not.toMatch(/bitte als Anlage beifügen/);
    const wgbMentions = provisions.filter((row) =>
      /wirtschaftlichen Geschäftsbetrieb|wirtschaftlicher Geschäftsbetrieb|kein WGB/i.test(
        row.compliance
      )
    );
    expect(wgbMentions).toHaveLength(1);
    expect(wgbMentions[0].cite).toMatch(/§ 64 AO/);

    const empty = buildStatutoryProvisions({ years: [], entries: [], applications: [] });
    // FA-facing text stays neutral — no data-gap admissions.
    expect(
      empty.every(
        (row) => !/noch keine|fehlen noch|App nicht|gesondert beifügen/i.test(row.compliance)
      )
    ).toBe(true);
    expect(
      empty.some((row) => /Kontoaufzeichnungen|Mittelverwendung|Vermögenslage/.test(row.compliance))
    ).toBe(true);
    const coerced = buildStatutoryProvisions({
      years: [2026],
      entries: null,
      applications: null,
      balances: {},
    });
    expect(
      coerced.every(
        (row) =>
          !/noch keine Kontoauszugsbuchungen|keine genehmigten Förderanträge mit Belegen hinterlegt/.test(
            row.compliance
          )
      )
    ).toBe(true);
  });
});

describe('finanzamt bericht model', () => {
  it('builds EÜR, Tätigkeit and gaps from app data', () => {
    const model = buildFinanzamtBerichtModel({
      years: [2026],
      entries: [
        {
          id: 1,
          kind: 'income',
          bookedOn: '2026-02-01',
          purpose: 'Mitgliedsbeitrag',
          amountCents: 2500,
          accountNumber: '31838740',
        },
        {
          id: 2,
          kind: 'expense',
          bookedOn: '2026-03-01',
          purpose: 'Material Workshop',
          amountCents: 1000,
          accountNumber: '31838740',
        },
        {
          id: 3,
          kind: 'income',
          bookedOn: '2025-01-01',
          purpose: 'Alt',
          amountCents: 100,
          accountNumber: '31838740',
        },
      ],
      applications: [
        {
          id: 9,
          application_date: '2026-04-01',
          applicant: 'Ada',
          purpose: 'Instrumente für AG',
          amountCents: 12000,
          receiptCount: 2,
        },
      ],
      balances: {
        currentCents: 10000,
        currentOn: '2026-11-30',
        termingeld6Cents: 0,
        termingeld6On: '',
        termingeld3Cents: NaN,
        termingeld3On: '',
      },
    });

    expect(clubHasWirtschaftlicherGeschaeftsbetrieb).toBe(false);
    expect(model.hasWirtschaftlicherGeschaeftsbetrieb).toBe(false);
    expect(model.clubName).toBe(clubLegalName);
    expect(model.years).toEqual([2026]);
    expect(model.intro.join(' ')).toMatch(/Gemeinnütz/);
    expect(model.intro.join(' ')).not.toMatch(/wirtschaftlichen Geschäftsbetrieb|Vereinskonto/i);
    expect(model.intro.join(' ')).toMatch(/absatzweise|Vorschriften/);
    expect(model.statutoryProvisions.some((row) => row.cite.includes('§ 64 AO'))).toBe(true);
    expect(model.statutoryProvisions.some((row) => row.cite.includes('KStG'))).toBe(true);
    const year = model.yearSections[0];
    expect(year.chapters.jahresabschluss.incomeCents).toBe(2500);
    expect(year.chapters.jahresabschluss.expenseCents).toBe(1000);
    expect(year.chapters.jahresabschluss.surplusCents).toBe(1500);
    expect(year.chapters.jahresabschluss.income).toBeUndefined();
    expect(year.chapters.jahresabschluss.accounts).toHaveLength(1);
    expect(year.chapters.jahresabschluss.accounts[0].label).toMatch(/Hauptkonto/);
    expect(year.chapters.jahresabschluss.accounts[0].income).toHaveLength(1);
    expect(year.chapters.jahresabschluss.accounts[0].expenses).toHaveLength(1);
    expect(year.chapters.jahresabschluss.note).toMatch(/Vereinskonten/);
    expect(year.chapters.jahresabschluss.note).not.toMatch(/wirtschaftlichen Geschäftsbetrieb/i);
    expect(year.chapters.jahresabschluss.note).not.toMatch(/Ideellem Bereich|Vermögensverwaltung/);
    expect(year.chapters.taetigkeitsbericht.lines.join(' ')).toMatch(/§ 52/);
    expect(year.chapters.taetigkeitsbericht.lines.join(' ')).toMatch(/Mittelverwendung/);
    expect(year.chapters.taetigkeitsbericht.lines.join(' ')).not.toContain('Instrumente');
    expect(year.chapters.taetigkeitsbericht.rows).toEqual([
      expect.objectContaining({
        applicant: 'Ada',
        purpose: 'Instrumente für AG',
        amount: '120,00 EUR',
      }),
    ]);
    expect(year.chapters.taetigkeitsbericht.rows[0].date).toBeTruthy();
    expect(year.chapters.vermoegen).toBeUndefined();
    const faText = [
      ...model.intro,
      ...model.statutoryProvisions.map((row) => row.compliance),
      year.chapters.jahresabschluss.note,
      ...year.chapters.taetigkeitsbericht.lines,
      ...year.chapters.taetigkeitsbericht.rows.map((row) => Object.values(row).join(' ')),
    ].join('\n');
    expect(faText.match(/keinen wirtschaftlichen Geschäftsbetrieb/gi) || []).toHaveLength(1);
    expect(faText).not.toMatch(/Hauptkonto:/);
    expect(year.gaps.some((gap) => /Ideellem Bereich und Vermögensverwaltung/.test(gap))).toBe(
      false
    );
    expect(year.gaps.some((gap) => gap.includes('Satzung'))).toBe(true);
    expect(model.globalGaps.some((gap) => gap.includes('Mitgliederversammlung'))).toBe(true);
    expect(model.globalGaps.some((gap) => /Vermögensverwaltung/.test(gap))).toBe(false);
    expect(model.intro.join(' ')).not.toMatch(/Nicht enthalten|Datenlücke/i);
    const listed = listFinanzamtBerichtGaps(model);
    expect(listed.some((row) => row.year === 2026 && /Satzung/.test(row.text))).toBe(true);
    expect(listed.some((row) => row.year == null && /Mitgliederversammlung/.test(row.text))).toBe(
      true
    );
    expect(listFinanzamtBerichtGaps(null)).toEqual([]);
    expect(listFinanzamtBerichtGaps({})).toEqual([]);
    expect(
      listFinanzamtBerichtGaps({ yearSections: [{ year: 2020 }], globalGaps: undefined })
    ).toEqual([]);
    expect(finanzamtSelectionNotices({ years: [] })).toEqual([]);
    const dialogHints = finanzamtSelectionNotices({
      years: [2025],
      entries: [
        {
          id: 1,
          kind: 'income',
          bookedOn: '2025-01-02',
          purpose: 'Beitrag',
          amountCents: 100,
          accountNumber: '31838740',
        },
      ],
      applications: [],
      balances: { currentCents: 1, currentOn: '2025-01-01' },
    });
    expect(
      dialogHints.some((hint) => /Für 2025 sind in der Anwendung keine genehmigten/.test(hint))
    ).toBe(true);
    expect(dialogHints.some((hint) => /Satzung und Protokolle/.test(hint))).toBe(true);
    expect(dialogHints.some((hint) => /Ideellem Bereich und Vermögensverwaltung/.test(hint))).toBe(
      false
    );
    expect(
      finanzamtSelectionNotices({
        years: [2024],
        entries: null,
        applications: null,
        balances: {},
      }).some((hint) => /Keine importierten Kontobuchungen für 2024/.test(hint))
    ).toBe(true);
    expect(
      finanzamtSelectionNotices({
        years: [2024],
        entries: [],
        applications: [],
        balances: {},
      }).some((hint) => /Keine Kontostände/.test(hint))
    ).toBe(true);
    const withApps = finanzamtSelectionNotices({
      years: [2026],
      entries: [
        { bookedOn: '2026-01-01', amountCents: 1 },
        { bookedOn: 'bad', amountCents: 1 },
        null,
      ],
      applications: [
        { applicationDate: '2026-05-01', purpose: 'AG' },
        { application_date: 'nope' },
        null,
      ],
      balances: { termingeld3Cents: 50, termingeld3On: '2026-01-01' },
    });
    expect(withApps.some((hint) => /keine genehmigten/.test(hint))).toBe(false);
    expect(withApps.some((hint) => /Keine Kontostände/.test(hint))).toBe(false);
  });

  it('flags missing applications and empty years', () => {
    const empty = buildFinanzamtBerichtModel({ years: [], entries: [], applications: [] });
    expect(empty.globalGaps[0]).toMatch(/Keine Jahre/);
    const thin = buildFinanzamtBerichtModel({
      years: [2024],
      entries: [],
      applications: [],
      balances: {},
    });
    expect(thin.yearSections[0].chapters.jahresabschluss).toBeNull();
    expect(thin.yearSections[0].gaps.some((gap) => /Keine importierten/.test(gap))).toBe(true);
    expect(thin.yearSections[0].gaps.some((gap) => /Keine genehmigten/.test(gap))).toBe(true);
    // Chapter body for FA stays free of gap admissions.
    expect(thin.yearSections[0].chapters.taetigkeitsbericht.lines.join(' ')).not.toMatch(
      /keine genehmigten|nicht hinterlegt|unvollständig/i
    );
    expect(thin.yearSections[0].chapters.taetigkeitsbericht.rows).toEqual([]);
    expect(thin.yearSections[0].chapters.taetigkeitsbericht.lines.join(' ')).toMatch(/§ 52/);
    expect(thin.yearSections[0].chapters.vermoegen).toBeUndefined();

    const multi = buildFinanzamtBerichtModel({
      years: [2026],
      entries: [
        {
          id: 1,
          kind: 'income',
          bookedOn: '2026-01-01',
          purpose: 'A',
          amountCents: 100,
          accountNumber: '10000001',
        },
        {
          id: 2,
          kind: 'expense',
          bookedOn: '2026-02-01',
          purpose: 'B',
          amountCents: 50,
          accountNumber: '10000002',
        },
        {
          id: 3,
          kind: 'income',
          bookedOn: '2026-03-01',
          purpose: 'C',
          amountCents: 10,
          accountNumber: '',
        },
      ],
      applications: [
        {
          id: 1,
          applicationDate: '2026-04-01',
          purpose: '',
          amountCents: 1,
          receiptCount: 1,
        },
        { id: 2 },
      ],
      balances: { termingeld6Cents: 500, termingeld6On: '2026-01-01' },
    });
    expect(
      multi.yearSections[0].chapters.jahresabschluss.accounts.map((row) => row.accountNumber)
    ).toEqual(['10000001', '10000002', '']);
    expect(multi.yearSections[0].chapters.taetigkeitsbericht.lines.join(' ')).toMatch(
      /Mittelverwendung/
    );
    expect(multi.yearSections[0].chapters.taetigkeitsbericht.rows[0]).toEqual(
      expect.objectContaining({ purpose: 'Förderung', amount: '0,01 EUR', applicant: '' })
    );
    expect(multi.yearSections[0].gaps.some((gap) => /Kontostände/.test(gap))).toBe(false);

    const noCount = buildFinanzamtBerichtModel({
      years: [2026],
      entries: [
        {
          id: 1,
          kind: 'income',
          bookedOn: '2026-01-01',
          purpose: 'A',
          amountCents: 100,
          accountNumber: '1',
        },
      ],
      applications: [
        {
          id: 7,
          application_date: '2026-06-01',
          applicant: 'Eva',
          purpose: 'Beleg ohne Zähler',
          amountCents: 50,
        },
      ],
      balances: { currentCents: 1, currentOn: '2026-01-01' },
    });
    expect(noCount.yearSections[0].chapters.taetigkeitsbericht.rows[0]).toEqual(
      expect.objectContaining({
        applicant: 'Eva',
        purpose: 'Beleg ohne Zähler',
        amount: '0,50 EUR',
      })
    );
    const withoutReceipt = buildFinanzamtBerichtModel({
      years: [2023],
      entries: [],
      applications: [
        {
          id: 8,
          application_date: '2023-09-01',
          applicant: 'Finn',
          purpose: 'Skifahrt',
          amountCents: 4000,
          receiptCount: 0,
        },
      ],
      balances: {},
    });
    expect(withoutReceipt.yearSections[0].chapters.taetigkeitsbericht.rows[0]).toEqual(
      expect.objectContaining({
        applicant: 'Finn',
        purpose: 'Skifahrt',
        amount: '40,00 EUR',
      })
    );
    expect(withoutReceipt.yearSections[0].chapters.jahresabschluss).toBeNull();
    expect(
      withoutReceipt.statutoryProvisions.find((row) => row.cite === '§ 63 AO').compliance
    ).not.toMatch(/EÜR/);
    expect(withoutReceipt.yearSections[0].chapters.taetigkeitsbericht.lines.join(' ')).toMatch(
      /Mittelverwendung/
    );

    expect(buildFinanzamtBerichtModel().years).toEqual([]);

    const odd = buildFinanzamtBerichtModel({
      years: [2026, 'x'],
      entries: [
        {
          id: 1,
          kind: 'expense',
          bookedOn: '2026-01-01',
          purpose: 'X',
          amountCents: undefined,
          accountNumber: '99999999',
        },
        {
          id: 2,
          kind: 'income',
          bookedOn: '2026-02-01',
          purpose: 'Nur Einnahme',
          amountCents: 100,
          accountNumber: '99999999',
        },
      ],
      applications: [],
      balances: { currentCents: 'nope', termingeld6Cents: 'nope', termingeld3Cents: 25 },
    });
    expect(odd.years).toEqual([2026]);
    expect(odd.yearSections[0].chapters.jahresabschluss.incomeCents).toBe(100);
    expect(odd.yearSections[0].gaps.some((gap) => /Keine importierten/.test(gap))).toBe(false);
    expect(odd.yearSections[0].gaps.some((gap) => /Kontostände/.test(gap))).toBe(false);
  });
});

describe('finanzamt bericht query', () => {
  it('loads approved applications for years even without receipts', async () => {
    expect(await listApprovedApplicationsInYears([])).toEqual([]);
    expect(await listApprovedApplicationsInYears(null)).toEqual([]);

    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          application_date: '2026-01-02',
          applicant: 'Ada',
          purpose: 'Bücher',
          amount_cents: 5000,
          sealed: true,
          sealed_approved: true,
          writers: 2,
          yes_count: 0,
          receipt_count: 2,
        },
        {
          id: 2,
          application_date: '2026-02-02',
          applicant: 'Bea',
          purpose: 'Nein',
          amount_cents: 100,
          sealed: true,
          sealed_approved: false,
          writers: 2,
          yes_count: 2,
          receipt_count: 1,
        },
        {
          id: 3,
          application_date: '2026-03-02',
          applicant: 'Cleo',
          purpose: 'Werkstatt',
          amount_cents: 8000,
          sealed: false,
          sealed_approved: null,
          writers: 3,
          yes_count: 2,
          receipt_count: 1,
        },
        {
          id: 4,
          application_date: '2026-04-02',
          applicant: null,
          purpose: null,
          amount_cents: 'kaputt',
          sealed: true,
          sealed_approved: true,
          writers: 1,
          yes_count: 1,
          receipt_count: 3,
        },
        {
          id: 5,
          application_date: '2026-05-02',
          applicant: 'Dana',
          purpose: 'Ohne Zähler',
          amount_cents: 100,
          sealed: true,
          sealed_approved: true,
          writers: 1,
          yes_count: 1,
          receipt_count: 'nein',
        },
      ],
    });
    const loaded = await listApprovedApplicationsInYears([2026]);
    const sql = String(globalThis.__pg.query.mock.calls.at(-1)?.[0] ?? '');
    expect(sql).toMatch(/application_files/);
    expect(sql).not.toMatch(/EXISTS/);
    expect(loaded).toEqual([
      {
        id: 1,
        application_date: '2026-01-02',
        applicant: 'Ada',
        purpose: 'Bücher',
        amountCents: 5000,
        receiptCount: 2,
      },
      {
        id: 3,
        application_date: '2026-03-02',
        applicant: 'Cleo',
        purpose: 'Werkstatt',
        amountCents: 8000,
        receiptCount: 1,
      },
      {
        id: 4,
        application_date: '2026-04-02',
        applicant: '',
        purpose: '',
        amountCents: 0,
        receiptCount: 3,
      },
      {
        id: 5,
        application_date: '2026-05-02',
        applicant: 'Dana',
        purpose: 'Ohne Zähler',
        amountCents: 100,
        receiptCount: 0,
      },
    ]);
  });

  it('lists years of approved applications without a statement or receipt', async () => {
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          application_date: '2023-04-01',
          applicant: 'A',
          purpose: 'Ski',
          amount_cents: 100,
          sealed: true,
          sealed_approved: true,
          writers: 1,
          yes_count: 0,
          receipt_count: 0,
        },
        {
          id: 2,
          application_date: '2024-01-01',
          applicant: 'B',
          purpose: 'Nein',
          amount_cents: 100,
          sealed: true,
          sealed_approved: false,
          writers: 1,
          yes_count: 1,
          receipt_count: 2,
        },
        {
          id: 3,
          application_date: '2026-01-01',
          applicant: 'C',
          purpose: 'AG',
          amount_cents: 100,
          sealed: false,
          sealed_approved: null,
          writers: 3,
          yes_count: 2,
          receipt_count: 0,
        },
      ],
    });
    expect(await listApprovedApplicationYears()).toEqual([2026, 2023]);
    expect(globalThis.__pg.query.mock.calls.at(-1)?.[1]).toEqual([null]);
  });
});

describe('finanzamt vermoegensverwaltung spheres', () => {
  it('classifies interest bookings and splits EÜR spheres', () => {
    expect(isVermogensverwaltungBooking({ purpose: 'Zinsen' })).toBe(true);
    expect(isVermogensverwaltungBooking({ purpose: 'Zinsauszahlung auf Kto. / 1' })).toBe(true);
    expect(isVermogensverwaltungBooking({ purpose: 'Habenzins Termingeld' })).toBe(true);
    expect(isVermogensverwaltungBooking({ purpose: 'Mitgliedsbeitrag' })).toBe(false);
    expect(isVermogensverwaltungBooking({})).toBe(false);

    const model = buildFinanzamtBerichtModel({
      years: [2026],
      entries: [
        {
          id: 1,
          kind: 'income',
          bookedOn: '2026-01-02',
          purpose: 'Mitgliedsbeitrag',
          amountCents: 2500,
          accountNumber: '31838740',
        },
        {
          id: 2,
          kind: 'income',
          bookedOn: '2026-02-01',
          purpose: 'Zinsen',
          amountCents: 4602,
          accountNumber: '31838740',
        },
        {
          id: 3,
          kind: 'expense',
          bookedOn: '2026-02-02',
          purpose: 'Zinsauszahlung auf Kto. / 1',
          amountCents: 4602,
          accountNumber: '3031838740',
        },
        {
          id: 4,
          kind: 'expense',
          bookedOn: '2026-03-01',
          purpose: 'Material',
          amountCents: 1000,
          accountNumber: '31838740',
        },
      ],
      applications: [],
      balances: { currentCents: 1, currentOn: '2026-12-01' },
    });
    const ja = model.yearSections[0].chapters.jahresabschluss;
    expect(ja.incomeCents).toBe(7102);
    expect(ja.expenseCents).toBe(5602);
    expect(ja.accounts.map((account) => account.accountNumber)).toEqual(['31838740', '3031838740']);
    const hauptkonto = ja.accounts[0];
    const termingeld = ja.accounts[1];
    expect(hauptkonto.label).toMatch(/Hauptkonto/);
    expect(hauptkonto.income.map((row) => row.purpose)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/Mitgliedsbeitrag/),
        expect.stringMatching(/Zinsen/),
      ])
    );
    expect(hauptkonto.expenses).toHaveLength(1);
    expect(hauptkonto.expenses[0].purpose).toMatch(/Material/);
    expect(termingeld.label).toMatch(/Termingeld 6 Monate/);
    expect(termingeld.openedLabel).toBe('Eröffnet am 06.12.26');
    expect(termingeld.income).toHaveLength(0);
    expect(termingeld.expenses).toHaveLength(1);
    expect(termingeld.expenses[0].amountCents).toBe(4602);
    expect(ja.note).toMatch(/Vereinskonten/);
    expect(ja.note).not.toMatch(/Ideellem Bereich|Vermögensverwaltung/);
  });
});

describe('finanzamt bericht pdf', () => {
  it('renders a multi-year PDF', async () => {
    const bytes = await buildFinanzamtBerichtPdf({
      years: [2026, 2025],
      entries: [
        {
          id: 1,
          kind: 'income',
          bookedOn: '2026-01-02',
          purpose: 'Beitrag',
          amountCents: 2500,
          accountNumber: '31838740',
        },
        {
          id: 2,
          kind: 'expense',
          bookedOn: '2025-06-01',
          purpose: 'Material',
          amountCents: 500,
          accountNumber: '31838740',
        },
      ],
      applications: [
        {
          id: 1,
          application_date: '2026-05-01',
          applicant: 'Ada',
          purpose: 'Förderung AG',
          amountCents: 10000,
          receiptCount: 1,
        },
      ],
      balances: { currentCents: 12345, currentOn: '2026-11-30' },
    });
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    // Intro/Rechtsgrundlagen + one page break per calendar year.
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(3);
    const raw = Buffer.from(bytes).toString('latin1');
    expect(raw).not.toMatch(/Datenlücken/);
    expect(raw).not.toMatch(/Gesamthinweise für die Freistellung/);
    expect(raw).not.toMatch(/Hinweise \/ Datenlücken/);
    expect(raw).not.toMatch(/Rücklagenbeschlüsse/);
    expect(raw).not.toMatch(
      /nicht aus der App|werden nicht aus|bitte selbst beifügen|Vorbereitungshilfe/i
    );

    const empty = await buildFinanzamtBerichtPdf({ years: [], entries: [] });
    expect(Buffer.from(empty).subarray(0, 5).toString()).toBe('%PDF-');

    const applicationsOnly = await buildFinanzamtBerichtPdf({
      years: [2023],
      entries: [],
      applications: [
        {
          id: 8,
          application_date: '2023-09-01',
          applicant: 'Finn',
          purpose: 'Skifahrt',
          amountCents: 4000,
          receiptCount: 0,
        },
      ],
      balances: {},
    });
    expect(Buffer.from(applicationsOnly).subarray(0, 5).toString()).toBe('%PDF-');
    const applicationsDoc = await PDFDocument.load(applicationsOnly);
    expect(applicationsDoc.getPageCount()).toBeGreaterThanOrEqual(2);
  });

  it('renders account tables when bookings exist', async () => {
    const input = {
      years: [2026],
      entries: [
        {
          id: 1,
          kind: 'income',
          bookedOn: '2026-01-02',
          purpose: 'Beitrag',
          amountCents: 2500,
          accountNumber: '31838740',
        },
        {
          id: 2,
          kind: 'income',
          bookedOn: '2026-02-01',
          purpose: 'Zinsen',
          amountCents: 1200,
          accountNumber: '31838740',
        },
      ],
      applications: [],
      balances: { currentCents: 1, currentOn: '2026-01-01' },
    };
    expect(
      buildFinanzamtBerichtModel(input).yearSections[0].chapters.jahresabschluss.accounts
    ).toHaveLength(1);
    const bytes = await buildFinanzamtBerichtPdf(input);
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
  });

  it('setzt einen Seitenumbruch vor ein Kapitel, von dem nur noch wenig auf die Seite passt', async () => {
    const entries = [];
    for (let index = 0; index < 36; index += 1) {
      entries.push({
        id: index + 1,
        kind: 'income',
        bookedOn: `2026-03-${String((index % 27) + 1).padStart(2, '0')}`,
        purpose: `Mitgliedsbeitrag Workshop Material und Ausstattung Nummer ${index} mit einem langen Verwendungszweck`,
        amountCents: 2500 + index,
        accountNumber: '31838740',
        statementNumber: '3/2026',
      });
    }
    entries.push({
      id: 99,
      kind: 'expense',
      bookedOn: '2026-11-02',
      purpose: 'Bankgebühr',
      amountCents: 290,
      accountNumber: '31838740',
      statementNumber: '5/2026',
    });
    const bytes = await buildFinanzamtBerichtPdf({
      years: [2026],
      entries,
      applications: [
        {
          id: 1,
          application_date: '2026-05-01',
          applicant: 'Ada',
          purpose:
            'Förderung der Arbeitsgemeinschaft mit einem längeren Zwecktext für den Tätigkeitsbericht',
          amountCents: 10000,
          receiptCount: 1,
        },
      ],
      balances: { currentCents: 12345, currentOn: '2026-11-30' },
    });
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({
      data: Uint8Array.from(bytes),
      isEvalSupported: false,
      useSystemFonts: true,
      useWorkerFetch: false,
    });
    const rendered = await task.promise;
    const stranded = [];
    const splitProvisions = [];
    let reportPage = 0;
    let dateX = null;
    let applicantX = null;
    for (let number = 1; number <= rendered.numPages; number += 1) {
      const page = await rendered.getPage(number);
      const content = await page.getTextContent();
      const items = content.items
        .filter((item) => String(item.str ?? '').trim())
        .map((item) => ({
          str: String(item.str),
          x: item.transform?.[4] ?? 0,
          y: item.transform?.[5] ?? 0,
          size: Math.max(item.height ?? 0, Math.abs(item.transform?.[3] ?? 0)),
        }));
      const seen = new Set();
      for (const heading of items.filter((item) => item.size >= 11)) {
        const key = `${heading.y.toFixed(1)}:${heading.str}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const lines = new Set(
          items.filter((item) => item.y < heading.y - 4).map((item) => Math.round(item.y))
        );
        if (lines.size < 1) stranded.push(`${number}: ${heading.str}`);
      }
      const lines = new Map();
      for (const item of items) {
        const y = Math.round(item.y);
        const line = lines.get(y) || { y, size: 0, text: '' };
        line.size = Math.max(line.size, item.size);
        line.text = `${line.text} ${item.str}`.trim();
        lines.set(y, line);
      }
      const ordered = [...lines.values()].sort((left, right) => right.y - left.y);
      const pageText = ordered.map((line) => line.text).join('\n');
      if (pageText.includes('Tätigkeitsbericht') && pageText.includes('Förderanträge')) {
        reportPage = number;
        dateX = items.find((item) => item.str.includes('01.05.26'))?.x ?? null;
        applicantX = items.find((item) => item.str === 'Ada')?.x ?? null;
      }
      let provision = null;
      for (const line of ordered) {
        const startsProvision = line.size >= 11 && line.size < 13 && line.text.includes('§');
        if (startsProvision || line.size >= 13) {
          if (provision && !provision.includes('Einhaltung')) splitProvisions.push(provision);
          provision = startsProvision ? line.text : null;
          continue;
        }
        if (provision) provision = `${provision} ${line.text}`;
      }
      if (provision && !provision.includes('Einhaltung')) splitProvisions.push(provision);
    }
    expect(stranded).toEqual([]);
    expect(splitProvisions).toEqual([]);
    expect(reportPage).toBeGreaterThan(0);
    expect(applicantX - dateX).toBeGreaterThan(68);
    expect(applicantX - dateX).toBeLessThan(76);
  });

  it('zählt den Übertrag vom aufgelösten Sparkonto nicht zu den Gesamtausgaben', () => {
    const model = buildFinanzamtBerichtModel({
      years: [2025, 2024, 2023],
      entries: [
        {
          id: 1,
          kind: 'expense',
          bookedOn: '2025-04-28',
          purpose: 'Auflösung Sparkonto',
          amountCents: 4426897,
          accountNumber: '1015453600',
          statementNumber: '1/2025',
        },
        {
          id: 2,
          kind: 'expense',
          bookedOn: '2025-04-28',
          purpose: 'Gebühr',
          amountCents: 36,
          accountNumber: '1015453600',
          statementNumber: '1/2025',
        },
        {
          id: 3,
          kind: 'income',
          bookedOn: '2025-04-28',
          purpose: 'Zinsen',
          amountCents: 144,
          accountNumber: '1015453600',
          statementNumber: '1/2025',
        },
        {
          id: 4,
          kind: 'income',
          bookedOn: '2025-04-28',
          purpose: 'Gutschrift Sparkonto 1015453600',
          amountCents: 4426897,
          accountNumber: '31838740',
          statementNumber: '2/2025',
        },
        {
          id: 5,
          kind: 'expense',
          bookedOn: '2025-05-02',
          purpose: 'Material',
          amountCents: 1000,
          accountNumber: '31838740',
          statementNumber: '2/2025',
        },
        {
          id: 6,
          kind: 'expense',
          bookedOn: '2024-04-28',
          purpose: 'Übertrag',
          amountCents: 100,
          accountNumber: '1015453600',
        },
        {
          id: 7,
          kind: 'expense',
          bookedOn: '2023-06-01',
          purpose: 'Gebühr',
          amountCents: 50,
          accountNumber: '31838740',
        },
      ],
      applications: [],
      balances: {},
      statements: [
        {
          accountNumber: '1015453600',
          statementNumber: '1/2025',
          closingCents: 0,
          closingOn: '2025-04-28',
        },
        {
          accountNumber: '31838740',
          statementNumber: '1/2025',
          closingCents: 100,
          closingOn: '2025-03-31',
        },
        {
          accountNumber: '31838740',
          statementNumber: '2/2025',
          closingCents: 2628733,
          closingOn: '2025-11-30',
        },
      ],
    });
    const year = model.yearSections[0].chapters.jahresabschluss;
    expect(year.incomeCents).toBe(144);
    expect(year.expenseCents).toBe(1036);
    expect(year.note).toMatch(/Interne Überträge/);
    const sparkonto = year.accounts.find((account) => account.accountNumber === '1015453600');
    const hauptkonto = year.accounts.find((account) => account.accountNumber === '31838740');
    expect(sparkonto.expenses.map((row) => row.amountCents)).toEqual([36]);
    expect(sparkonto.income.map((row) => row.amountCents)).toEqual([144]);
    expect(sparkonto.transfers).toEqual([
      expect.objectContaining({
        amountCents: 4426897,
        kind: 'expense',
        note: 'Interner Übertrag 28.04.25, 44.268,97 EUR. Das ist keine Ausgabe und steht nicht in den Gesamtausgaben.',
      }),
    ]);
    expect(hauptkonto.transfers[0].note).toBe(
      'Interner Übertrag 28.04.25, 44.268,97 EUR. Das ist keine Einnahme und steht nicht in den Gesamteinnahmen.'
    );
    expect(hauptkonto.income).toHaveLength(0);
    expect(sparkonto.closingLabel).toBe('Kontostand vom 28.04.25: 0,00 EUR (letzter Auszug)');
    expect(hauptkonto.closingLabel).toBe('Kontostand vom 30.11.25: 26.287,33 EUR (letzter Auszug)');
    expect(model.yearSections[1].chapters.jahresabschluss.accounts[0].closingLabel).toBe('');
    const earlier = model.yearSections[1].chapters.jahresabschluss;
    expect(earlier.expenseCents).toBe(0);
    expect(earlier.accounts).toHaveLength(1);
    expect(model.yearSections[2].chapters.jahresabschluss.expenseCents).toBe(50);
    const gaps = listFinanzamtBerichtGaps(model).map((gap) => gap.text);
    expect(gaps.some((text) => text.includes('Keine importierten Kontobuchungen'))).toBe(false);
  });

  it('führt die Neuanlage des Termingelds als internen Übertrag und nennt die Eröffnung', async () => {
    const entries = [
      {
        id: 1,
        kind: 'expense',
        bookedOn: '2025-11-17',
        purpose: 'Spar/Fest/Termingeld Neuanlage',
        amountCents: 2500000,
        accountNumber: '31838740',
        statementNumber: '4/2025',
      },
      {
        id: 2,
        kind: 'income',
        bookedOn: '2025-11-17',
        purpose: 'Neuanlage von Kto.',
        amountCents: 2500000,
        accountNumber: '3031838741',
        statementNumber: '1/2025',
      },
      {
        id: 3,
        kind: 'expense',
        bookedOn: '2025-12-01',
        purpose: 'Material',
        amountCents: 100,
        accountNumber: '31838740',
      },
    ];
    const model = buildFinanzamtBerichtModel({
      years: [2025],
      entries,
      applications: [],
      statements: [],
    });
    const year = model.yearSections[0].chapters.jahresabschluss;
    expect(year.expenseCents).toBe(100);
    expect(year.incomeCents).toBe(0);
    const term = year.accounts.find((account) => account.accountNumber === '3031838741');
    const haupt = year.accounts.find((account) => account.accountNumber === '31838740');
    expect(term.openedLabel).toBe('Eröffnet am 17.11.25');
    expect(haupt.openedLabel).toBe('');
    expect(haupt.expenses.map((row) => row.amountCents)).toEqual([100]);
    expect(term.income).toHaveLength(0);
    expect(term.transfers).toHaveLength(1);
    expect(haupt.transfers).toHaveLength(1);
    const missingInflow = buildFinanzamtBerichtModel({
      years: [2025],
      entries: [entries[0], entries[2]],
      applications: [],
      statements: [],
    });
    expect(missingInflow.yearSections[0].chapters.jahresabschluss.expenseCents).toBe(100);
    const bytes = await buildFinanzamtBerichtPdf({
      years: [2025],
      entries,
      applications: [],
      statements: [],
    });
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({
      data: Uint8Array.from(bytes),
      isEvalSupported: false,
      useSystemFonts: true,
      useWorkerFetch: false,
    });
    const rendered = await task.promise;
    const parts = [];
    for (let number = 1; number <= rendered.numPages; number += 1) {
      const page = await rendered.getPage(number);
      const content = await page.getTextContent();
      for (const item of content.items) parts.push(String(item.str ?? ''));
    }
    const text = parts.join(' ').replace(/\s+/g, ' ');
    expect(text).toContain('Eröffnet am 17.11.25');
    expect(text).toContain('Ausgaben gesamt: 1,00 EUR');
  });

  it('nimmt den neuen Kontostand vom letzten Auszug des Jahres', () => {
    const account = '31838740';
    expect(latestStatementClosingLabel(null, account, 2025)).toBe('');
    expect(
      latestStatementClosingLabel(
        [
          null,
          {
            statementNumber: '1/1899',
            closingOn: '2025-05-01',
            closingCents: 30,
            accountNumber: account,
          },
          {
            statementNumber: '1/2101',
            closingOn: '2101-01-01',
            closingCents: 1,
            accountNumber: account,
          },
          { statementNumber: 'nope', closingOn: 'abcd', closingCents: 1, accountNumber: account },
          { closingOn: '1899-01-01', closingCents: 1, accountNumber: account },
          {
            statementNumber: '1/2024',
            closingOn: '2024-12-31',
            closingCents: 9,
            accountNumber: account,
          },
          {
            statementNumber: '1/2025',
            closingOn: '2025-01-31',
            closingCents: null,
            accountNumber: account,
          },
          {
            statementNumber: '1/2025',
            closingOn: '2025-01-31',
            closingCents: '',
            accountNumber: account,
          },
          {
            statementNumber: '1/2025',
            closingOn: '2025-01-31',
            closingCents: 1.5,
            accountNumber: account,
          },
          {
            statementNumber: '1/2025',
            closingOn: '2025-01-31',
            closingCents: 10,
            accountNumber: '3031838740',
          },
          { statementNumber: '1/2025', closingOn: '2025-01-31', closingCents: 10 },
          { statementNumber: '4/2025', closingCents: 40, accountNumber: account },
          {
            statementNumber: '2/2025',
            closingOn: '2025-02-01',
            closingCents: 10,
            accountNumber: account,
          },
          { statementNumber: '2/2025', closingOn: null, closingCents: 11, accountNumber: account },
          {
            statementNumber: '',
            closingOn: '2025-12-31',
            closingCents: 99,
            accountNumber: account,
          },
          {
            statementNumber: '3/2025',
            closingOn: '2025-06-30',
            closingCents: 500,
            accountNumber: account,
          },
        ],
        account,
        2025
      )
    ).toBe('Kontostand vom 30.06.25: 5,00 EUR (letzter Auszug)');
    expect(
      latestStatementClosingLabel(
        [
          {
            statementNumber: '2/2025',
            closingOn: '2025-02-01',
            closingCents: 10,
            accountNumber: account,
          },
          {
            statementNumber: '2/2025',
            closingOn: '2025-08-15',
            closingCents: 20,
            accountNumber: account,
          },
        ],
        account,
        2025
      )
    ).toBe('Kontostand vom 15.08.25: 0,20 EUR (letzter Auszug)');
    expect(
      latestStatementClosingLabel(
        [
          { closingOn: '2025-01-01', closingCents: 5, accountNumber: account },
          { closingOn: '2025-03-01', closingCents: 7, accountNumber: account },
        ],
        undefined,
        2025
      )
    ).toBe('');
    expect(
      latestStatementClosingLabel(
        [{ closingOn: '2025-03-01', closingCents: 7, accountNumber: '' }],
        undefined,
        2025
      )
    ).toBe('Kontostand vom 01.03.25: 0,07 EUR (letzter Auszug)');
    expect(
      latestStatementClosingLabel(
        [{ statementNumber: '8/2025', closingOn: '', closingCents: 10, accountNumber: account }],
        account,
        2025
      )
    ).toBe('');
  });

  it('nennt das aufgelöste Sparkonto und setzt den Hinweis fett und größer', async () => {
    const bytes = await buildFinanzamtBerichtPdf({
      years: [2025],
      entries: [
        {
          id: 1,
          kind: 'expense',
          bookedOn: '2025-04-28',
          purpose: 'Übertrag',
          amountCents: 100,
          accountNumber: '1015453600',
        },
      ],
      applications: [],
      balances: {},
      statements: [
        {
          accountNumber: '1015453600',
          statementNumber: '1/2025',
          closingCents: 0,
          closingOn: '2025-04-28',
        },
      ],
    });
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({
      data: Uint8Array.from(bytes),
      isEvalSupported: false,
      useSystemFonts: true,
      useWorkerFetch: false,
    });
    const rendered = await task.promise;
    const items = [];
    for (let number = 1; number <= rendered.numPages; number += 1) {
      const page = await rendered.getPage(number);
      const content = await page.getTextContent();
      for (const item of content.items) {
        const text = String(item.str ?? '').trim();
        if (!text) continue;
        items.push({
          text,
          size: Math.max(item.height ?? 0, Math.abs(item.transform?.[3] ?? 0)),
          font: String(item.fontName ?? ''),
        });
      }
    }
    const text = items
      .map((item) => item.text)
      .join(' ')
      .replace(/\s+/g, ' ');
    expect(text).toContain('SparKonto - aufgelöst');
    expect(text).toContain('Diese Konto wurde am 28.04.2024 aufgelöst');
    expect(text).toContain('Konto 31838740 gutgeschrieben');
    expect(text).toContain('Ausgaben gesamt: 0,00 EUR');
    expect(text).toContain(
      'Interner Übertrag 28.04.25, 1,00 EUR. Das ist keine Ausgabe und steht nicht in den Gesamtausgaben.'
    );
    expect(text).toContain('Kontostand vom 28.04.25: 0,00 EUR (letzter Auszug)');
    const boldFont = items.find((item) => item.text.includes('SparKonto - aufgelöst'))?.font;
    const plainFont = items.find((item) => item.text.includes('Anforderung'))?.font;
    const notice = items.filter(
      (item) => item.text.includes('Diese Konto wurde') || item.text.includes('gutgeschrieben')
    );
    expect(boldFont).toBeTruthy();
    expect(plainFont).toBeTruthy();
    expect(boldFont).not.toBe(plainFont);
    expect(notice.length).toBeGreaterThan(0);
    expect(notice.every((item) => item.font === boldFont && item.size > 10)).toBe(true);
  });
});
