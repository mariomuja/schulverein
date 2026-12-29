import { describe, expect, it } from 'vitest';
import {
  alreadyImportedMessage,
  datedCents,
  planStatementImport,
  saveStatementParts,
} from '../lib/ledger-import.mjs';
import { buildLedgerPdf, ledgerReportSections } from '../lib/ledger-pdf.js';
import {
  listLedgerEntries,
  listStatementBalanceRows,
  listStatementClosings,
  listStatementFiles,
  readLedgerAccountBalances,
  readLedgerBalanceCents,
} from '../lib/ledger.mjs';
import { PDFDocument } from 'pdf-lib';
import {
  closedSparkontoNotice,
  compareLedgerAccounts,
  initialLedgerAccount,
  isInternalAccountShift,
  isLedgerAccountOpening,
  ledgerAccountLabel,
  ledgerAccountOpenedOn,
  ledgerAmountLabel,
  ledgerBalanceAfterImport,
  ledgerBalanceNotice,
  ledgerDateLabel,
  ledgerMatches,
  ledgerSummaryLines,
  ledgerSummaryLinesForYear,
  newerStatementBalance,
  openingLedgerBalanceCents,
  selectedLedgerAccount,
  sortLedgerEntries,
  statementNumberLabel,
} from '../lib/ledger-view.mjs';
import { cleanPurpose } from '../lib/purpose.mjs';
import {
  accountNumberFromName,
  assignStatementAccount,
  continueStatementPages,
  fillMissingStatementNumbers,
  parseStatementItems,
  parseUmsatzlisteItems,
  resolveAccountNumber,
  splitStatementItems,
  statementYearFromName,
  statementCatalog,
  statementFileFor,
  statementsForAccount,
} from '../lib/statement.mjs';
import { useTestState } from './helpers.js';

useTestState();

function item(page, x, y, str) {
  return { page, x, y, str };
}

function fixture() {
  return [
    item(1, 430, 740, 'Kontonummer'),
    item(1, 502, 740, '1000000001'),
    item(1, 335, 732, 'VReG-Termingeld'),
    item(1, 431, 732, '6'),
    item(1, 443, 732, 'Monate'),
    item(1, 510, 690, 'Nr.'),
    item(1, 544, 690, '1/2026'),
    item(1, 40, 526, 'Bu-Tag'),
    item(1, 90, 526, 'Wert'),
    item(1, 124, 526, 'Vorgang'),
    item(1, 256, 512, 'alter'),
    item(1, 292, 512, 'Kontostand'),
    item(1, 358, 512, 'vom'),
    item(1, 382, 512, '15.12.2025'),
    item(1, 514, 512, '100,00'),
    item(1, 574, 512, 'H'),
    item(1, 40, 500, '20.12.'),
    item(1, 82, 500, '20.12.'),
    item(1, 124, 500, 'Zins'),
    item(1, 538, 500, '1,00'),
    item(1, 574, 500, 'H'),
    item(1, 40, 470, '02.01.'),
    item(1, 82, 470, '02.01.'),
    item(1, 124, 470, 'Beitrag'),
    item(1, 538, 470, '25,00'),
    item(1, 574, 470, 'H'),
    item(1, 40, 450, '03.01.'),
    item(1, 82, 450, '03.01.'),
    item(1, 124, 450, 'Material'),
    item(1, 180, 450, 'Überweisungsauftrag'),
    item(1, 538, 450, '10,50'),
    item(1, 574, 450, 'S'),
    item(1, 124, 438, 'Farbe'),
    item(1, 180, 438, 'IBAN:'),
    item(1, 230, 438, 'DE00000000000000000000'),
    item(1, 300, 438, 'CRED:'),
    item(1, 340, 438, 'DE00ZZZ00000000000'),
    item(1, 124, 426, 'Werk'),
    item(1, 420, 426, 'scha'),
    item(1, 124, 414, 'tzraum'),
    item(1, 40, 402, '04.01.'),
    item(1, 82, 402, '04.01.'),
    item(1, 124, 402, 'Zinsauszahlung'),
    item(1, 220, 402, 'auf'),
    item(1, 248, 402, 'Kto.'),
    item(1, 290, 402, '/'),
    item(1, 310, 402, '1'),
    item(1, 538, 402, '55,22'),
    item(1, 574, 402, 'S'),
    item(1, 256, 390, 'neuer'),
    item(1, 292, 390, 'Kontostand'),
    item(1, 358, 390, 'vom'),
    item(1, 382, 390, '31.01.2026'),
    item(1, 514, 390, '115,50'),
    item(1, 574, 390, 'H'),
    item(1, 256, 376, 'neuer'),
    item(1, 292, 376, 'Kontostand'),
    item(1, 358, 376, 'vom'),
    item(1, 382, 376, '15.01.2026'),
    item(1, 514, 376, '10,00'),
    item(1, 574, 376, 'H'),
    item(1, 55, 360, 'Sie'),
    item(1, 90, 360, 'haben'),
    item(1, 140, 360, 'eine'),
    item(1, 180, 360, 'Bankmitteilung'),
  ];
}

