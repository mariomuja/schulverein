// @vitest-environment happy-dom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async () => {
  const actual = await vi.importActual('react');
  const { applyReactFlags } = await import('./components-react-flags.js');
  return applyReactFlags(actual);
});

vi.mock('../app/actions/ledger-files', () => ({
  addStatementFiles: vi.fn(),
  removeStatementFile: vi.fn(),
}));

vi.mock('../app/(board)/einnahmen/actions', () => ({
  importStatement: vi.fn(async () => ({ added: 1 })),
  updateStatementNumber: vi.fn(async () => ({ ok: true })),
}));

import { importStatement, updateStatementNumber } from '../app/(board)/einnahmen/actions';
import ApplicationFold from '../components/ApplicationFold.js';
import LedgerPanel from '../components/LedgerPanel.js';
import StatementFiles from '../components/StatementFiles.js';
import { installBrowser } from './components-support.js';
import { useTestState } from './helpers.js';

useTestState();

let restoreBrowser = () => {};

beforeEach(() => {
  restoreBrowser = installBrowser();
});

afterEach(() => {
  cleanup();
  restoreBrowser();
});

const entries = [
  {
    id: 1,
    kind: 'income',
    bookedOn: '2026-01-02',
    purpose: 'Beitrag Verein',
    amountCents: 2500,
    accountNumber: '10000001',
    statementNumber: '4/2026',
  },
  {
    id: 2,
    kind: 'income',
    bookedOn: '2026-06-01',
    purpose: 'Zins',
    amountCents: 100,
    accountNumber: '10000001',
  },
  {
    id: 3,
    kind: 'expense',
    bookedOn: '2026-03-04',
    purpose: 'Material Echtzeitüberweisung Farbe Überweisungsauftrag',
    amountCents: 1050,
    accountNumber: '10000001',
  },
  {
    id: 4,
    kind: 'income',
    bookedOn: '2026-04-01',
    purpose: 'Spende anderes Konto',
    amountCents: 500,
    accountNumber: '10000002',
  },
  {
    id: 5,
    kind: 'income',
    bookedOn: '2026-02-01',
    purpose: 'Zins Termingeld',
    amountCents: 100,
    accountNumber: '3031838740',
  },
  {
    id: 6,
    kind: 'income',
    bookedOn: '2026-02-02',
    purpose: 'Zins kurz',
    amountCents: 100,
    accountNumber: '3031838741',
  },
];

function section(title) {
  return within(screen.getByRole('heading', { name: title }).closest('section'));
}

