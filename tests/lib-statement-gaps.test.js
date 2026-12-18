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
        text: 'Zwischen Auszug 02/2025 und Auszug 04/2025 fehlt ein Auszug. Der Kontostand springt um 40,00 EUR.',
      },
      {
        accountNumber: '1015453600',
        text: 'Ein Auszug ist unvollständig gelesen. Alter Kontostand plus Buchungen ergeben 1,00 EUR, der Auszug nennt 0,50 EUR.',
      },
      {
        accountNumber: '10000001',
        text: 'Zwischen zwei Auszügen fehlt ein Auszug. Der Kontostand springt um 0,10 EUR.',
      },
      {
        accountNumber: '99999999',
        text: 'Auszug 09/2025 ist unvollständig gelesen. Alter Kontostand plus Buchungen ergeben 1,00 EUR, der Auszug nennt 0,40 EUR.',
      },
    ]);
  });
});