describe('Kontoauszug', () => {
  it('übernimmt die Auszug-Nr. von der anderen Seite desselben Kontos', () => {
    const filled = fillMissingStatementNumbers([
      { account: '31838740', statementNumber: '3/2025', page: 1 },
      { account: '31838740', statementNumber: '', page: 2 },
      { account: '3031838740', statementNumber: '', page: 3 },
    ]);
    expect(filled.map((page) => page.statementNumber)).toEqual(['3/2025', '3/2025', '']);
    const open = fillMissingStatementNumbers([
      { account: '31838740', statementNumber: '3/2025', page: 1 },
      { account: '31838740', statementNumber: '4/2025', page: 2 },
      { account: '31838740', statementNumber: '', page: 3 },
    ]);
    expect(open[2].statementNumber).toBe('4/2025');
    expect(
      continueStatementPages([
        { account: '31838740', statementNumber: '6/2022', page: 1 },
        { account: '31838740', statementNumber: '', page: 2 },
        { account: '31838740', statementNumber: '7/2022', page: 3 },
      ]).map((page) => page.statementNumber)
    ).toEqual(['6/2022', '6/2022', '7/2022']);
  });

  it('trennt Einnahmen und Ausgaben und lässt Kontostand und IBAN weg', () => {
    const parsed = parseStatementItems(fixture());
    expect(parsed.ok).toBe(true);
    expect(
      parsed.entries.map((entry) => [entry.kind, entry.bookedOn, entry.purpose, entry.amountCents])
    ).toEqual([
      ['income', '2025-12-20', 'Zins', 100],
      ['income', '2026-01-02', 'Beitrag', 2500],
      ['expense', '2026-01-03', 'Material Farbe Werk schatzraum', 1050],
      ['expense', '2026-01-04', 'Zinsauszahlung auf Kto. / 1', 5522],
    ]);
    expect(parsed.accountNumber).toBe('1000000001');
    expect(parsed.statementNumber).toBe('1/2026');
    expect(parsed.entries[0].statementNumber).toBe('1/2026');
    expect(resolveAccountNumber('', '1000000002_2026_Nr.001_Kontoauszug.pdf')).toBe('1000000002');
    expect(resolveAccountNumber('1000000001', '1000000002_2026_Nr.001_Kontoauszug.pdf')).toBe(
      '1000000001'
    );
    const fromPage = assignStatementAccount(parsed, 'auszüge 25.pdf');
    expect(fromPage.accountNumber).toBe('1000000001');
    expect(fromPage.statementKey.startsWith('1000000001|')).toBe(true);
    expect(fromPage.entries.every((entry) => entry.accountNumber === '1000000001')).toBe(true);
    const withoutPageAccount = { ...parsed, accountNumber: '' };
    const termingeld6 = assignStatementAccount(
      withoutPageAccount,
      '3031838740_2026_Nr.001_Kontoauszug.pdf'
    );
    const termingeld3 = assignStatementAccount(
      withoutPageAccount,
      '3031838741_2026_Nr.001_Kontoauszug.pdf'
    );
    const interest6 = termingeld6.entries.find((entry) =>
      entry.purpose.startsWith('Zinsauszahlung auf Kto.')
    );
    const interest3 = termingeld3.entries.find((entry) =>
      entry.purpose.startsWith('Zinsauszahlung auf Kto.')
    );
    expect(interest6.kind).toBe('expense');
    expect(interest3.kind).toBe('expense');
    expect(interest6.accountNumber).toBe('3031838740');
    expect(interest3.accountNumber).toBe('3031838741');
    const standard = assignStatementAccount(
      parseStatementItems([
        item(1, 40, 526, 'Bu-Tag'),
        item(1, 256, 512, 'alter'),
        item(1, 292, 512, 'Kontostand'),
        item(1, 382, 512, '01.11.2026'),
        item(1, 40, 490, '17.11.'),
        item(1, 124, 490, 'Zinsen'),
        item(1, 538, 490, '46,02'),
        item(1, 574, 490, 'H'),
      ]),
      '31838740_2026_Nr.004_Kontoauszug.pdf'
    );
    const received = standard.entries.find((entry) => entry.purpose === 'Zinsen');
    expect(received.accountNumber).toBe('31838740');
    expect(received.kind).toBe('income');
    expect(received.amountCents).toBe(4602);
    expect(termingeld6.entries.every((entry) => entry.accountNumber === '3031838740')).toBe(true);
    expect(termingeld3.entries.every((entry) => entry.accountNumber === '3031838741')).toBe(true);
    expect(interest6.entryKey).not.toBe(interest3.entryKey);
    expect(termingeld6.statementKey.startsWith('3031838740|')).toBe(true);
    expect(accountNumberFromName('31838740_2026_Nr.004_Kontoauszug.pdf')).toBe('31838740');
    expect(accountNumberFromName('3031838740_2026_Nr.001_Kontoauszug.pdf')).toBe('3031838740');
    expect(accountNumberFromName('3031838741_2026_Nr.002_Kontoauszug.pdf')).toBe('3031838741');
    expect(accountNumberFromName('Notiz_31838740_Kontoauszug.pdf')).toBe('');
    expect(accountNumberFromName('notiz.pdf')).toBe('');
    expect(statementYearFromName('31838740_2024_Nr.003_Kontoauszug.pdf')).toBe('2024');
    expect(statementYearFromName('3031838741_2026_Nr.002_Kontoauszug.pdf')).toBe('2026');
    expect(statementYearFromName('notiz.pdf')).toBe('');
    expect(statementYearFromName('Notiz_31838740_Kontoauszug.pdf')).toBe('');
    const listed = statementsForAccount(
      [
        { name: '31838740_2026_Nr.004_Kontoauszug.pdf' },
        { name: '31838740_2024_Nr.003_Kontoauszug.pdf' },
        { name: '3031838740_2026_Nr.001_Kontoauszug.pdf' },
        { name: 'notiz.pdf' },
      ],
      '31838740'
    );
    expect(listed.map((file) => file.name)).toEqual([
      '31838740_2026_Nr.004_Kontoauszug.pdf',
      '31838740_2024_Nr.003_Kontoauszug.pdf',
    ]);
    expect(statementsForAccount(listed, '31838740', 2024).map((file) => file.name)).toEqual([
      '31838740_2024_Nr.003_Kontoauszug.pdf',
    ]);
    const bundled = statementsForAccount(
      [
        { name: 'auszüge 25.pdf', accountNumbers: '31838740 1015453600', statementYears: '2025' },
        { name: '3031838740_2026_Nr.001_Kontoauszug.pdf' },
      ],
      '1015453600',
      '2025'
    );
    expect(bundled.map((file) => file.name)).toEqual(['auszüge 25.pdf']);
    const filesForNumber = [
      { id: 1, name: '31838740_2026_Nr.004_Kontoauszug.pdf' },
      { id: 2, name: 'Kto. 31838740 Auszug 03-2025.pdf' },
      {
        id: 3,
        name: 'auszüge 25.pdf',
        accountNumbers: '31838740 1015453600',
        statementYears: '2025',
      },
      { id: 4, name: '3031838740_2026_Nr.001_Kontoauszug.pdf' },
    ];
    expect(statementFileFor(filesForNumber, '31838740', '4/2026')?.id).toBe(1);
    expect(
      statementCatalog({
        files: [
          { id: 1, name: '31838740_2026_Nr.004_Kontoauszug.pdf' },
          { id: 2, name: '31838740_2024_Nr.002_Kontoauszug.pdf' },
          { id: 7, name: '31838740_2022_Nr.008_Kontoauszug.pdf' },
          { id: 8, name: '3031838740_2026_Nr.001_Kontoauszug.pdf' },
        ],
        closings: [{ accountNumber: '31838740', statementNumber: '5/2025' }],
        entries: [{ accountNumber: '31838740', statementNumber: '4/2026' }],
        accountNumber: '31838740',
      }).map((item) => item.label)
    ).toEqual(['04/2026', '05/2025', '02/2024']);
    expect(statementCatalog({ accountNumber: '31838740' })).toEqual([]);
    expect(statementFileFor(filesForNumber, '31838740', '04/2026')?.id).toBe(1);
    expect(statementFileFor(filesForNumber, '31838740', '3/2025')?.id).toBe(2);
    expect(
      statementFileFor(
        [
          { id: 2, name: 'Kto. 31838740 Auszug 03-2025.pdf' },
          { id: 5, name: '31838740_2025_Nr.003_Kontoauszug_vom_2025.09.29.pdf' },
        ],
        '31838740',
        '3/2025'
      )?.id
    ).toBe(5);
    expect(statementFileFor(filesForNumber, '1015453600', '1/2025')?.id).toBe(3);
    expect(statementFileFor(filesForNumber, '31838740', '1/2025')?.id).toBe(3);
    expect(statementFileFor(filesForNumber, '31838740', '1/2026')).toBeNull();
    expect(statementFileFor(filesForNumber, '31838740', 'nein')).toBeNull();
    expect(statementFileFor(null, '31838740', '4/2026')).toBeNull();
    expect(
      statementsForAccount(
        [{ name: 'auszüge 25.pdf', accountNumbers: '31838740 1015453600', statementYears: '2025' }],
        '1015453600',
        '2026'
      )
    ).toEqual([]);
    const secondPage = fixture().map((token) => ({ ...token, page: 2 }));
    const otherAccount = secondPage.map((token) => {
      if (token.str === '1000000001') return { ...token, str: '1000000002' };
      if (token.str === '1/2026') return { ...token, str: '2/2026' };
      return token;
    });
    const split = splitStatementItems([...fixture(), ...otherAccount]);
    expect(split.statements.map((part) => part.accountNumber).sort()).toEqual([
      '1000000001',
      '1000000002',
    ]);
    expect(split.statements.map((part) => part.statementNumber).sort()).toEqual([
      '1/2026',
      '2/2026',
    ]);
    expect(split.statements.every((part) => part.entries.length > 0)).toBe(true);
    expect(ledgerAccountLabel('31838740')).toBe('31838740 (Hauptkonto)');
    expect(ledgerAccountLabel('3031838740')).toBe('3031838740 (Termingeld 6 Monate)');
    expect(ledgerAccountLabel('3031838741')).toBe('3031838741 (Termingeld 3 Monate)');
    expect(ledgerAccountLabel('1015453600')).toBe('1015453600 (SparKonto - aufgelöst)');
    expect(closedSparkontoNotice).toBe(
      'Diese Konto wurde am 28.04.2024 aufgelöst. Das Guthaben wurde auf Konto 31838740 gutgeschrieben.'
    );
    expect(
      ['3031838741', '1015453600', '31838740', '3031838740', '10000001'].sort(compareLedgerAccounts)
    ).toEqual(['10000001', '31838740', '3031838740', '3031838741', '1015453600']);
    expect(ledgerAccountLabel('10000001')).toBe('10000001');
    expect(initialLedgerAccount(['10000001', '31838740', '3031838740'])).toBe('31838740');
    expect(initialLedgerAccount(['10000001'])).toBe('10000001');
    expect(selectedLedgerAccount(['10000001', '31838740', '10000002'], '10000002')).toBe(
      '10000002'
    );
    expect(selectedLedgerAccount(['10000001', '31838740'], '')).toBe('31838740');
    expect(selectedLedgerAccount(['10000001', '31838740'], 'kein-konto')).toBe('31838740');
    expect(parsed.statementKey).toBe('termingeld-6|1/2026|2026|2026-01-31');
    expect(parsed.openingBalanceCents).toBe(10000);
    expect(parsed.openingBalanceOn).toBe('2025-12-15');
    expect(parsed.closingBalanceCents).toBe(11550);
    expect(parsed.closingBalanceOn).toBe('2026-01-31');
    expect(newerStatementBalance('2026-11-10', '2026-12-07')).toBe(true);
    expect(newerStatementBalance('2026-12-07', '2026-11-10')).toBe(false);
    expect(newerStatementBalance('2026-11-17', '2026-11-17')).toBe(false);
    expect(newerStatementBalance('', '2026-11-17')).toBe(true);
    const debit = fixture().map((token) =>
      token.y === 390 && token.str === 'H' ? { ...token, str: 'S' } : token
    );
    expect(parseStatementItems(debit).closingBalanceCents).toBe(-11550);
    expect(
      parsed.entries.some((entry) => /Überweisungsauftrag|Echtzeitüberweisung/.test(entry.purpose))
    ).toBe(false);
    expect(parsed.entries.some((entry) => /DE\d|IBAN/i.test(entry.purpose))).toBe(false);
    expect(parsed.entries.some((entry) => entry.purpose.includes('Bankmitteilung'))).toBe(false);
    expect(parsed.entries.some((entry) => entry.purpose.includes('Kontostand'))).toBe(false);
    const again = parseStatementItems(fixture());
    expect(again.entries.map((entry) => entry.entryKey)).toEqual(
      parsed.entries.map((entry) => entry.entryKey)
    );
    expect(again.statementKey).toBe(parsed.statementKey);
    const first = planStatementImport({ entries: parsed.entries });
    expect(first.duplicate).toBe(false);
    expect(first.entries).toHaveLength(4);
    const second = planStatementImport({ known: true, entries: parsed.entries });
    expect(second.duplicate).toBe(true);
    expect(second.entries).toEqual([]);
    const stored = planStatementImport({
      matched: new Set(parsed.entries.map((entry) => entry.entryKey)),
      entries: parsed.entries,
    });
    expect(stored.duplicate).toBe(true);
    expect(stored.entries).toEqual([]);
    expect(alreadyImportedMessage).toBe('Dieser Kontoauszug wurde bereits importiert.');
    const other = fixture().map((token) =>
      token.str === '1/2026' ? { ...token, str: '2/2026' } : token
    );
    const parsedOther = parseStatementItems(other);
    expect(parsedOther.statementKey).not.toBe(parsed.statementKey);
    const fresh = planStatementImport({
      matched: new Set(parsed.entries.map((entry) => entry.entryKey)),
      entries: parsedOther.entries,
    });
    expect(fresh.duplicate).toBe(false);
    expect(fresh.entries).toHaveLength(parsedOther.entries.length);
  });

  it('lässt Überweisungsauftrag und Echtzeitüberweisung als ganze Wörter weg', () => {
    expect(cleanPurpose('Spende Überweisungsauftrag Echtzeitüberweisung.')).toBe('Spende.');
    expect(cleanPurpose('Echtzeitüberweisung: Material')).toBe('Material');
    expect(cleanPurpose('Überweisung bleibt')).toBe('Überweisung bleibt');
    expect(cleanPurpose('echtzeitüberweisung bleibt')).toBe('echtzeitüberweisung bleibt');
  });

  it('lehnt ein Dokument ohne Buchungsspalten ab', () => {
    expect(parseStatementItems([item(1, 40, 100, '01.01.'), item(1, 574, 100, 'H')]).ok).toBe(
      false
    );
  });

  it('liest das ältere Format mit Auszug und setzt Folgeseiten fort', () => {
    const first = [
      item(1, 430, 740, 'Kontonummer'),
      item(1, 502, 740, '31838740'),
      item(1, 500, 690, 'Auszug'),
      item(1, 544, 690, '6/2022'),
      item(1, 40, 526, 'Bu-Tag'),
      item(1, 256, 512, 'alter'),
      item(1, 292, 512, 'Kontostand'),
      item(1, 358, 512, 'vom'),
      item(1, 382, 512, '16.08.2022'),
      item(1, 514, 512, '100,00'),
      item(1, 574, 512, 'H'),
      item(1, 40, 490, '23.08.'),
      item(1, 124, 490, 'Beitrag'),
      item(1, 538, 490, '25,00'),
      item(1, 574, 490, 'H'),
    ];
    const second = [
      item(2, 430, 740, 'Kontonummer'),
      item(2, 502, 740, '31838740'),
      item(2, 40, 526, 'Bu-Tag'),
      item(2, 40, 500, '04.10.'),
      item(2, 124, 500, 'Material'),
      item(2, 180, 500, 'Überweisungsauftrag'),
      item(2, 538, 500, '10,50'),
      item(2, 574, 500, 'S'),
      item(2, 256, 390, 'neuer'),
      item(2, 292, 390, 'Kontostand'),
      item(2, 358, 390, 'vom'),
      item(2, 382, 390, '04.10.2022'),
      item(2, 500, 390, '114,50'),
      item(2, 574, 390, 'H'),
    ];
    const parsed = parseStatementItems([...first, ...second]);
    expect(parsed.ok).toBe(true);
    expect(parsed.accountNumber).toBe('31838740');
    expect(parsed.statementNumber).toBe('6/2022');
    expect(parsed.closingBalanceOn).toBe('2022-10-04');
    expect(parsed.closingBalanceCents).toBe(11450);
    expect(
      parsed.entries.map((entry) => [entry.kind, entry.bookedOn, entry.statementNumber])
    ).toEqual([
      ['income', '2022-08-23', '6/2022'],
      ['expense', '2022-10-04', '6/2022'],
    ]);
    const third = [
      item(3, 430, 740, 'Kontonummer'),
      item(3, 502, 740, '31838740'),
      item(3, 500, 690, 'Auszug'),
      item(3, 544, 690, '7/2022'),
      item(3, 40, 526, 'Bu-Tag'),
      item(3, 256, 512, 'alter'),
      item(3, 292, 512, 'Kontostand'),
      item(3, 382, 512, '04.10.2022'),
      item(3, 514, 512, '114,50'),
      item(3, 574, 512, 'H'),
      item(3, 40, 490, '01.11.'),
      item(3, 124, 490, 'Spende'),
      item(3, 538, 490, '5,00'),
      item(3, 574, 490, 'H'),
      item(3, 256, 390, 'neuer'),
      item(3, 292, 390, 'Kontostand'),
      item(3, 382, 390, '15.11.2022'),
      item(3, 500, 390, '119,50'),
      item(3, 574, 390, 'H'),
    ];
    const split = splitStatementItems([...first, ...second, ...third]);
    expect(split.statements.map((part) => part.statementNumber)).toEqual(['6/2022', '7/2022']);
    expect(split.statements[0].closingBalanceCents).toBe(11450);
    expect(split.statements[0].entries).toHaveLength(2);
    expect(split.statements[1].closingBalanceOn).toBe('2022-11-15');
    expect(split.statements[1].entries[0].statementNumber).toBe('7/2022');
    expect(split.skippedPages).toEqual([]);
    const debit = [...first, ...second].map((token) =>
      token.page === 2 && token.y === 390 && token.str === 'H' ? { ...token, str: 'S' } : token
    );
    expect(parseStatementItems(debit).closingBalanceCents).toBe(-11450);
  });

  it('liest die Umsatzliste mit AUZ und mehreren Auszügen', () => {
    const items = [
      item(1, 51, 790, 'Umsatzliste Übersicht'),
      item(1, 362, 791, 'Kontonummer:'),
      item(1, 506, 791, '31838740'),
      item(1, 51, 638, 'Budat'),
      item(1, 115, 638, 'Valuta'),
      item(1, 207, 638, 'AUZ'),
      item(1, 250, 638, 'Buchungstexte'),
      item(1, 519, 638, 'Betrag'),
      item(1, 51, 629, '31.08.2026'),
      item(1, 115, 629, '31.08.2026'),
      item(1, 187, 629, '905'),
      item(1, 207, 629, '3'),
      item(1, 249, 629, 'Abschluss'),
      item(1, 520, 629, '-2,90'),
      item(1, 79, 620, 'Abschluss per 31.08.2026'),
      item(1, 51, 599, '17.08.2026'),
      item(1, 115, 599, '17.08.2026'),
      item(1, 187, 599, '947'),
      item(1, 207, 599, '3'),
      item(1, 249, 599, 'Zinsen'),
      item(1, 520, 599, '36,81'),
      item(2, 51, 638, 'Budat'),
      item(2, 207, 638, 'AUZ'),
      item(2, 51, 257, '16.03.2026'),
      item(2, 115, 257, '16.03.2026'),
      item(2, 187, 257, '8020'),
      item(2, 207, 257, '1'),
      item(2, 249, 257, 'Echtzeitüberweisung'),
      item(2, 520, 257, '-25,00'),
      item(2, 79, 246, 'Material SecureGo plus'),
    ];
    const split = splitStatementItems(items);
    expect(split.statements.map((part) => part.statementNumber)).toEqual(['1/2026', '3/2026']);
    expect(split.statements[0].accountNumber).toBe('31838740');
    expect(split.statements[0].entries).toEqual([
      expect.objectContaining({
        kind: 'expense',
        bookedOn: '2026-03-16',
        amountCents: 2500,
        statementNumber: '1/2026',
        purpose: 'Material',
      }),
    ]);
    expect(split.statements[1].entries.map((entry) => [entry.kind, entry.amountCents])).toEqual([
      ['income', 3681],
      ['expense', 290],
    ]);
    expect(split.statements[1].closingBalanceOn).toBe('2026-08-31');
    expect(split.statements[1].closingBalanceCents).toBeNull();
    expect(parseUmsatzlisteItems(items).statements).toHaveLength(2);
    expect(splitStatementItems(fixture()).statements[0].statementNumber).toBe('1/2026');
  });

  it('speichert einen fehlenden Kontostand nicht als Null', () => {
    expect(datedCents(null, '2026-08-31')).toEqual({ cents: null, on: null });
    expect(datedCents(0, '2026-08-31')).toEqual({ cents: 0, on: '2026-08-31' });
  });

  it('leitet fehlende Kontostände aus dem vorherigen Saldo und den Buchungen ab', async () => {
    const updates = [];
    globalThis.__pg.query.mockImplementation(async (text, params) => {
      const sql = String(text);
      if (sql.includes('FROM imported_statements WHERE statement_key')) return { rows: [] };
      if (sql.includes('INSERT INTO ledger_entries')) return { rows: [], rowCount: 1 };
      if (sql.includes('SELECT ledger_balance_cents FROM settings'))
        return { rows: [{ ledger_balance_cents: 3517040 }] };
      if (sql.includes('UPDATE settings SET ledger_balance_cents'))
        return { rows: [], rowCount: 1 };
      if (sql.includes('INSERT INTO imported_statements')) return { rows: [], rowCount: 1 };
      if (sql.includes('FROM imported_statements') && sql.includes('WHERE account_number')) {
        return {
          rows: [
            {
              statement_number: '11/2024',
              opening_cents: 3491615,
              opening_on: '2024-10-31',
              closing_cents: 3517040,
              closing_on: '2024-11-29',
            },
            {
              statement_number: '12/2024',
              opening_cents: null,
              opening_on: null,
              closing_cents: null,
              closing_on: '2024-12-30',
            },
            {
              statement_number: '01/2025',
              opening_cents: null,
              opening_on: null,
              closing_cents: null,
              closing_on: '2025-02-28',
            },
            {
              statement_number: '03/2025',
              opening_cents: 5848826,
              opening_on: '2025-06-18',
              closing_cents: 5279133,
              closing_on: '2025-09-29',
            },
          ],
        };
      }
      if (sql.includes('FROM ledger_entries') && sql.includes('GROUP BY statement_number')) {
        return {
          rows: [
            {
              statement_number: '12/2024',
              income_cents: 5000,
              expense_cents: 575,
              first_on: '2024-12-30',
              last_on: '2024-12-30',
            },
            {
              statement_number: '01/2025',
              income_cents: 100,
              expense_cents: 40,
              first_on: '2025-01-08',
              last_on: '2025-02-28',
            },
          ],
        };
      }
      if (sql.includes('UPDATE imported_statements') && sql.includes('opening_cents = $3')) {
        updates.push(params);
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    await saveStatementParts(globalThis.__pg.query, [
      {
        ok: true,
        accountNumber: '31838740',
        statementKey: 'umsatz|12/2024|2024-12-30',
        statementNumber: '12/2024',
        openingBalanceCents: null,
        openingBalanceOn: null,
        closingBalanceCents: null,
        closingBalanceOn: '2024-12-30',
        entries: [
          {
            kind: 'income',
            bookedOn: '2024-12-30',
            purpose: 'Spende',
            amountCents: 5000,
            entryKey: 'umsatz-1',
            statementNumber: '12/2024',
          },
        ],
      },
    ]);

    expect(updates).toEqual([
      ['31838740', '12/2024', 3517040, '2024-11-29', 3521465, '2024-12-30'],
      ['31838740', '01/2025', 3521465, '2024-12-30', 3521525, '2025-02-28'],
    ]);
  });
});

describe('Suche und Sortierung', () => {
  const rows = [
    { id: 1, kind: 'income', bookedOn: '2026-01-02', purpose: 'Beitrag Verein', amountCents: 2500 },
    { id: 2, kind: 'income', bookedOn: '2026-06-01', purpose: 'Zins', amountCents: 100 },
    {
      id: 3,
      kind: 'expense',
      bookedOn: '2026-03-04',
      purpose: 'Material Farbe',
      amountCents: 1050,
    },
    { id: 4, kind: 'expense', bookedOn: '2025-12-20', purpose: 'Zins Vorjahr', amountCents: 100 },
  ];

  it('findet Datum und Verwendungszweck ohne Großschreibung und zeigt bei leerer Suche alles', () => {
    expect(rows.filter((row) => ledgerMatches(row, '')).map((row) => row.id)).toEqual([1, 2, 3, 4]);
    expect(rows.filter((row) => ledgerMatches(row, '  ')).map((row) => row.id)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(rows.filter((row) => ledgerMatches(row, 'BEITRAG')).map((row) => row.id)).toEqual([1]);
    expect(rows.filter((row) => ledgerMatches(row, '02.01.2026')).map((row) => row.id)).toEqual([
      1,
    ]);
    expect(rows.filter((row) => ledgerMatches(row, '02.01.26')).map((row) => row.id)).toEqual([1]);
    expect(rows.filter((row) => ledgerMatches(row, '20.12.2025')).map((row) => row.id)).toEqual([
      4,
    ]);
    expect(rows.filter((row) => ledgerMatches(row, '20.12.25')).map((row) => row.id)).toEqual([4]);
    expect(rows.filter((row) => ledgerMatches(row, '25,00')).map((row) => row.id)).toEqual([1]);
    expect(rows.filter((row) => ledgerMatches(row, 'material')).map((row) => row.id)).toEqual([3]);
    expect(rows.filter((row) => ledgerMatches(row, 'kein-treffer'))).toEqual([]);
    expect(
      rows
        .filter((row) => ledgerMatches({ ...row, statementNumber: '4/2025' }, '4/2025'))
        .map((row) => row.id)
    ).toEqual([1, 2, 3, 4]);
    expect(ledgerDateLabel('2026-01-02')).toBe('02.01.26');
    expect(ledgerDateLabel('2025-12-20')).toBe('20.12.25');
    expect(ledgerDateLabel('2027-04-05')).toBe('05.04.27');
    expect(ledgerDateLabel('1998-04-05')).toBe('05.04.1998');
    expect(ledgerAmountLabel(123456)).toBe('1.234,56 EUR');
  });

  it('sortiert nach Datum und Verwendungszweck', () => {
    expect(sortLedgerEntries(rows, 'date', 'desc').map((row) => row.id)).toEqual([2, 3, 1, 4]);
    expect(sortLedgerEntries(rows, 'date', 'asc').map((row) => row.id)).toEqual([4, 1, 3, 2]);
    expect(sortLedgerEntries(rows, 'amount', 'asc').map((row) => row.id)).toEqual([4, 2, 3, 1]);
    expect(sortLedgerEntries(rows, 'amount', 'desc').map((row) => row.id)).toEqual([1, 3, 2, 4]);
    expect(sortLedgerEntries(rows, 'purpose', 'asc').map((row) => row.purpose)).toEqual([
      'Beitrag Verein',
      'Material Farbe',
      'Zins',
      'Zins Vorjahr',
    ]);
    expect(sortLedgerEntries(rows, 'purpose', 'desc').map((row) => row.purpose)[0]).toBe(
      'Zins Vorjahr'
    );
    expect(statementNumberLabel('4/2026')).toBe('04/2026');
    expect(statementNumberLabel('12/2025')).toBe('12/2025');
    expect(statementNumberLabel('04/2026')).toBe('04/2026');
    expect(statementNumberLabel('')).toBe('');
    expect(statementNumberLabel('nein')).toBe('nein');
    expect(
      sortLedgerEntries(
        [
          { id: 1, bookedOn: '2026-01-01', statementNumber: '1/2026' },
          { id: 2, bookedOn: '2025-12-01', statementNumber: '12/2025' },
          { id: 3, bookedOn: '2025-10-01', statementNumber: '10/2025' },
          { id: 4, bookedOn: '2025-04-01', statementNumber: '4/2025' },
        ],
        'statement',
        'asc'
      ).map((row) => row.id)
    ).toEqual([4, 3, 2, 1]);
  });

  it('ändert den Kontostand um importierte Einnahmen und Ausgaben', () => {
    const imported = [
      { kind: 'income', amountCents: 2500 },
      { kind: 'expense', amountCents: 1050 },
    ];
    const next = ledgerBalanceAfterImport(openingLedgerBalanceCents, imported);
    expect(next).toBe(openingLedgerBalanceCents + 2500 - 1050);
    expect(ledgerSummaryLines({})).toEqual([
      'Hauptkonto:',
      'Termingeld 6 Monate:',
      'Termingeld 3 Monate:',
    ]);
    expect(
      ledgerSummaryLines({
        currentCents: 2628733,
        currentOn: '2026-11-30',
        termingeld6Cents: 1500000,
        termingeld6On: '2026-12-07',
        termingeld3Cents: 2500000,
        termingeld3On: '2026-11-17',
      })
    ).toEqual([
      'Hauptkonto: 26.287,33 EUR (30.11.2026)',
      'Termingeld 6 Monate: 15.000,00 EUR (07.12.2026)',
      'Termingeld 3 Monate: 25.000,00 EUR (17.11.2026)',
    ]);
    expect(ledgerBalanceAfterImport(openingLedgerBalanceCents, [])).toBe(openingLedgerBalanceCents);
    const parsed = parseStatementItems(fixture());
    expect(ledgerBalanceNotice(parsed.closingBalanceCents, parsed.closingBalanceCents)).toBe('');
    const mismatch = ledgerBalanceNotice(openingLedgerBalanceCents, parsed.closingBalanceCents);
    expect(mismatch).toContain('Hinweis');
    expect(mismatch).toContain('25.704,55 EUR');
    expect(mismatch).toContain('115,50 EUR');
  });

  it('nimmt den Kontostand vom letzten Auszug des gewählten Jahres', () => {
    const statements = [
      {
        accountNumber: '31838740',
        statementNumber: '12/2023',
        closingCents: 100,
        closingOn: '2023-12-29',
      },
      {
        accountNumber: '31838740',
        statementNumber: '5/2025',
        closingCents: 200,
        closingOn: '2025-12-31',
      },
      {
        accountNumber: '31838740',
        statementNumber: '4/2026',
        closingCents: 2628733,
        closingOn: '2026-11-30',
      },
      {
        accountNumber: '31838740',
        statementNumber: '4/2026',
        closingCents: 1,
        closingOn: '2026-01-01',
      },
      {
        accountNumber: '3031838740',
        statementNumber: '1/2025',
        closingCents: 1500000,
        closingOn: '2025-12-08',
      },
      {
        accountNumber: '3031838740',
        statementNumber: '',
        closingCents: 9,
        closingOn: '2025-12-31',
      },
      {
        accountNumber: '3031838741',
        statementNumber: '2/2026',
        closingCents: 0,
        closingOn: '2026-11-17',
      },
      {
        accountNumber: '1015453600',
        statementNumber: '1/2025',
        closingCents: 999,
        closingOn: '2025-04-28',
      },
      {
        accountNumber: '31838740',
        statementNumber: '9/2026',
        closingCents: 1.5,
        closingOn: '2026-12-01',
      },
      { accountNumber: '31838740', statementNumber: '8/2026', closingCents: null, closingOn: '' },
    ];
    expect(ledgerSummaryLinesForYear(statements, '')).toEqual([
      '31838740 (Hauptkonto): 26.287,33 EUR (30.11.2026)',
      '3031838740 (Termingeld 6 Monate), eröffnet am 06.12.2026: 15.000,00 EUR (08.12.2025)',
      '3031838741 (Termingeld 3 Monate): 0,00 EUR (17.11.2026)',
      '1015453600 (SparKonto - aufgelöst): 9,99 EUR (28.04.2025)',
    ]);
    expect(ledgerSummaryLinesForYear(statements, '2025')).toEqual([
      '31838740 (Hauptkonto): 2,00 EUR (31.12.2025)',
      '3031838740 (Termingeld 6 Monate), eröffnet am 06.12.2026: 15.000,00 EUR (08.12.2025)',
      '1015453600 (SparKonto - aufgelöst): 9,99 EUR (28.04.2025)',
    ]);
    const opened = ledgerSummaryLinesForYear(statements, '', [
      {
        kind: 'income',
        accountNumber: '3031838741',
        bookedOn: '2025-11-17',
        purpose: 'Neuanlage von Kto.',
      },
      {
        kind: 'expense',
        accountNumber: '31838740',
        bookedOn: '2025-11-17',
        purpose: 'Neuanlage Termingeld',
      },
      {
        kind: 'income',
        accountNumber: '3031838741',
        bookedOn: '2026-01-02',
        purpose: 'Neuanlage später',
      },
    ]);
    expect(opened[0]).toBe('31838740 (Hauptkonto): 26.287,33 EUR (30.11.2026)');
    expect(opened[2]).toBe(
      '3031838741 (Termingeld 3 Monate), eröffnet am 17.11.2025: 0,00 EUR (17.11.2026)'
    );
    expect(ledgerAccountOpenedOn([], '3031838740')).toBe('2026-12-06');
    expect(ledgerAccountOpenedOn(null, '')).toBe('');
    expect(ledgerAccountOpenedOn([{ kind: 'expense', purpose: 'Neuanlage' }], '31838740')).toBe('');
    expect(isLedgerAccountOpening(null)).toBe(false);
    expect(isInternalAccountShift('Beitrag')).toBe(false);
    expect(ledgerSummaryLinesForYear(statements, '2022')).toEqual([]);
    expect(ledgerSummaryLinesForYear(statements, '2019')).toEqual([]);
    expect(ledgerSummaryLinesForYear(null, 2026)).toEqual([]);
  });

  it('fasst den Bericht mit Kurzdatum und Betrag', async () => {
    const sections = ledgerReportSections([
      {
        id: 1,
        kind: 'income',
        bookedOn: '2026-12-12',
        purpose: 'Beitrag Überweisungsauftrag',
        amountCents: 123456,
      },
      {
        id: 2,
        kind: 'expense',
        bookedOn: '2025-12-20',
        purpose: 'Echtzeitüberweisung Material',
        amountCents: 1050,
      },
    ]);
    expect(sections.summaries).toEqual([
      'Hauptkonto:',
      'Termingeld 6 Monate:',
      'Termingeld 3 Monate:',
    ]);
    expect(sections.accounts[0].income).toEqual([
      { date: '12.12.26', statement: '', purpose: 'Beitrag', amount: '1.234,56 EUR' },
    ]);
    expect(sections.accounts[0].expenses).toEqual([
      { date: '20.12.25', statement: '', purpose: 'Material', amount: '10,50 EUR' },
    ]);
    expect(JSON.stringify(sections)).not.toMatch(/Überweisungsauftrag|Echtzeitüberweisung/);
    const selected = '10000001';
    const mixed = [
      {
        id: 1,
        kind: 'income',
        bookedOn: '2026-01-02',
        purpose: 'Beitrag',
        amountCents: 2500,
        accountNumber: '10000001',
      },
      {
        id: 2,
        kind: 'expense',
        bookedOn: '2026-06-01',
        purpose: 'Zinsauszahlung auf Kto. / 1',
        amountCents: 5522,
        accountNumber: '3031838740',
      },
      {
        id: 3,
        kind: 'expense',
        bookedOn: '2026-03-04',
        purpose: 'Material',
        amountCents: 1050,
        accountNumber: '10000002',
      },
    ];
    const onScreen = mixed.filter((entry) => entry.accountNumber === selected);
    const report = ledgerReportSections(mixed);
    expect(onScreen).toHaveLength(1);
    expect(report.accounts.map((account) => account.label)).toEqual([
      '10000001',
      '10000002',
      '3031838740 (Termingeld 6 Monate)',
    ]);
    expect(report.accounts[1].expenses).toEqual([
      { date: '04.03.26', statement: '', purpose: 'Material', amount: '10,50 EUR' },
    ]);
    expect(report.accounts[2].expenses).toEqual([
      {
        date: '01.06.26',
        statement: '',
        purpose: 'Zinsauszahlung auf Kto. / 1',
        amount: '55,22 EUR',
      },
    ]);
    expect(report.summaries).toEqual(sections.summaries);
    const bytes = await buildLedgerPdf([
      { id: 1, kind: 'income', bookedOn: '2026-12-12', purpose: 'Beitrag', amountCents: 123456 },
    ]);
    const pdf = Buffer.from(bytes);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    const several = await buildLedgerPdf(mixed);
    expect((await PDFDocument.load(several)).getPageCount()).toBe(3);
  });
});

describe('ledger queries', () => {
  it('liest Dateien, Salden und Buchungen', async () => {
    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [{ id: 3, name: 'Konto.pdf' }],
    });
    expect(await listStatementFiles()).toEqual([
      { id: 3, name: 'Konto.pdf', accountNumbers: '', statementYears: '' },
    ]);

    globalThis.__pg.query.mockResolvedValueOnce({ rows: [] });
    expect(await readLedgerBalanceCents()).toBe(openingLedgerBalanceCents);
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [{ ledger_balance_cents: '12' }] });
    expect(await readLedgerBalanceCents()).toBe(12);
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [{ ledger_balance_cents: 'nein' }] });
    expect(await readLedgerBalanceCents()).toBe(openingLedgerBalanceCents);

    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [
        { account_number: '31838740', balance_cents: 100, balance_on: '2026-01-02' },
        { account_number: '3031838740', balance_cents: 200, balance_on: '2026-02-03' },
        { account_number: '3031838741', balance_cents: 300, balance_on: '2026-03-04' },
      ],
    });
    expect(await readLedgerAccountBalances()).toEqual({
      currentCents: 100,
      currentOn: '2026-01-02',
      termingeld6Cents: 200,
      termingeld6On: '2026-02-03',
      termingeld3Cents: 300,
      termingeld3On: '2026-03-04',
    });

    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          kind: 'income',
          booked_on: '2026-12-12',
          purpose: 'Beitrag',
          amount_cents: 2500,
          account_number: '31838740',
        },
        {
          id: 2,
          kind: 'other',
          booked_on: '2026-01-01T00:00:00.000Z',
          purpose: 'Material',
          amount_cents: 1050,
          account_number: null,
        },
      ],
    });
    expect(await listLedgerEntries()).toEqual([
      {
        id: 1,
        kind: 'income',
        bookedOn: '2026-12-12',
        purpose: 'Beitrag',
        amountCents: 2500,
        accountNumber: '31838740',
        statementNumber: '',
      },
      {
        id: 2,
        kind: 'expense',
        bookedOn: '2026-01-01',
        purpose: 'Material',
        amountCents: 1050,
        accountNumber: '',
        statementNumber: '',
      },
    ]);

    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [
        {
          account_number: '31838740',
          statement_number: '1/2025',
          opening_cents: 100,
          opening_on: '2025-01-02',
          closing_cents: 250,
          closing_on: '2025-01-31',
          income_cents: 200,
          expense_cents: 50,
        },
        {
          account_number: null,
          statement_number: null,
          opening_cents: 0,
          opening_on: null,
          closing_cents: 0,
          closing_on: null,
          income_cents: 0,
          expense_cents: null,
        },
      ],
    });
    expect(await listStatementBalanceRows()).toEqual([
      {
        accountNumber: '31838740',
        statementNumber: '1/2025',
        openingCents: 100,
        openingOn: '2025-01-02',
        closingCents: 250,
        closingOn: '2025-01-31',
        incomeCents: 200,
        expenseCents: 50,
      },
      {
        accountNumber: '',
        statementNumber: '',
        openingCents: 0,
        openingOn: '',
        closingCents: 0,
        closingOn: '',
        incomeCents: 0,
        expenseCents: 0,
      },
    ]);

    globalThis.__pg.query.mockResolvedValueOnce({
      rows: [
        {
          account_number: '31838740',
          statement_number: '5/2026',
          closing_cents: 2628733,
          closing_on: '2026-11-30',
        },
        {
          account_number: null,
          statement_number: null,
          closing_cents: null,
          closing_on: null,
        },
        {
          account_number: '3031838740',
          statement_number: '',
          closing_cents: '',
          closing_on: '2026-12-07',
        },
      ],
    });
    expect(await listStatementClosings()).toEqual([
      {
        accountNumber: '31838740',
        statementNumber: '5/2026',
        closingCents: 2628733,
        closingOn: '2026-11-30',
      },
      {
        accountNumber: '',
        statementNumber: '',
        closingCents: null,
        closingOn: '',
      },
      {
        accountNumber: '3031838740',
        statementNumber: '',
        closingCents: null,
        closingOn: '2026-12-07',
      },
    ]);
  });
});