describe('Einnahmen und Ausgaben', () => {
  it('sucht, sortiert und zeigt den Betrag', async () => {
    render(h(LedgerPanel, { entries, canWrite: true }));
    expect(screen.getByText('Hauptkonto:')).toBeTruthy();
    expect(screen.getByText('Termingeld 6 Monate:')).toBeTruthy();
    expect(screen.getByText('Termingeld 3 Monate:')).toBeTruthy();
    const button = screen.getByText('Kontoauszug importieren');
    expect(button.style.fontSize).toBe('0.875rem');
    const report = screen.getByRole('button', { name: 'Bericht herunterladen' });
    expect(report.disabled).toBe(false);
    expect(screen.getByLabelText('Konto').value).toBe('10000001');
    expect(screen.getByRole('option', { name: '3031838740 (Termingeld 6 Monate)' })).toBeTruthy();
    expect(screen.getByRole('option', { name: '3031838741 (Termingeld 3 Monate)' })).toBeTruthy();
    expect(report.querySelector('i').className).toContain('bi-download');
    expect(report.style.fontSize).toBe('0.875rem');
    fireEvent.click(report);
    expect(screen.getByRole('heading', { name: 'Finanzamt-Bericht' })).toBeTruthy();
    expect(screen.getByLabelText('2026')).toBeTruthy();
    expect(screen.getByText(/Der PDF-Bericht begleitet die KSt-Erklärung/)).toBeTruthy();
    expect(screen.queryByText(/Jahre mit importierten Kontoauszugsbuchungen auswählen/)).toBeNull();
    expect(screen.queryByText(/keinen wirtschaftlichen Geschäftsbetrieb/)).toBeNull();
    expect(screen.queryByText(/Hinweise zur Datenlage in der Anwendung/)).toBeNull();
    expect(screen.getByRole('button', { name: 'PDF herunterladen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abbrechen' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('heading', { name: 'Finanzamt-Bericht' })).toBeNull();

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      url: 'https://example.test/einnahmen/bericht?jahre=2026',
      headers: {
        get(name) {
          if (name === 'content-type') return 'application/pdf';
          if (name === 'content-disposition')
            return 'attachment; filename="Freistellung-Bericht-2026.pdf"';
          return null;
        },
      },
      blob: async () => new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    });
    const previousFetch = globalThis.fetch;
    globalThis.fetch = fetchMock;
    const createObjectURL = vi.fn(() => 'blob:bericht');
    const revokeObjectURL = vi.fn();
    const previousCreate = URL.createObjectURL;
    const previousRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    try {
      fireEvent.click(report);
      fireEvent.click(screen.getByRole('button', { name: 'PDF herunterladen' }));
      expect(await screen.findByText('Finanzamt-Bericht wurde heruntergeladen.')).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Finanzamt-Bericht' })).toBeNull();
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/^\/einnahmen\/bericht\?/),
        expect.objectContaining({ method: 'GET', credentials: 'same-origin' })
      );
      expect(createObjectURL).toHaveBeenCalled();
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:bericht');

      fetchMock.mockResolvedValueOnce({
        ok: false,
        url: 'https://example.test/einnahmen?hinweis=bericht-jahre',
        headers: { get: () => 'text/html' },
        blob: async () => new Blob(['nope'], { type: 'text/html' }),
      });
      fireEvent.click(report);
      fireEvent.click(screen.getByRole('button', { name: 'PDF herunterladen' }));
      expect(
        await screen.findByText(/mindestens ein Jahr mit Kontobuchungen oder Förderanträgen/)
      ).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'Finanzamt-Bericht' })).toBeTruthy();
    } finally {
      globalThis.fetch = previousFetch;
      URL.createObjectURL = previousCreate;
      URL.revokeObjectURL = previousRevoke;
    }
    expect(section('Einnahmen').getByRole('table').style.fontSize).toBe('0.8125rem');
    expect(
      section('Einnahmen').queryByRole('separator', { name: 'Spaltenbreite ändern' })
    ).toBeNull();
    expect(
      section('Einnahmen')
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent)
    ).toEqual([
      expect.stringContaining('Datum'),
      expect.stringContaining('Auszug Nr'),
      expect.stringContaining('Verwendungszweck'),
      expect.stringContaining('Betrag'),
    ]);

    const income = section('Einnahmen');
    expect(income.getAllByRole('row')[1].textContent).toContain('Zins');
    expect(income.getByText('02.01.26')).toBeTruthy();
    const statementField = income.getByRole('textbox', {
      name: 'Auszug Nr 02.01.26 Beitrag Verein',
    });
    expect(statementField.value).toBe('04/2026');
    expect(statementField.style.fontSize).toBe('0.8125rem');
    expect(statementField.style.border.startsWith('none')).toBe(true);
    expect(statementField.style.outline.startsWith('none')).toBe(true);
    expect(statementField.style.backgroundColor).toBe('transparent');
    fireEvent.change(statementField, { target: { value: '5/2026' } });
    fireEvent.blur(statementField);
    expect(updateStatementNumber).toHaveBeenCalledWith(1, '5/2026');
    fireEvent.change(statementField, { target: { value: 'abc' } });
    fireEvent.blur(statementField);
    expect(screen.getByText('Auszug Nr hat die Form 1/2025.')).toBeTruthy();
    expect(section('Einnahmen').getByRole('table').style.fontSize).toBe('0.8125rem');
    expect(income.getByText('25,00 EUR')).toBeTruthy();
    expect(income.queryByText('02.01.2026')).toBeNull();
    fireEvent.click(income.getByRole('button', { name: /Datum/ }));
    expect(income.getAllByRole('row')[1].textContent).toContain('Beitrag Verein');
    fireEvent.click(income.getByRole('button', { name: /Verwendungszweck/ }));
    expect(income.getAllByRole('row')[1].textContent).toContain('Beitrag Verein');
    expect(income.getAllByRole('row')[2].textContent).toContain('Zins');
    fireEvent.click(income.getByRole('button', { name: /Betrag/ }));
    expect(income.getAllByRole('row')[1].textContent).toContain('1,00 EUR');

    fireEvent.change(screen.getByLabelText('Suche'), { target: { value: 'MATERIAL' } });
    expect(section('Einnahmen').getByText('Keine passenden Buchungen.')).toBeTruthy();
    expect(section('Ausgaben').getByText('Material Farbe')).toBeTruthy();
    expect(section('Ausgaben').queryByText(/Überweisungsauftrag|Echtzeitüberweisung/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Suche'), { target: { value: '' } });
    expect(section('Einnahmen').getByText('Zins')).toBeTruthy();
    expect(section('Ausgaben').getByText('Material Farbe')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Suche'), { target: { value: '02.01.2026' } });
    expect(section('Einnahmen').getByText('Beitrag Verein')).toBeTruthy();
    expect(section('Ausgaben').getByText('Keine passenden Buchungen.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Suche'), { target: { value: '4/2026' } });
    expect(section('Einnahmen').getByText('Beitrag Verein')).toBeTruthy();
    expect(section('Einnahmen').queryByText('Zins')).toBeNull();
    expect(screen.queryByText('Spende anderes Konto')).toBeNull();

    fireEvent.change(screen.getByLabelText('Suche'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Konto'), { target: { value: '10000002' } });
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith('/einnahmen?konto=10000002', {
      scroll: false,
    });
    expect(screen.getByRole('button', { name: 'Bericht herunterladen' }).disabled).toBe(false);
    expect(section('Einnahmen').getByText('Spende anderes Konto')).toBeTruthy();
    expect(section('Einnahmen').queryByText('Beitrag Verein')).toBeNull();
    expect(section('Ausgaben').getByText('Keine passenden Buchungen.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Suche'), { target: { value: 'Beitrag' } });
    expect(section('Einnahmen').getByText('Keine passenden Buchungen.')).toBeTruthy();
  });

  it('filtert Einnahmen und Ausgaben nach Jahr', () => {
    render(
      h(LedgerPanel, {
        entries: [
          {
            id: 1,
            kind: 'income',
            bookedOn: '2026-01-02',
            purpose: 'Beitrag Verein',
            amountCents: 2500,
            accountNumber: '10000001',
            statementNumber: '1/2026',
          },
          {
            id: 2,
            kind: 'expense',
            bookedOn: '2024-03-04',
            purpose: 'Altjahr Ausgabe',
            amountCents: 500,
            accountNumber: '10000001',
            statementNumber: '2/2024',
          },
          {
            id: 3,
            kind: 'income',
            bookedOn: '2024-02-01',
            purpose: 'Altjahr Einnahme',
            amountCents: 800,
            accountNumber: '10000001',
          },
        ],
        canWrite: true,
        files: [
          { id: 11, name: '10000001_2026_Nr.001_Kontoauszug.pdf' },
          { id: 12, name: '10000001_2024_Nr.002_Kontoauszug.pdf' },
        ],
      })
    );
    const filters = screen.getByRole('group', { name: 'Jahr' });
    const report = screen.getByRole('button', { name: 'Bericht herunterladen' });
    expect(report.compareDocumentPosition(filters) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const allYears = within(filters).getByRole('button', { name: 'Alle', pressed: true });
    expect(allYears.className).toContain('btn-sm');
    expect(allYears.className).toContain('btn-secondary');
    expect(within(filters).getByRole('button', { name: '2026' }).className).toContain(
      'btn-outline-secondary'
    );
    expect(within(filters).getByRole('button', { name: '2026' })).toBeTruthy();
    expect(within(filters).getByRole('button', { name: '2024' })).toBeTruthy();
    expect(screen.getByText('Beitrag Verein')).toBeTruthy();
    expect(screen.getByText('Altjahr Ausgabe')).toBeTruthy();
    const statements = screen.getByText('Kontoauszüge').closest('details');
    expect(within(statements).getByText('2026')).toBeTruthy();
    expect(within(statements).getByText('2024')).toBeTruthy();
    expect(
      within(statements).getByRole('button', { name: 'Kontoauszug 01/2026 anzeigen' })
    ).toBeTruthy();
    expect(
      within(statements).getByRole('button', { name: 'Kontoauszug 02/2024 anzeigen' })
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Auszug 01/2026 anzeigen' }).style.fontSize).toBe(
      'inherit'
    );
    expect(
      screen.getByRole('button', { name: 'Auszug 01/2026 anzeigen' }).style.textDecoration
    ).toBe('none');
    fireEvent.click(within(filters).getByRole('button', { name: '2024' }));
    expect(screen.queryByText('Beitrag Verein')).toBeNull();
    expect(section('Einnahmen').getByText('Altjahr Einnahme')).toBeTruthy();
    expect(section('Ausgaben').getByText('Altjahr Ausgabe')).toBeTruthy();
    expect(section('Einnahmen').queryByText('Altjahr Ausgabe')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Auszug 01/2026 anzeigen' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Auszug 02/2024 anzeigen' })).toBeTruthy();
    expect(
      within(statements).queryByRole('button', { name: 'Kontoauszug 01/2026 anzeigen' })
    ).toBeNull();
    expect(
      within(statements).getByRole('button', { name: 'Kontoauszug 02/2024 anzeigen' })
    ).toBeTruthy();
    expect(within(statements).queryByText('2026')).toBeNull();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Auszug 02/2024 anzeigen' }));
    expect(
      within(screen.getByRole('dialog'))
        .getByRole('link', { name: 'Herunterladen' })
        .getAttribute('href')
    ).toBe('/kontoauszug/12');
    vi.unstubAllGlobals();
    fireEvent.click(within(filters).getByRole('button', { name: 'Alle' }));
    expect(screen.getByText('Beitrag Verein')).toBeTruthy();
    expect(screen.getByText('Altjahr Ausgabe')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Auszug 01/2026 anzeigen' })).toBeTruthy();
  });

  it('zeigt unter dem Jahresfilter den Kontostand des letzten Auszugs', () => {
    render(
      h(LedgerPanel, {
        entries: [
          {
            id: 1,
            kind: 'income',
            bookedOn: '2026-01-02',
            purpose: 'Beitrag Verein',
            amountCents: 2500,
            accountNumber: '31838740',
            statementNumber: '4/2026',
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
        ],
        files: [
          { id: 11, name: '31838740_2026_Nr.004_Kontoauszug.pdf' },
          { id: 12, name: '31838740_2025_Nr.005_Kontoauszug.pdf' },
          { id: 13, name: '1015453600_2022_Nr.008_Kontoauszug.pdf' },
        ],
        closings: [
          {
            accountNumber: '31838740',
            statementNumber: '5/2025',
            closingCents: 1000,
            closingOn: '2025-12-31',
          },
          {
            accountNumber: '31838740',
            statementNumber: '4/2026',
            closingCents: 2628733,
            closingOn: '2026-11-30',
          },
          {
            accountNumber: '3031838740',
            statementNumber: '1/2025',
            closingCents: 1500000,
            closingOn: '2025-12-08',
          },
          {
            accountNumber: '3031838740',
            statementNumber: '2/2026',
            closingCents: 1600000,
            closingOn: '2026-12-07',
          },
          {
            accountNumber: '3031838741',
            statementNumber: '2/2026',
            closingCents: 2500000,
            closingOn: '2026-11-17',
          },
          {
            accountNumber: '1015453600',
            statementNumber: '8/2022',
            closingCents: 5000,
            closingOn: '2022-12-30',
          },
        ],
      })
    );
    const balance = (text) =>
      screen.getByText((_, node) => {
        if (node?.tagName !== 'P') return false;
        return node.textContent.replace(/\s+/g, ' ').trim() === text;
      });
    expect(screen.queryByText(/Einnahmen gesamt/)).toBeNull();
    const hauptkonto = balance('31838740 (Hauptkonto): 26.287,33 EUR (30.11.2026)');
    expect(hauptkonto).toBeTruthy();
    expect(hauptkonto.style.fontSize).toBe('0.8125rem');
    expect(
      balance(
        '3031838740 (Termingeld 6 Monate), eröffnet am 06.12.2026: 16.000,00 EUR (07.12.2026)'
      )
    ).toBeTruthy();
    expect(
      balance(
        '3031838741 (Termingeld 3 Monate), eröffnet am 17.11.2025: 25.000,00 EUR (17.11.2026)'
      )
    ).toBeTruthy();
    expect(balance('1015453600 (SparKonto - aufgelöst): 50,00 EUR (30.12.2022)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '2022' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '2025' }));
    expect(balance('31838740 (Hauptkonto): 10,00 EUR (31.12.2025)')).toBeTruthy();
    expect(
      balance(
        '3031838740 (Termingeld 6 Monate), eröffnet am 06.12.2026: 15.000,00 EUR (08.12.2025)'
      )
    ).toBeTruthy();
    expect(screen.queryByText('Termingeld 3 Monate:')).toBeNull();
    expect(screen.queryByText(/SparKonto/)).toBeNull();
    const income = screen.getByText('Einnahmen gesamt: 0,00 EUR');
    expect(income.style.fontSize).toBe('0.8125rem');
    expect(
      balance(
        '3031838740 (Termingeld 6 Monate), eröffnet am 06.12.2026: 15.000,00 EUR (08.12.2025)'
      ).compareDocumentPosition(income) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(screen.getByText('Ausgaben gesamt: 0,00 EUR')).toBeTruthy();
    expect(screen.getByText('Überschuss / Fehlbetrag: 0,00 EUR')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Alle' }));
    expect(balance('31838740 (Hauptkonto): 26.287,33 EUR (30.11.2026)')).toBeTruthy();
    expect(screen.queryByText(/Einnahmen gesamt/)).toBeNull();
    expect(screen.queryByText(/Überschuss/)).toBeNull();
  });

  it('sperrt den Bericht ohne Buchungsjahre', () => {
    render(h(LedgerPanel, { entries: [], canWrite: false }));
    expect(screen.getByRole('button', { name: 'Bericht herunterladen' }).disabled).toBe(true);
    expect(
      screen.getByRole('button', { name: 'Anleitung für die Körperschaftssteuererklärung' })
        .disabled
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Spendenbescheinigung' }).disabled).toBe(false);
    expect(
      screen.getByText(/Für den Finanzamt-Bericht fehlen Kontobuchungen und Förderanträge/)
    ).toBeTruthy();
  });

  it('zeigt Jahre aus Förderanträgen ohne importierten Kontoauszug', () => {
    render(
      h(LedgerPanel, {
        entries: [],
        applicationYears: [2020, 2021, 2022, 2024],
        canWrite: false,
      })
    );
    const report = screen.getByRole('button', { name: 'Bericht herunterladen' });
    expect(report.disabled).toBe(false);
    expect(screen.queryByText(/fehlen Kontobuchungen und Förderanträge/)).toBeNull();
    fireEvent.click(report);
    expect(screen.getByLabelText('2024').checked).toBe(true);
    expect(screen.queryByLabelText('2022')).toBeNull();
    expect(screen.getByLabelText('2021').checked).toBe(true);
    expect(screen.getByLabelText('2020').checked).toBe(true);
  });

  it('behält die Kontonummer nach dem Neuladen', () => {
    const props = { entries, selectedAccount: '10000002' };
    const first = render(h(LedgerPanel, props));
    expect(screen.getByLabelText('Konto').value).toBe('10000002');
    expect(screen.getByText('Spende anderes Konto')).toBeTruthy();
    expect(screen.queryByText('Beitrag Verein')).toBeNull();
    first.unmount();
    render(h(LedgerPanel, props));
    expect(screen.getByLabelText('Konto').value).toBe('10000002');
    expect(screen.getByText('Spende anderes Konto')).toBeTruthy();
    expect(screen.queryByText('Beitrag Verein')).toBeNull();
  });

  it('setzt das aufgelöste Sparkonto ans Ende der Kontenauswahl', () => {
    render(
      h(LedgerPanel, {
        entries: [
          {
            id: 1,
            kind: 'income',
            bookedOn: '2026-01-02',
            purpose: 'Beitrag',
            amountCents: 100,
            accountNumber: '1015453600',
          },
          {
            id: 2,
            kind: 'income',
            bookedOn: '2026-01-03',
            purpose: 'Zins',
            amountCents: 100,
            accountNumber: '3031838740',
          },
          {
            id: 3,
            kind: 'income',
            bookedOn: '2026-01-04',
            purpose: 'Eingang',
            amountCents: 100,
            accountNumber: '31838740',
          },
        ],
        canWrite: false,
      })
    );
    const options = [...screen.getByLabelText('Konto').options].map((option) => option.value);
    expect(options.at(-1)).toBe('1015453600');
    expect(options[0]).toBe('31838740');
    const notice =
      'Diese Konto wurde am 28.04.2024 aufgelöst. Das Guthaben wurde auf Konto 31838740 gutgeschrieben.';
    expect(screen.queryByText(notice)).toBeNull();
    fireEvent.change(screen.getByLabelText('Konto'), { target: { value: '1015453600' } });
    const shown = screen.getByText(notice);
    expect(shown.className).toContain('alert-warning');
    fireEvent.change(screen.getByLabelText('Konto'), { target: { value: '31838740' } });
    expect(screen.queryByText(notice)).toBeNull();
  });

  it('zeigt unter der Kontenauswahl eine gelbe Notiz zum Kontostand', () => {
    render(
      h(LedgerPanel, {
        entries: [
          {
            id: 1,
            kind: 'income',
            bookedOn: '2026-01-02',
            purpose: 'Beitrag',
            amountCents: 100,
            accountNumber: '31838740',
          },
          {
            id: 2,
            kind: 'expense',
            bookedOn: '2025-04-28',
            purpose: 'Gebühr',
            amountCents: 36,
            accountNumber: '1015453600',
          },
        ],
        statementNotices: [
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
          {
            accountNumber: '1015453600',
            text: 'Auszug 01/2025 ist unvollständig gelesen. Alter Kontostand plus Buchungen ergeben 1,00 EUR, der Auszug nennt 2,00 EUR.',
          },
        ],
      })
    );
    const gap = screen.getByText(/folgen aufeinander/);
    const notice = gap.closest('.alert-warning');
    expect(notice).toBeTruthy();
    expect(notice.textContent).toContain('Auszug 02/2025');
    expect(notice.textContent).toContain('Anfang 25.834,67 EUR (28.02.2025)');
    expect(notice.textContent).toContain('Ende 72.696,25 EUR (30.05.2025)');
    expect(notice.textContent).toContain('Anfang 58.488,26 EUR (18.06.2025)');
    expect(screen.getByText('72.696,25 EUR').tagName).toBe('STRONG');
    expect(screen.getByText('58.488,26 EUR').tagName).toBe('STRONG');
    expect(
      [...notice.querySelectorAll('div')].some(
        (node) =>
          node.textContent === 'Anfang 25.834,67 EUR (28.02.2025)' && !node.querySelector('strong')
      )
    ).toBe(true);
    expect(
      [...notice.querySelectorAll('div')].some(
        (node) =>
          node.textContent === 'Ende 52.791,33 EUR (29.09.2025)' && !node.querySelector('strong')
      )
    ).toBe(true);
    expect(screen.queryByText(/unvollständig gelesen/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Konto'), { target: { value: '1015453600' } });
    expect(screen.getByText(/unvollständig gelesen/).closest('.alert-warning')).toBeTruthy();
    expect(screen.queryByText(/folgen aufeinander/)).toBeNull();
  });

  it('wählt das Konto 31838740', () => {
    render(
      h(LedgerPanel, {
        entries: [
          {
            id: 1,
            kind: 'income',
            bookedOn: '2026-01-02',
            purpose: 'Beitrag Verein',
            amountCents: 2500,
            accountNumber: '10000001',
          },
          {
            id: 2,
            kind: 'expense',
            bookedOn: '2026-03-04',
            purpose: 'Miete',
            amountCents: 100,
            accountNumber: '31838740',
          },
        ],
      })
    );
    expect(screen.getByLabelText('Konto').value).toBe('31838740');
    expect(screen.getByText('Miete')).toBeTruthy();
    expect(screen.queryByText('Beitrag Verein')).toBeNull();
  });

  it('öffnet die Kontoauszüge in derselben Vorschau wie Belege', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );
    render(
      h(
        ApplicationFold,
        { title: 'Kontoauszüge' },
        h(StatementFiles, {
          files: [{ id: 4, name: 'Auszug.pdf' }],
          canChange: true,
        })
      )
    );
    fireEvent.click(screen.getByText('Kontoauszüge'));
    expect(screen.getByLabelText('Kontoauszug hinzufügen')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Auszug.pdf', exact: true }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Auszug.pdf' })).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'Herunterladen' }).getAttribute('href')).toBe(
      '/kontoauszug/4'
    );
    vi.unstubAllGlobals();
  });

  it('zeigt nur die Kontoauszüge des gewählten Kontos', () => {
    render(
      h(LedgerPanel, {
        entries: [
          ...entries.map((entry) =>
            entry.accountNumber === '3031838740' ? { ...entry, statementNumber: '1/2026' } : entry
          ),
          {
            id: 7,
            kind: 'income',
            bookedOn: '2026-11-30',
            purpose: 'Saldo Giro',
            amountCents: 100,
            accountNumber: '31838740',
            statementNumber: '4/2026',
          },
        ],
        selectedAccount: '31838740',
        files: [
          { id: 1, name: '31838740_2026_Nr.004_Kontoauszug.pdf' },
          { id: 2, name: '3031838740_2026_Nr.001_Kontoauszug.pdf' },
          { id: 3, name: 'notiz.pdf' },
        ],
      })
    );
    expect(screen.getByText('Kontoauszüge')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kontoauszug 04/2026 anzeigen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kontoauszug 01/2026 anzeigen' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Auszug 04/2026 anzeigen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Auszug 01/2026 anzeigen' })).toBeNull();
    expect(screen.queryByText('notiz.pdf')).toBeNull();
    fireEvent.change(screen.getByLabelText('Konto'), { target: { value: '3031838740' } });
    expect(screen.getByRole('button', { name: 'Auszug 01/2026 anzeigen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kontoauszug 01/2026 anzeigen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Auszug 04/2026 anzeigen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Kontoauszug 04/2026 anzeigen' })).toBeNull();
  });

  it('wählt für Bericht und Körperschaftsteuer die letzten drei Jahre', () => {
    const years = [2026, 2025, 2024, 2023].map((year, index) => ({
      id: index + 1,
      kind: 'income',
      bookedOn: `${year}-01-02`,
      purpose: 'Beitrag',
      amountCents: 100,
      accountNumber: '10000001',
    }));
    render(h(LedgerPanel, { entries: years, canWrite: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Bericht herunterladen' }));
    expect(screen.getByLabelText('2026').checked).toBe(true);
    expect(screen.getByLabelText('2025').checked).toBe(true);
    expect(screen.getByLabelText('2024').checked).toBe(true);
    expect(screen.getByLabelText('2023').checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Anleitung für die Körperschaftssteuererklärung' })
    );
    expect(screen.getByLabelText('2026').checked).toBe(true);
    expect(screen.getByLabelText('2025').checked).toBe(true);
    expect(screen.getByLabelText('2024').checked).toBe(true);
    expect(screen.getByLabelText('2023').checked).toBe(false);
  });

  it('erklärt die Felder der Körperschaftsteuererklärung für die gewählten Jahre', () => {
    const view = render(h(LedgerPanel, { entries, canWrite: false }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Anleitung für die Körperschaftssteuererklärung' })
    );
    expect(screen.getByRole('heading', { name: 'Körperschaftsteuererklärung' })).toBeTruthy();
    expect(screen.getByLabelText('2026').checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Anleitung anzeigen' }));
    expect(screen.getByText(/33,00 EUR/)).toBeTruthy();
    view.rerender(
      h(LedgerPanel, {
        entries: [
          ...entries,
          {
            id: 8,
            kind: 'income',
            bookedOn: '2026-12-01',
            purpose: 'Spende',
            amountCents: 100,
            accountNumber: '10000001',
          },
        ],
        canWrite: false,
      })
    );
    expect(screen.getByText(/34,00 EUR/)).toBeTruthy();
    expect(screen.queryByText(/33,00 EUR/)).toBeNull();
    expect(screen.getByText(/Zinsen aus der Vermögensverwaltung von 3,00 EUR/)).toBeTruthy();
    expect(screen.getByText(/kein eigenes Feld/)).toBeTruthy();
    expect(screen.getByText(/Nein\. Diese Einnahmen betragen 0,00 EUR/)).toBeTruthy();
    expect(screen.getByText(/50\.000,00 EUR/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Andere Jahre' }));
    expect(screen.getByRole('button', { name: 'Anleitung anzeigen' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('heading', { name: 'Körperschaftsteuererklärung' })).toBeNull();
  });

  it('lädt eine ausgefüllte Spendenbescheinigung herunter', async () => {
    const created = [];
    const createObjectURL = URL.createObjectURL;
    const revokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = (blob) => {
      created.push(blob.type);
      return 'blob:spende';
    };
    URL.revokeObjectURL = () => {};
    const clicks = [];
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function mockedClick() {
      clicks.push(this.download);
    };
    try {
      render(h(LedgerPanel, { entries: [], canWrite: false }));
      fireEvent.click(screen.getByRole('button', { name: 'Spendenbescheinigung' }));
      expect(screen.getByRole('heading', { name: 'Spendenbescheinigung' })).toBeTruthy();
      fireEvent.submit(screen.getByLabelText('Betrag').closest('form'));
      expect(screen.getByRole('alert').textContent).toBe('Name und Anschrift des Spenders fehlen.');
      fireEvent.change(screen.getByLabelText('Name und Anschrift des Spenders'), {
        target: { value: 'Ada Beispiel\nWeg 1' },
      });
      fireEvent.change(screen.getByLabelText('Datum der Zuwendung'), {
        target: { value: '2026-03-01' },
      });
      fireEvent.change(screen.getByLabelText('Verwendungszweck'), {
        target: { value: 'Schulbücher' },
      });
      fireEvent.change(screen.getByLabelText('Betrag'), { target: { value: '25,00' } });
      fireEvent.change(screen.getByLabelText('Datum des Freistellungsbescheids'), {
        target: { value: '2025-11-02' },
      });
      fireEvent.change(screen.getByLabelText('Letzter Veranlagungszeitraum'), {
        target: { value: '2024' },
      });
      fireEvent.submit(screen.getByLabelText('Betrag').closest('form'));
      await waitFor(() => {
        expect(clicks).toEqual(['Spendenbescheinigung.pdf']);
      });
      expect(created).toEqual(['application/pdf']);
    } finally {
      HTMLAnchorElement.prototype.click = click;
      URL.createObjectURL = createObjectURL;
      URL.revokeObjectURL = revokeObjectURL;
    }
  });

  it('lädt die Bescheinigung über die Kassenprüfung herunter', async () => {
    const clicks = [];
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function mockedClick() {
      clicks.push(this.download);
    };
    const createObjectURL = URL.createObjectURL;
    const revokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = () => 'blob:kasse';
    URL.revokeObjectURL = () => {};
    try {
      render(h(LedgerPanel, { entries: [], canWrite: false }));
      fireEvent.click(screen.getByRole('button', { name: 'Bescheinigung über die Kassenprüfung' }));
      expect(
        screen.getByRole('heading', { name: 'Bescheinigung über die Kassenprüfung' })
      ).toBeTruthy();
      fireEvent.submit(screen.getByLabelText('Datum der Prüfung').closest('form'));
      expect(screen.getByRole('alert').textContent).toBe(
        'Das Datum der Prüfung fehlt oder ist ungültig.'
      );
      fireEvent.change(screen.getByLabelText('Datum der Prüfung'), {
        target: { value: '2026-03-18' },
      });
      fireEvent.change(screen.getByLabelText('Kassenprüfer'), {
        target: { value: 'Erika Beispiel\nMax Beispiel' },
      });
      fireEvent.submit(screen.getByLabelText('Datum der Prüfung').closest('form'));
      expect(screen.getByRole('alert').textContent).toBe(
        'Bitte angeben, ob die Prüfung Klärungsbedarf ergeben hat.'
      );
      fireEvent.click(screen.getByLabelText('Ja'));
      expect(screen.getByLabelText('Erläuterung')).toBeTruthy();
      fireEvent.submit(screen.getByLabelText('Datum der Prüfung').closest('form'));
      expect(screen.getByRole('alert').textContent).toBe(
        'Der Klärungsbedarf muss näher erläutert werden.'
      );
      fireEvent.change(screen.getByLabelText('Erläuterung'), {
        target: { value: 'Beleg 12 fehlt.' },
      });
      fireEvent.submit(screen.getByLabelText('Datum der Prüfung').closest('form'));
      await waitFor(() => {
        expect(clicks).toEqual(['Kassenprüfung.pdf']);
      });
      fireEvent.click(screen.getByLabelText('Nein'));
      expect(screen.queryByLabelText('Erläuterung')).toBeNull();
      fireEvent.submit(screen.getByLabelText('Datum der Prüfung').closest('form'));
      await waitFor(() => {
        expect(clicks).toEqual(['Kassenprüfung.pdf', 'Kassenprüfung.pdf']);
      });
    } finally {
      HTMLAnchorElement.prototype.click = click;
      URL.createObjectURL = createObjectURL;
      URL.revokeObjectURL = revokeObjectURL;
    }
  });

  it('zeigt beim Import den Fortschritt und Formatfehler', async () => {
    let finish;
    importStatement.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    render(h(LedgerPanel, { entries, canWrite: true }));
    const input = document.querySelector('input[type="file"]');
    fireEvent.change(input, {
      target: { files: [new File(['%PDF'], '31838740_06_2022.pdf', { type: 'application/pdf' })] },
    });
    expect(await screen.findByText('Kontoauszug wird gelesen …')).toBeTruthy();
    expect(screen.getByText('Der Kontoauszug wird gelesen.')).toBeTruthy();
    expect(input.disabled).toBe(true);
    finish({
      error: 'Die Datei entspricht nicht dem Format der bisherigen Kontoauszüge.',
    });
    expect(
      await screen.findByText('Die Datei entspricht nicht dem Format der bisherigen Kontoauszüge.')
    ).toBeTruthy();
    expect(screen.getByText('Kontoauszug importieren')).toBeTruthy();

    importStatement.mockResolvedValueOnce({ added: 2, skippedPages: [2] });
    fireEvent.change(input, {
      target: { files: [new File(['%PDF'], '31838740_07_2022.pdf', { type: 'application/pdf' })] },
    });
    expect(
      await screen.findByText('2 Buchungen ergänzt. Seite 2 konnte nicht gelesen werden.')
    ).toBeTruthy();
  });
});
