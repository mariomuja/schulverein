import { describe, expect, it } from 'vitest';
import { statementBalanceNotices } from '../lib/statement-gaps.mjs';

describe('statementBalanceNotices', () => {
  it('meldet unvollständig gelesene Auszüge und Sprünge im Kontostand', () => {
    expect(statementBalanceNotices(null)).toEqual([]);
    const notices = statementBalanceNotices([
      null,
      { accountNumber: '', openingCents: 1, closingCents: 2 },
      {
        accountNumber: '31838740',
        statementNumber: '2/2025',
        openingOn: '2025-02-01',
        openingCents: 5000,
        closingOn: '2025-02-28',
        closingCents: 4000,
        incomeCents: 'nope',
        expenseCents: 1000,
      },
      {
        accountNumber: '31838740',
        statementNumber: '1/2025',
        openingOn: '2025-01-15',
        openingCents: 1000,
        closingOn: '2025-01-31',
        closingCents: 5000,
        incomeCents: 4000,
        expenseCents: 0,
      },
      {
        accountNumber: '31838740',
        statementNumber: '4/2025',
        openingOn: '2025-04-01',
        openingCents: 8000,
        closingOn: '2025-04-30',
        closingCents: 8000,
        incomeCents: 0,
        expenseCents: 0,
      },
      {
        accountNumber: '1015453600',
        statementNumber: '',
        openingOn: '2025-04-01',
        openingCents: 100,
        closingOn: '2025-04-28',
        closingCents: 50,
        incomeCents: 0,
        expenseCents: 0,
      },
      {
        accountNumber: '10000001',
        openingOn: '2025-01-01',
        openingCents: 10,
        closingOn: '2025-01-31',
        closingCents: 10,
      },
      {
        accountNumber: '10000001',
        openingOn: '2025-02-01',
        openingCents: 20,
        closingOn: '2025-02-28',
        closingCents: 20,
      },
      {
        accountNumber: '3031838740',
        statementNumber: '1/2025',
        openingOn: '2025-01-01',
        openingCents: 5,
        closingCents: null,
      },
      {
        accountNumber: '3031838740',
        statementNumber: '2/2025',
        openingOn: '2025-02-01',
        openingCents: null,
        closingCents: 5,
      },
      {
        accountNumber: '3031838740',
        statementNumber: '3/2025',
        openingOn: '2025-03-01',
        openingCents: '',
        closingCents: 5,
      },
      {
        accountNumber: '3031838741',
        statementNumber: '1/2024',
        openingOn: '2025-06-01',
        openingCents: 1,
        closingCents: 1,
      },
      {
        accountNumber: '3031838741',
        statementNumber: '1/2025',
        openingOn: '2025-06-01',
        openingCents: 1,
        closingCents: 1,
      },
      {
        accountNumber: '3031838741',
        statementNumber: '2/2025',
        openingOn: '2025-06-01',
        openingCents: 1,
        closingCents: 1,
      },
      {
        accountNumber: '3031838741',
        statementNumber: '2/2025',
        openingOn: '2025-06-01',
        openingCents: 1,
        closingCents: 1,
      },
      {
        accountNumber: '3031838741',
        statementNumber: '',
        openingOn: '',
        closingOn: '2025-07-01',
        openingCents: 1,
        closingCents: 1,
      },
      {
        accountNumber: '3031838741',
        statementNumber: 'abc',
        openingOn: '',
        closingOn: '',
        openingCents: 'x',
        closingCents: 1,
      },
      {
        accountNumber: '99999999',
        statementNumber: '9/2025',
        openingOn: '2025-08-01',
        openingCents: 100,
        closingOn: '2025-08-31',
        closingCents: 40,
        incomeCents: 0,
        expenseCents: 0,
      },
    ]);
    expect(notices).toEqual([
      {
        accountNumber: '31838740',
        text: 'Zwischen Auszug 02/2025 und Auszug 04/2025 fehlt Auszug 03/2025. Der Kontostand springt um 40,00 EUR.',
        statements: [
          {
            statementNumber: '02/2025',
            openingCents: 5000,
            openingOn: '2025-02-01',
            closingCents: 4000,
            closingOn: '2025-02-28',
          },
          {
            statementNumber: '04/2025',
            openingCents: 8000,
            openingOn: '2025-04-01',
            closingCents: 8000,
            closingOn: '2025-04-30',
          },
        ],
      },
      {
        accountNumber: '1015453600',
        text: 'Ein Auszug ist unvollständig gelesen. Alter Kontostand plus Buchungen ergeben 1,00 EUR, der Auszug nennt 0,50 EUR.',
      },
      {
        accountNumber: '10000001',
        text: 'Zwischen zwei Auszügen springt der Kontostand um 0,10 EUR.',
        statements: [
          {
            statementNumber: '',
            openingCents: 10,
            openingOn: '2025-01-01',
            closingCents: 10,
            closingOn: '2025-01-31',
          },
          {
            statementNumber: '',
            openingCents: 20,
            openingOn: '2025-02-01',
            closingCents: 20,
            closingOn: '2025-02-28',
          },
        ],
      },
      {
        accountNumber: '99999999',
        text: 'Auszug 09/2025 ist unvollständig gelesen. Alter Kontostand plus Buchungen ergeben 1,00 EUR, der Auszug nennt 0,40 EUR.',
      },
    ]);
  });

  it('listet bei aufeinanderfolgenden Auszügen Anfang und Ende', () => {
    expect(
      statementBalanceNotices([
        {
          accountNumber: '31838740',
          statementNumber: '2/2025',
          openingOn: '2025-02-28',
          openingCents: 2583467,
          closingOn: '2025-05-30',
          closingCents: 7269625,
          incomeCents: 5026897,
          expenseCents: 340739,
        },
        {
          accountNumber: '31838740',
          statementNumber: '3/2025',
          openingOn: '2025-06-18',
          openingCents: 5848826,
          closingOn: '2025-09-29',
          closingCents: 5279133,
          incomeCents: 0,
          expenseCents: 569693,
        },
      ])
    ).toEqual([
      {
        accountNumber: '31838740',
        text: 'Die Auszüge 02/2025 und 03/2025 folgen aufeinander. In Auszug 02/2025 und/oder Auszug 03/2025 fehlt etwas. Der Kontostand springt um 14.207,99 EUR.',
        statements: [
          {
            statementNumber: '02/2025',
            openingCents: 2583467,
            openingOn: '2025-02-28',
            closingCents: 7269625,
            closingOn: '2025-05-30',
          },
          {
            statementNumber: '03/2025',
            openingCents: 5848826,
            openingOn: '2025-06-18',
            closingCents: 5279133,
            closingOn: '2025-09-29',
          },
        ],
      },
    ]);
  });

  it('erkennt den Jahreswechsel und nennt fehlende Nummern', () => {
    expect(
      statementBalanceNotices([
        {
          accountNumber: '31838740',
          statementNumber: '12/2024',
          openingOn: '2024-11-29',
          openingCents: 100,
          closingOn: '2024-12-30',
          closingCents: 200,
          incomeCents: 100,
          expenseCents: 0,
        },
        {
          accountNumber: '31838740',
          statementNumber: '1/2025',
          openingOn: '2025-01-08',
          openingCents: 250,
          closingOn: '2025-02-28',
          closingCents: 250,
        },
        {
          accountNumber: '31838740',
          statementNumber: '4/2025',
          openingOn: '2025-04-01',
          openingCents: 400,
          closingOn: '2025-04-30',
          closingCents: 400,
        },
        {
          accountNumber: '31838740',
          statementNumber: '5/2025',
          openingOn: '2025-12-30',
          openingCents: 400,
          closingOn: '2025-12-31',
          closingCents: 400,
        },
        {
          accountNumber: '31838740',
          statementNumber: '1/2026',
          openingOn: '2026-01-16',
          openingCents: 550,
          closingOn: '2026-03-16',
          closingCents: 550,
        },
      ])
    ).toEqual([
      {
        accountNumber: '31838740',
        text: 'Die Auszüge 12/2024 und 01/2025 folgen aufeinander. In Auszug 12/2024 und/oder Auszug 01/2025 fehlt etwas. Der Kontostand springt um 0,50 EUR.',
        statements: [
          {
            statementNumber: '12/2024',
            openingCents: 100,
            openingOn: '2024-11-29',
            closingCents: 200,
            closingOn: '2024-12-30',
          },
          {
            statementNumber: '01/2025',
            openingCents: 250,
            openingOn: '2025-01-08',
            closingCents: 250,
            closingOn: '2025-02-28',
          },
        ],
      },
      {
        accountNumber: '31838740',
        text: 'Zwischen Auszug 01/2025 und Auszug 04/2025 fehlen die Auszüge 02/2025, 03/2025. Der Kontostand springt um 1,50 EUR.',
        statements: [
          {
            statementNumber: '01/2025',
            openingCents: 250,
            openingOn: '2025-01-08',
            closingCents: 250,
            closingOn: '2025-02-28',
          },
          {
            statementNumber: '04/2025',
            openingCents: 400,
            openingOn: '2025-04-01',
            closingCents: 400,
            closingOn: '2025-04-30',
          },
        ],
      },
      {
        accountNumber: '31838740',
        text: 'Zwischen Auszug 05/2025 und Auszug 01/2026 folgen die Auszugsnummern nicht aufeinander. Der Kontostand springt um 1,50 EUR.',
        statements: [
          {
            statementNumber: '05/2025',
            openingCents: 400,
            openingOn: '2025-12-30',
            closingCents: 400,
            closingOn: '2025-12-31',
          },
          {
            statementNumber: '01/2026',
            openingCents: 550,
            openingOn: '2026-01-16',
            closingCents: 550,
            closingOn: '2026-03-16',
          },
        ],
      },
    ]);
  });

  it('kommt ohne Auszugsnummer und ohne Datum zurecht', () => {
    expect(
      statementBalanceNotices([
        {
          accountNumber: '31838740',
          statementNumber: '12/2024',
          openingOn: '2024-11-29',
          openingCents: 100,
          closingOn: '2024-12-30',
          closingCents: 100,
        },
        {
          accountNumber: '31838740',
          statementNumber: '2/2025',
          openingOn: '2025-03-19',
          openingCents: 180,
          closingOn: '2025-05-30',
          closingCents: 180,
        },
        {
          accountNumber: '31838740',
          statementNumber: 'abc',
          openingOn: '2025-06-01',
          openingCents: 180,
          closingOn: '2025-06-30',
          closingCents: 180,
        },
        {
          accountNumber: '31838740',
          statementNumber: 'xyz',
          openingOn: '2025-07-01',
          openingCents: 220,
          closingOn: '2025-07-31',
          closingCents: 220,
        },
        {
          accountNumber: '31838740',
          openingCents: 260,
          closingCents: 260,
        },
      ])
    ).toEqual([
      {
        accountNumber: '31838740',
        text: 'Zwischen Auszug 12/2024 und Auszug 02/2025 folgen die Auszugsnummern nicht aufeinander. Der Kontostand springt um 0,80 EUR.',
        statements: [
          {
            statementNumber: '12/2024',
            openingCents: 100,
            openingOn: '2024-11-29',
            closingCents: 100,
            closingOn: '2024-12-30',
          },
          {
            statementNumber: '02/2025',
            openingCents: 180,
            openingOn: '2025-03-19',
            closingCents: 180,
            closingOn: '2025-05-30',
          },
        ],
      },
      {
        accountNumber: '31838740',
        text: 'Zwischen Auszug abc und Auszug xyz folgen die Auszugsnummern nicht aufeinander. Der Kontostand springt um 0,40 EUR.',
        statements: [
          {
            statementNumber: 'abc',
            openingCents: 180,
            openingOn: '2025-06-01',
            closingCents: 180,
            closingOn: '2025-06-30',
          },
          {
            statementNumber: 'xyz',
            openingCents: 220,
            openingOn: '2025-07-01',
            closingCents: 220,
            closingOn: '2025-07-31',
          },
        ],
      },
      {
        accountNumber: '31838740',
        text: 'Zwischen zwei Auszügen springt der Kontostand um 0,40 EUR.',
        statements: [
          {
            statementNumber: 'xyz',
            openingCents: 220,
            openingOn: '2025-07-01',
            closingCents: 220,
            closingOn: '2025-07-31',
          },
          {
            statementNumber: '',
            openingCents: 260,
            openingOn: '',
            closingCents: 260,
            closingOn: '',
          },
        ],
      },
    ]);
  });
});
