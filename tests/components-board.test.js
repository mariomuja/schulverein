// @vitest-environment happy-dom
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async () => {
  const actual = await vi.importActual('react');
  const { applyReactFlags } = await import('./components-react-flags.js');
  return applyReactFlags(actual);
});
import { useTestState } from './helpers.js';
import {
  act,
  application,
  boardUser,
  DE_IBAN,
  deferred,
  freezeNullRefs,
  hooks,
  installBrowser,
  layout,
  resizeObservers,
} from './components-support.js';
import ApplicationCards from '../components/ApplicationCards.js';
import ApplicationsTable from '../components/ApplicationsTable.js';
import Board from '../components/Board.js';
import ReceiptPdf from '../components/ReceiptPdf.js';
import Protocols from '../components/Protocols.js';
import Receipts from '../components/Receipts.js';

const actions = vi.hoisted(() => ({
  setVotingClosed: vi.fn(),
  castVote: vi.fn(),
  removeApplication: vi.fn(),
  addApplication: vi.fn(),
  updateApplication: vi.fn(),
  addReceipts: vi.fn(),
  removeReceipt: vi.fn(),
  addProtocols: vi.fn(),
  removeProtocol: vi.fn(),
  saveProtocolDate: vi.fn(),
  saveApplicationPayment: vi.fn(),
  readInvoicePayment: vi.fn(),
  lookupBank: vi.fn(),
}));

const pdfGate = vi.hoisted(() => ({
  waitImport: null,
  getDocument: vi.fn(),
}));

vi.mock('../app/actions/applications', () => actions);
vi.mock('../app/actions/documents', () => actions);
vi.mock('../app/actions/join', () => actions);
vi.mock('pdfjs-dist', async () => {
  if (pdfGate.waitImport) await pdfGate.waitImport;
  return {
    GlobalWorkerOptions: { workerSrc: '' },
    getDocument: (...args) => pdfGate.getDocument(...args),
  };
});

useTestState();

let restoreBrowser = () => {};

beforeEach(() => {
  restoreBrowser = installBrowser();
  for (const fn of Object.values(actions)) fn.mockReset();
  actions.addReceipts.mockResolvedValue(undefined);
  actions.removeReceipt.mockResolvedValue(undefined);
  actions.saveApplicationPayment.mockResolvedValue({ ok: true });
  actions.readInvoicePayment.mockResolvedValue({ error: 'keine' });
  actions.lookupBank.mockResolvedValue({ name: 'VR Bank' });
  pdfGate.getDocument.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  restoreBrowser();
});

function writers() {
  return [
    { id: 7, name: 'Max Mustermann', role_label: 'Vorsitzender und Schatzmeister' },
    { id: 8, name: 'Ida Beispiel', role_label: 'Schriftfuehrung' },
    { id: 9, name: 'Tim', role_label: '' },
  ];
}

function apps() {
  return [
    application({
      id: 1,
      votes: { 7: 'yes', 8: 'no' },
      voters: writers().slice(0, 2),
      files: [{ id: 5, name: 'beleg.png' }],
      hasVotes: true,
      approved: false,
    }),
    application({
      id: 2,
      applicant: 'Grace Hopper',
      voting_closed: true,
      sealed: true,
      approved: true,
      hasVotes: true,
      votes: { 7: 'yes' },
      voters: [{ id: 7, name: 'Max Mustermann', role_label: 'Beisitzer' }],
      files: [],
    }),
  ];
}

describe('Board', () => {
  const hints = [
    'recht',
    'datum',
    'antrag',
    'adresse',
    'geschlossen',
    'beschlossen',
    'schatzmeister',
    'benutzer',
    'stimme',
    'stimmen',
    'geaendert',
    'betrag',
    'versiegelt',
    'zeitraum',
    'beleg',
    'ocr',
    '',
    'unbekannt',
  ];

  it('shows every hint, filter, and empty state', () => {
    const data = { applications: apps(), writers: writers() };
    const view = render(
      h(Board, { user: boardUser(), data, hinweis: 'recht', sort: 'asc', filter: '', editId: null })
    );
    expect(document.querySelector('.nav-tabs')).toBeNull();
    expect(document.querySelector('.chat-greeting')).toBeNull();
    for (const hint of hints) {
      view.rerender(
        h(Board, {
          user: boardUser(),
          data,
          hinweis: hint,
          sort: 'desc',
          filter: 'offen',
          editId: 1,
        })
      );
    }
    view.rerender(
      h(Board, {
        user: boardUser(),
        data,
        hinweis: 'schatzmeister',
        sort: 'desc',
        filter: 'offen',
        editId: 1,
      })
    );
    expect(screen.getByRole('status').textContent).toContain(
      'Nur der Schatzmeister kann die Abstimmung abschließen.'
    );
    view.rerender(
      h(Board, {
        user: boardUser(),
        data,
        hinweis: 'adresse',
        sort: 'desc',
        filter: 'offen',
        editId: 1,
      })
    );
    expect(screen.getByRole('status').textContent).toContain(
      'Beim Antragsteller muss eine gültige E-Mail-Adresse stehen.'
    );
    view.rerender(
      h(Board, {
        user: boardUser(),
        data,
        hinweis: 'beschlossen',
        sort: 'desc',
        filter: 'offen',
        editId: 1,
      })
    );
    expect(screen.getByRole('status').textContent).toContain(
      'Der Antragsteller ist informiert, dass der Verein die Kosten trägt.'
    );
    view.rerender(
      h(Board, {
        user: boardUser(),
        data,
        hinweis: 'ocr',
        sort: 'desc',
        filter: 'offen',
        editId: 1,
      })
    );
    expect(screen.getByRole('status').textContent).toContain(
      'Betrag und Empfänger konnten nicht gelesen werden.'
    );
    expect(screen.getByRole('status').textContent).toContain('Bitte beides selbst eintragen.');
    for (const filter of ['', 'offen', 'abgeschlossen', 'genehmigt']) {
      view.rerender(
        h(Board, {
          user: boardUser({ can_write: false }),
          data,
          hinweis: '',
          sort: 'asc',
          filter,
          editId: 9,
        })
      );
    }
    expect(screen.getByRole('link', { name: 'Offen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'CSV', exact: true })).toBeNull();
    expect(screen.queryByRole('button', { name: 'PDF', exact: true })).toBeNull();
    view.rerender(
      h(Board, {
        user: boardUser(),
        data: { applications: [], writers: [] },
        hinweis: 'antrag',
        sort: 'desc',
        filter: 'genehmigt',
        editId: null,
      })
    );
    expect(screen.getByText('Keine Förderanträge in dieser Ansicht.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Neuer Förderantrag' })).toBeTruthy();
    view.rerender(
      h(Board, {
        user: boardUser({
          role_label: 'Beisitzer',
          can_write: true,
          applications_access: 'write',
          is_treasurer: false,
        }),
        data: { applications: [], writers: [] },
        hinweis: '',
        sort: 'asc',
        filter: '',
        editId: null,
      })
    );
    expect(screen.getByRole('button', { name: 'Neuer Förderantrag' })).toBeTruthy();
    view.rerender(
      h(Board, {
        user: boardUser({
          role_label: 'Stellvertretender Vorsitzender',
          can_write: false,
          applications_access: 'read',
          is_treasurer: false,
        }),
        data: { applications: [], writers: [] },
        hinweis: '',
        sort: 'asc',
        filter: '',
        editId: null,
      })
    );
    expect(screen.queryByRole('button', { name: 'Neuer Förderantrag' })).toBeNull();
  });

  it('shows all applications for the highest year by default without paging', () => {
    const open = [1, 2].map((id) =>
      application({
        id,
        applicant: `Offen ${id}`,
        application_date: `2025-01-0${id}`,
        voting_closed: false,
      })
    );
    const closed = Array.from({ length: 11 }, (_, index) =>
      application({
        id: index + 10,
        applicant: `Zu ${index + 1}`,
        application_date: `2024-02-${String(index + 1).padStart(2, '0')}`,
        voting_closed: true,
        sealed: true,
      })
    );
    const data = {
      applications: [...closed].reverse().concat(open.slice().reverse()),
      writers: writers(),
    };
    const view = render(
      h(Board, { user: boardUser(), data, hinweis: '', sort: 'desc', filter: '', editId: null })
    );
    expect(screen.getAllByText('Offen 1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Offen 2').length).toBeGreaterThan(0);
    expect(screen.queryByText('Zu 11')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Weitere Anträge laden' })).toBeNull();
    expect(screen.getByRole('button', { name: '2025', pressed: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '2024' }));
    expect(screen.getAllByText('Zu 11').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Zu 1').length).toBeGreaterThan(0);
    expect(screen.queryByText('Offen 1')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Suchen' }), {
      target: { value: '2024-02-01' },
    });
    expect(screen.getAllByText('Zu 1').length).toBeGreaterThan(0);
    expect(screen.queryByText('Zu 11')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Suchen' }), {
      target: { value: 'gibt es nicht' },
    });
    expect(screen.getByText('Keine Förderanträge für diese Suche.')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Suchen' }), { target: { value: '' } });

    view.rerender(
      h(Board, {
        user: boardUser(),
        data,
        hinweis: '',
        sort: 'asc',
        filter: 'abgeschlossen',
        editId: null,
      })
    );
    expect(screen.queryByText('Offen 1')).toBeNull();
    expect(screen.getAllByText('Zu 1').length).toBeGreaterThan(0);

    view.rerender(
      h(Board, {
        user: boardUser(),
        data,
        hinweis: '',
        sort: 'desc',
        filter: 'offen',
        editId: null,
      })
    );
    fireEvent.click(screen.getByRole('button', { name: '2025' }));
    expect(screen.queryByText('Zu 11')).toBeNull();
    expect(screen.getAllByText('Offen 1').length).toBeGreaterThan(0);
  });
});

describe('ApplicationCards', () => {
  it('shows the yellow note for legacy external seals', () => {
    layout.mediaMatches = false;
    render(
      h(ApplicationCards, {
        applications: [
          application({
            voting_closed: true,
            sealed: true,
            approved: true,
            legacyExternal: true,
            voters: [],
            votes: {},
            hasVotes: true,
          }),
        ],
        user: boardUser(),
        sort: 'desc',
        filter: 'abgeschlossen',
        editId: null,
      })
    );
    expect(screen.getByText(/außerhalb dieser App vom damaligen Vorstand/)).toBeTruthy();
    expect(screen.queryByText(/einverstanden/)).toBeNull();
  });

  it('renders editable and sealed cards', () => {
    layout.mediaMatches = false;
    render(
      h(ApplicationCards, {
        applications: apps(),
        user: boardUser(),
        sort: 'desc',
        filter: 'offen',
        editId: 1,
      })
    );
    expect(screen.getByText('Ada Lovelace')).toBeTruthy();
    expect(document.querySelector('details.application-card')).toBeTruthy();
    expect(document.querySelector('.application-card-summary')).toBeTruthy();
    expect(screen.queryByText('Antragsteller:')).toBeNull();
    expect(screen.queryByText(/Antrag vom:/)).toBeNull();

    expect(
      screen.getByText(/Dieser Antrag ist abgeschlossen/).parentElement.className
    ).not.toContain('border-top');
    expect(screen.queryByRole('link', { name: 'Ada Lovelace' })).toBeNull();
    const mailed = render(
      h(ApplicationCards, {
        applications: [application({ applicant: 'ada@example.de', voters: [], votes: {} })],
        user: boardUser(),
        sort: 'asc',
        filter: '',
        editId: null,
      })
    );
    expect(screen.getByText('ada@example.de').className).toContain('text-break');
    expect(screen.getByText('ada@example.de').className).toContain('mail-address-plain');
    expect(screen.queryByText('Antragsteller:')).toBeNull();
    mailed.unmount();
    const blank = render(
      h(ApplicationCards, {
        applications: [application({ applicant: '', voters: [], votes: {} })],
        user: boardUser(),
        sort: 'asc',
        filter: '',
        editId: null,
      })
    );
    expect(blank.container.querySelector('.application-card-summary')).toBeTruthy();
    blank.unmount();
    expect(screen.queryByText('Festgeschrieben')).toBeNull();
    expect(screen.queryByText('Abstimmung abgeschlossen')).toBeNull();
    expect(screen.getAllByText(/einverstanden/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Entfernen' })).toBeNull();
    const removable = render(
      h(ApplicationCards, {
        applications: [application({ hasVotes: false, voters: [], votes: {} })],
        user: boardUser(),
        sort: 'asc',
        filter: '',
        editId: null,
      })
    );
    expect(screen.getByRole('button', { name: 'Entfernen' })).toBeTruthy();
    removable.unmount();
    const quiet = render(
      h(ApplicationCards, {
        applications: [application({ hasVotes: false, voters: [], votes: {} })],
        user: boardUser({ can_write: false, role_label: 'Beisitzer', is_treasurer: false }),
        sort: 'asc',
        filter: '',
        editId: null,
      })
    );
    expect(quiet.container.querySelector('.border-top')).toBeTruthy();
    expect(quiet.container.textContent).toContain('noch nicht');
    expect(quiet.container.querySelector('strong').textContent).toBe('nicht');
    expect(quiet.container.querySelector('button:not(.payment-copy)')).toBeNull();
    quiet.unmount();
  });

  it('keeps payment editable for the treasurer role after approval', async () => {
    const closed = application({
      voting_closed: true,
      sealed: true,
      approved: true,
      voters: [{ id: 7, name: 'Max Mustermann', role_label: 'Schatzmeister' }],
    });
    const view = render(
      h(ApplicationCards, {
        applications: [closed],
        user: boardUser({ role_label: 'Schatzmeister', is_treasurer: false, can_write: false }),
        sort: 'asc',
        filter: '',
        editId: null,
      })
    );
    expect(
      screen.queryByRole('radio', { name: 'auf das Konto des Lieferanten (siehe Rechnung)' })
    ).toBeNull();
    expect(screen.getByText('auf dieses Konto:')).toBeTruthy();
    expect(
      screen.getByText('Abstimmung').closest('details').querySelector('summary').textContent
    ).toContain('Abstimmung');
    expect(screen.getByRole('button', { name: 'IBAN kopieren' })).toBeTruthy();
    const iban = screen.getByLabelText('IBAN');
    fireEvent.change(iban, { target: { value: 'DE00' } });
    fireEvent.blur(iban);
    expect(screen.getByRole('alert').textContent).toContain('IBAN');
    fireEvent.change(iban, { target: { value: DE_IBAN } });
    fireEvent.blur(iban);
    expect(iban.value).toBe(DE_IBAN);
    expect(actions.saveApplicationPayment).toHaveBeenCalled();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    fireEvent.click(screen.getByRole('button', { name: 'IBAN kopieren' }));
    expect(writeText).toHaveBeenCalledWith(DE_IBAN);
    view.unmount();

    const locked = render(
      h(ApplicationCards, {
        applications: [closed],
        user: boardUser({ role_label: 'Beisitzer', is_treasurer: false, can_write: true }),
        sort: 'asc',
        filter: '',
        editId: null,
      })
    );
    expect(screen.getByLabelText('IBAN').disabled).toBe(true);
    locked.unmount();
  });

  it('fills the account fields from an invoice', async () => {
    let finishRead;
    actions.readInvoicePayment.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRead = resolve;
        })
    );
    const view = render(
      h(ApplicationCards, {
        applications: [application({ voters: [] })],
        user: boardUser({ role_label: 'Schatzmeister', is_treasurer: false }),
        sort: 'asc',
        filter: '',
        editId: null,
      })
    );
    expect(screen.getByText('(kann einen Moment dauern)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /aus Beleg entnehmen/ }));
    const pending = screen.getByRole('button', { name: 'Beleg wird gelesen' });
    expect(pending.disabled).toBe(true);
    expect(pending.querySelector('.spinner-border')).toBeTruthy();
    finishRead({
      ok: true,
      iban: DE_IBAN,
      holder: 'Lieferant GmbH',
      several: false,
    });
    expect(await screen.findByDisplayValue('Lieferant GmbH')).toBeTruthy();
    expect(screen.getByLabelText('IBAN').value).toBe(DE_IBAN);
    expect(actions.saveApplicationPayment).toHaveBeenCalled();
    actions.readInvoicePayment.mockResolvedValueOnce({
      ok: true,
      iban: DE_IBAN,
      holder: '',
      several: true,
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /aus Beleg entnehmen/ }));
      await Promise.resolve();
    });
    expect(actions.readInvoicePayment).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('IBAN').value).toBe(DE_IBAN);
    actions.readInvoicePayment.mockResolvedValueOnce({ error: 'ocr' });
    fireEvent.click(screen.getByRole('button', { name: /aus Beleg entnehmen/ }));
    expect(
      await screen.findByText(/Betrag und Empfänger konnten nicht gelesen werden/)
    ).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Bitte beides selbst eintragen.');
    view.unmount();

    actions.readInvoicePayment.mockResolvedValue({ error: 'beleg' });
    render(
      h(ApplicationCards, {
        applications: [application({ voters: [] })],
        user: boardUser({ role_label: 'Schatzmeister', is_treasurer: false }),
        sort: 'asc',
        filter: '',
        editId: null,
      })
    );
    fireEvent.click(screen.getByRole('button', { name: /aus Beleg entnehmen/ }));
    expect(await screen.findByText(/kein Beleg/)).toBeTruthy();
  });

  it('opens the saved bank snippet in the receipt preview', () => {
    render(
      h(ApplicationCards, {
        applications: [
          application({
            payment_target: 'account',
            has_payment_snippet: true,
            voters: [],
          }),
        ],
        user: boardUser({ role_label: 'Schatzmeister', is_treasurer: false }),
        sort: 'asc',
        filter: '',
        editId: null,
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Bankverbindung' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Bankverbindung.png' })).toBeTruthy();
  });
});

function renderTable(props = {}) {
  const columns = props.writers || writers().slice(0, 2);
  const rows = props.applications || [
    application({
      voters: columns,
      votes: { 7: 'yes' },
      files: [{ id: 1, name: 'a.png' }],
      hasVotes: false,
    }),
  ];
  return render(
    h(ApplicationsTable, {
      applications: rows,
      writers: columns,
      user: props.user || boardUser(),
      sort: props.sort || 'desc',
      filter: props.filter || '',
      editId: props.editId || null,
    })
  );
}

describe('ApplicationsTable', () => {
  it('renders roles, outside voters, and the short storage key', () => {
    localStorage.setItem(
      'schulverein-column-widths:2',
      JSON.stringify([10, 10, 10, 10, 10, 10, 10, 10, 10])
    );
    layout.wordWidthFor = (text) => (text.includes('Antragsteller') ? 500 : 10);
    layout.buttonWidth = 200;
    const view = renderTable({
      writers: writers().slice(0, 2),
      applications: [
        application({
          voters: [writers()[0], writers()[1], { id: 11, name: 'Neue Person', role_label: 'Gast' }],
          votes: {},
          hasVotes: false,
          files: [],
        }),
      ],
      user: boardUser({ id: 7 }),
    });
    expect(screen.getByRole('columnheader', { name: 'Abstimmung abgeschlossen' })).toBeTruthy();
    expect(screen.queryByText('Festgeschrieben')).toBeNull();
    expect(screen.getByText('Vorsitzender und')).toBeTruthy();
    expect(screen.getByText('Schriftfuehrung')).toBeTruthy();
    expect(screen.getByText('Gast')).toBeTruthy();
    view.unmount();
    localStorage.setItem('schulverein-column-widths:1:8', JSON.stringify([1, 2, 3]));
    localStorage.setItem('schulverein-column-widths:3:9', '{');
    localStorage.setItem('schulverein-column-widths:0', JSON.stringify({ no: true }));
    renderTable({
      writers: writers(),
      applications: [
        application({ voters: [writers()[0]], votes: {}, files: undefined, hasVotes: true }),
      ],
      user: boardUser({ id: 8, can_write: false }),
    });
  });

  it('shows the Abstimmung note for legacy external seals', () => {
    renderTable({
      writers: writers(),
      applications: [
        application({
          voting_closed: true,
          sealed: true,
          approved: true,
          legacyExternal: true,
          voters: [writers()[0]],
          votes: { [writers()[0].id]: 'yes' },
          hasVotes: true,
        }),
        application({
          id: 2,
          voters: [writers()[0], writers()[1]],
          votes: {},
          hasVotes: false,
        }),
      ],
      user: boardUser({ id: writers()[0].id }),
    });
    expect(screen.getByText(/Auftragsbestätigungen der Volksbank/)).toBeTruthy();
    expect(document.querySelector('.vote-cell')).toBeTruthy();
    expect(document.querySelector('.vote-outside')).toBeTruthy();
  });

  it('covers width fitting, floors, and rejected saved values', () => {
    const cases = [
      { thWidths: [56, 56, 564, 56, 56, 56, 56], tableWidth: 100, clientWidth: 900, wordWidth: 10 },
      {
        thWidths: [56, 56, 564, 56, 56, 56, 56],
        tableWidth: 5000,
        clientWidth: 900,
        wordWidth: 10,
      },
      { thWidth: 140, tableWidth: 800, clientWidth: 900, wordWidth: 10 },
      { thWidth: 400, tableWidth: 800, clientWidth: 900, wordWidth: 10 },
      {
        thWidth: 200,
        tableWidth: 800,
        clientWidth: 900,
        wordWidthFor: (text) => (text.includes('Zweck') ? 800 : 10),
      },
      { thWidth: 100, tableWidth: 800, clientWidth: 0, wordWidth: 10 },
      { thWidth: 0, tableWidth: 800, clientWidth: 900, wordWidth: 10 },
      { thWidth: 100, tableWidth: 800, clientWidth: 2000, wordWidth: 10 },
    ];
    for (const entry of cases) {
      Object.assign(layout, { thWidths: null, wordWidthFor: null, ...entry });
      const view = renderTable({
        writers: [],
        applications: [application({ voters: [], votes: {}, files: [] })],
      });
      view.unmount();
    }
    const saved = [
      'nope',
      JSON.stringify({ a: 1 }),
      JSON.stringify([1]),
      JSON.stringify([0, 1, 1, 1, 1, 1, 1]),
      JSON.stringify(['x', 1, 1, 1, 1, 1, 1]),
      JSON.stringify([10, 10, 10, 10, 10, 10, 10]),
    ];
    for (const value of saved) {
      localStorage.setItem('schulverein-column-widths:0', value);
      const view = renderTable({
        writers: [],
        applications: [application({ voters: [], votes: {} })],
      });
      view.unmount();
    }
  });

  it('hits the narrow header and missing-cell branches', () => {
    let theadCalls = 0;
    hooks.querySelectorAll = (node, sel, orig) => {
      const list = [...orig.call(node, sel)];
      if (sel === 'thead th') {
        theadCalls += 1;
        if (theadCalls === 1) return [];
        if (theadCalls === 2) return list.slice(0, 1);
        if (theadCalls === 4) return list.slice(0, 3);
      }
      return undefined;
    };
    const first = renderTable({
      writers: [],
      applications: [application({ voters: [], votes: {} })],
    });
    first.unmount();
    theadCalls = 2;
    const second = renderTable({
      writers: [],
      applications: [application({ voters: [], votes: {} })],
    });
    second.unmount();
    hooks.querySelectorAll = null;

    hooks.closest = (node, sel, orig) => (sel === '.table-responsive' ? null : undefined);
    const missing = renderTable({
      writers: [],
      applications: [application({ voters: [], votes: {} })],
    });
    missing.unmount();
    let closestCalls = 0;
    hooks.closest = (node, sel, orig) => {
      if (sel !== '.table-responsive') return undefined;
      closestCalls += 1;
      if (closestCalls === 2) return null;
      return orig.call(node, sel);
    };
    const third = renderTable({
      writers: [],
      applications: [application({ voters: [], votes: {} })],
    });
    third.unmount();
    hooks.closest = null;

    hooks.querySelector = (node, sel) => (sel === 'tbody tr' ? null : undefined);
    renderTable({
      writers: writers().slice(0, 1),
      applications: [application({ voters: writers().slice(0, 1), votes: {} })],
      user: boardUser({ id: 7 }),
    });
  });

  it('drags a column and ignores a resize while dragging', () => {
    layout.thWidth = 100;
    layout.wordWidth = 10;
    layout.clientWidth = 900;
    const view = renderTable({
      writers: [],
      applications: [application({ voters: [], votes: {} })],
    });
    const line = document.querySelector('.col-line');
    fireEvent.pointerDown(line, { button: 2, pointerId: 1, clientX: 50 });
    layout.captureThrows = true;
    fireEvent.pointerDown(line, { button: 0, pointerId: 1, clientX: 100 });
    layout.captureThrows = false;
    fireEvent.pointerDown(line, { button: 0, pointerId: 1, clientX: 100 });
    fireEvent.pointerMove(line, { pointerId: 8, clientX: 10 });
    fireEvent.pointerMove(line, { pointerId: 1, clientX: 10 });
    fireEvent.pointerMove(line, { pointerId: 1, clientX: 500 });
    fireEvent.pointerMove(line, { pointerId: 1, clientX: 110 });
    resizeObservers.at(-1).callback();
    fireEvent.pointerUp(line, { pointerId: 3, clientX: 110 });
    fireEvent.pointerCancel(line, { pointerId: 1, clientX: 110 });
    resizeObservers.at(-1).callback();
    document.querySelector('colgroup').appendChild(document.createElement('col'));
    document.querySelector('thead tr').appendChild(document.createElement('th'));
    resizeObservers.at(-1).callback();
    localStorage.setItem(
      'schulverein-column-widths:0',
      JSON.stringify([10, 10, 10, 10, 10, 10, 10])
    );
    hooks.querySelectorAll = (node, sel, orig) =>
      sel === 'col' ? [...orig.call(node, sel)].slice(0, 2) : undefined;
    const short = renderTable({
      writers: [],
      applications: [application({ voters: [], votes: {} })],
    });
    short.unmount();
    hooks.querySelectorAll = null;
    fireEvent.pointerDown(document.querySelector('.col-line'), {
      button: 0,
      pointerId: 4,
      clientX: 40,
    });
    fireEvent.pointerUp(document.querySelector('.col-line'), { pointerId: 4, clientX: 40 });
    view.unmount();
  });

  it('shows a voter without a role', () => {
    const people = writers();
    renderTable({
      writers: people,
      applications: [application({ voters: people, votes: {}, files: [] })],
    });
    expect(screen.getByText('Schriftfuehrung')).toBeTruthy();
  });

  it('returns early without table refs', async () => {
    const release = await freezeNullRefs(2);
    renderTable({ writers: [], applications: [application({ voters: [], votes: {} })] });
    fireEvent.pointerDown(document.querySelector('.col-line'), {
      button: 0,
      pointerId: 1,
      clientX: 5,
    });
    release();
  });
});

describe('ApplicationCards', () => {
  it('zeigt für abgeschlossene Anträge ohne Belege die gelbe Notiz und kein Beleg-Label', () => {
    render(
      h(ApplicationCards, {
        applications: [application({ voting_closed: true, sealed: true, files: undefined })],
        user: boardUser({ can_write: false }),
        sort: 'desc',
        filter: '',
      })
    );
    expect(screen.getByText(/ohne Belege abgeschlossen/)).toBeTruthy();
    expect(screen.queryByText('Beleg')).toBeNull();
  });

  it('zeigt für offene Anträge weiterhin das Beleg-Label', () => {
    render(
      h(ApplicationCards, {
        applications: [application({ files: [{ id: 1, name: 'a.pdf' }] })],
        user: boardUser({ can_write: true }),
        sort: 'desc',
        filter: '',
      })
    );
    expect(screen.getByText('Beleg')).toBeTruthy();
    expect(screen.queryByText(/ohne Belege abgeschlossen/)).toBeNull();
  });

  it('zeigt für abgeschlossene Anträge mit Belegen keine Notiz und kein Beleg-Label', () => {
    render(
      h(ApplicationCards, {
        applications: [
          application({ voting_closed: true, sealed: true, files: [{ id: 1, name: 'b.pdf' }] }),
        ],
        user: boardUser({ can_write: false }),
        sort: 'desc',
        filter: '',
      })
    );
    expect(screen.queryByText(/ohne Belege abgeschlossen/)).toBeNull();
    expect(screen.queryByText('Beleg')).toBeNull();
  });

  it('zeigt bei abgeschlossenen Anträgen das Icon zum Nachreichen', () => {
    render(
      h(ApplicationCards, {
        applications: [application({ voting_closed: true, sealed: true, files: [] })],
        user: boardUser({ can_write: true }),
        sort: 'desc',
        filter: '',
      })
    );
    expect(screen.getByLabelText('Beleg hinzufügen')).toBeTruthy();
    expect(screen.queryByText(/ohne Belege abgeschlossen/)).toBeNull();
    expect(screen.queryByText('Beleg')).toBeNull();

    cleanup();
    render(
      h(ApplicationCards, {
        applications: [
          application({ voting_closed: true, sealed: true, files: [{ id: 1, name: 'b.pdf' }] }),
        ],
        user: boardUser({ can_write: true }),
        sort: 'desc',
        filter: '',
      })
    );
    expect(screen.getByRole('button', { name: 'b.pdf entfernen' })).toBeTruthy();
  });
});

function pdfPage(cancelThrow = false) {
  return {
    getViewport({ scale }) {
      return { width: 120 * scale, height: 80 * scale };
    },
    render() {
      return {
        promise: Promise.resolve(),
        cancel() {
          if (cancelThrow) throw new Error('cancel');
        },
      };
    },
  };
}

function installPdf({
  pages = 1,
  reject = null,
  destroyReject = false,
  cancelThrow = false,
  deferPage = 0,
  deferRender = false,
} = {}) {
  let releasePage;
  let releaseRender;
  const task = {
    promise: Promise.resolve({
      numPages: pages,
      getPage(number) {
        if (deferPage && number === deferPage) {
          return new Promise((resolve) => {
            releasePage = () => resolve(pdfPage(cancelThrow));
          });
        }
        return Promise.resolve(pdfPage(cancelThrow));
      },
    }),
    destroy() {
      return destroyReject ? Promise.reject(new Error('destroy')) : Promise.resolve();
    },
  };
  if (deferRender) {
    task.promise = Promise.resolve({
      numPages: pages,
      getPage() {
        return Promise.resolve({
          getViewport({ scale }) {
            return { width: 10 * scale, height: 10 * scale };
          },
          render() {
            return {
              promise: new Promise((resolve) => {
                releaseRender = resolve;
              }),
              cancel() {
                if (cancelThrow) throw new Error('cancel');
              },
            };
          },
        });
      },
    });
  }
  if (reject) task.promise = Promise.reject(reject);
  pdfGate.getDocument.mockImplementation(() => task);
  return { releasePage, releaseRender, task };
}

describe('ReceiptPdf', () => {
  it('stops drawing after the preview closes', async () => {
    const documentGate = deferred();
    pdfGate.getDocument.mockImplementation(() => ({
      promise: documentGate.promise,
      destroy: () => Promise.resolve(),
    }));
    const first = render(h(ReceiptPdf, { data: new Uint8Array([4]) }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    first.unmount();
    await act(async () => {
      documentGate.resolve({ numPages: 1, getPage: () => Promise.resolve(pdfPage()) });
      await documentGate.promise;
    });

    const pageGate = deferred();
    pdfGate.getDocument.mockImplementation(() => ({
      promise: Promise.resolve({
        numPages: 1,
        getPage: () => pageGate.promise,
      }),
      destroy: () => Promise.resolve(),
    }));
    const second = render(h(ReceiptPdf, { data: new Uint8Array([5]) }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    second.unmount();
    await act(async () => {
      pageGate.resolve(pdfPage());
      await pageGate.promise;
    });
  });

  it('cancels while the module is still loading', async () => {
    const gate = deferred();
    pdfGate.waitImport = gate.promise;
    const view = render(h(ReceiptPdf, { data: new Uint8Array([1, 2, 3]) }));
    view.unmount();
    pdfGate.waitImport = null;
    await act(async () => {
      gate.resolve();
      await gate.promise;
    });
  });

  it('draws pages, reports overflow, and recovers from failure', async () => {
    layout.clientWidth = 20;
    layout.devicePixelRatio = 0;
    installPdf({ pages: 1 });
    const view = render(h(ReceiptPdf, { data: new Uint8Array([4]) }));
    expect(screen.getByText('Vorschau wird geladen.')).toBeTruthy();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText('Vorschau wird geladen.')).toBeNull();
    expect(document.querySelector('canvas').getAttribute('aria-label')).toContain('Seite 1');
    view.unmount();

    layout.devicePixelRatio = 4;
    layout.clientWidth = 640;
    installPdf({ pages: 41 });
    const many = render(h(ReceiptPdf, { data: new Uint8Array([5]) }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText(/Weitere Seiten/)).toBeTruthy();
    many.unmount();

    installPdf({ reject: new Error('pdf') });
    render(h(ReceiptPdf, { data: new Uint8Array([6]) }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('Die Vorschau konnte nicht geladen werden.')).toBeTruthy();
  });

  it('ignores work that finishes after closing', async () => {
    const pending = deferred();
    pdfGate.getDocument.mockImplementation(() => ({
      promise: pending.promise,
      destroy: () => Promise.reject(new Error('destroy')),
    }));
    const view = render(h(ReceiptPdf, { data: new Uint8Array([7]) }));
    view.unmount();
    await act(async () => {
      pending.resolve({
        numPages: 2,
        getPage: () => Promise.resolve(pdfPage(true)),
      });
      await pending.promise;
    });

    const pageGate = deferred();
    pdfGate.getDocument.mockImplementation(() => ({
      promise: Promise.resolve({
        numPages: 2,
        getPage(number) {
          if (number === 2) return pageGate.promise;
          return Promise.resolve(pdfPage(true));
        },
      }),
      destroy: () => Promise.resolve(),
    }));
    const second = render(h(ReceiptPdf, { data: new Uint8Array([8]) }));
    await act(async () => {
      await Promise.resolve();
    });
    second.unmount();
    await act(async () => {
      pageGate.resolve(pdfPage(true));
      await pageGate.promise;
    });

    const renderGate = deferred();
    pdfGate.getDocument.mockImplementation(() => ({
      promise: Promise.resolve({
        numPages: 1,
        getPage: () =>
          Promise.resolve({
            getViewport: ({ scale }) => ({ width: 8 * scale, height: 8 * scale }),
            render: () => ({
              promise: renderGate.promise,
              cancel() {
                throw new Error('cancel');
              },
            }),
          }),
      }),
      destroy: () => Promise.resolve(),
    }));
    const third = render(h(ReceiptPdf, { data: new Uint8Array([9]) }));
    await act(async () => {
      await Promise.resolve();
    });
    third.unmount();
    await act(async () => {
      renderGate.reject(new Error('render'));
      await renderGate.promise.catch(() => {});
    });
  });

  it('leaves the remaining pages alone after closing', async () => {
    const renderGate = deferred();
    pdfGate.getDocument.mockImplementation(() => ({
      promise: Promise.resolve({
        numPages: 2,
        getPage: () =>
          Promise.resolve({
            getViewport: ({ scale }) => ({ width: 8 * scale, height: 8 * scale }),
            render: () => ({ promise: renderGate.promise, cancel() {} }),
          }),
      }),
      destroy: () => Promise.reject(new Error('destroy')),
    }));
    const view = render(h(ReceiptPdf, { data: new Uint8Array([3]) }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    view.unmount();
    await act(async () => {
      renderGate.resolve();
      await renderGate.promise;
    });
  });
});

function jsonResponse(bytes, type, ok = true) {
  return {
    ok,
    headers: {
      get(name) {
        return String(name).toLowerCase() === 'content-type' ? type : null;
      },
    },
    arrayBuffer: async () => bytes,
  };
}

describe('Receipts', () => {
  const app = application({
    files: [
      { id: 1, name: 'foto.png' },
      { id: 2, name: 'scan.PDF' },
    ],
  });

  it('adds, previews, magnifies, and removes a receipt', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(new Uint8Array([1, 2, 3]).buffer, 'image/png; charset=binary')
    );
    vi.stubGlobal('fetch', fetchMock);
    const view = render(h(Receipts, { application: app, user: boardUser() }));
    const input = screen.getByLabelText('Beleg hinzufügen');
    const file = new File(['a'], 'neu.png', { type: 'image/png' });
    await act(async () => {
      fireEvent.change(input, { target: { files: [] } });
    });
    Object.defineProperty(input, 'files', { configurable: true, value: null });
    fireEvent.change(input);
    expect(actions.addReceipts).not.toHaveBeenCalled();
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    const gate = deferred();
    actions.addReceipts.mockReturnValueOnce(gate.promise);
    await act(async () => {
      fireEvent.change(input);
    });
    expect(screen.getByText('Wird gespeichert.')).toBeTruthy();
    expect(input.disabled).toBe(true);
    const data = actions.addReceipts.mock.calls[0][0];
    expect(data.get('files')).toBe(file);
    expect(data.get('applicationId')).toBe('1');
    expect(input.value).toBe('');
    await act(async () => {
      gate.resolve();
      await gate.promise;
    });
    expect(screen.queryByText('Wird gespeichert.')).toBeNull();
    expect(globalThis.__next.router.refresh).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'foto.png' }));
    expect(screen.getByText('Vorschau wird geladen.')).toBeTruthy();
    await act(async () => {
      await Promise.resolve();
    });
    const image = screen.getByRole('img', { name: 'foto.png' });
    fireEvent.pointerMove(image, { pointerType: 'touch', clientX: 10, clientY: 10 });
    fireEvent.pointerMove(image, { pointerType: 'mouse', clientX: 10, clientY: 10 });
    fireEvent.pointerMove(image, { pointerType: 'mouse', clientX: -20, clientY: 10 });
    fireEvent.pointerMove(image, { pointerType: 'mouse', clientX: 10, clientY: -20 });
    fireEvent.pointerMove(image, { pointerType: 'mouse', clientX: 5000, clientY: 10 });
    fireEvent.pointerMove(image, { pointerType: 'mouse', clientX: 10, clientY: 5000 });
    fireEvent.pointerLeave(image);
    fireEvent.error(image);
    expect(screen.getByText('Die Vorschau konnte nicht geladen werden.')).toBeTruthy();
    fireEvent.click(document.querySelector('.modal'));
    expect(screen.queryByRole('dialog')).toBeNull();

    fetchMock.mockResolvedValueOnce(jsonResponse(new Uint8Array([9]).buffer, null, false));
    fireEvent.click(screen.getByRole('button', { name: 'foto.png' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('Die Vorschau konnte nicht geladen werden.')).toBeTruthy();
    fireEvent.click(document.querySelector('.modal-backdrop'));

    fetchMock.mockResolvedValueOnce(jsonResponse(new Uint8Array([9]).buffer, 'text/html'));
    fireEvent.click(screen.getByRole('button', { name: 'foto.png' }));
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));

    installPdf({ pages: 1 });
    fetchMock.mockResolvedValueOnce(jsonResponse(new Uint8Array([9]).buffer, 'application/pdf'));
    fireEvent.click(screen.getByRole('button', { name: 'foto.png' }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    fireEvent.keyDown(document, { key: 'Tab' });
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));

    fetchMock.mockResolvedValueOnce(jsonResponse(new Uint8Array([9]).buffer, 'application/pdf'));
    fireEvent.click(screen.getByRole('button', { name: 'scan.PDF' }));
    await act(async () => {
      await Promise.resolve();
    });
    const hanging = deferred();
    fetchMock.mockImplementationOnce((url, options) => {
      options?.signal?.addEventListener('abort', () => {
        const error = new Error('aborted');
        error.name = 'AbortError';
        hanging.reject(error);
      });
      return hanging.promise;
    });
    view.rerender(
      h(Receipts, {
        application: application({ files: [{ id: 3, name: 'neu.png' }] }),
        user: boardUser(),
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'neu.png' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    await act(async () => {
      await Promise.resolve();
    });

    fetchMock.mockRejectedValueOnce(new Error('netz'));
    fireEvent.click(screen.getByRole('button', { name: 'neu.png' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('Die Vorschau konnte nicht geladen werden.')).toBeTruthy();
    view.unmount();
  });

  it('drops a preview that closes before the file arrives', async () => {
    const gate = deferred();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => gate.promise)
    );
    const view = render(
      h(Receipts, {
        application: application({ files: [{ id: 9, name: 'leer.bin' }] }),
        user: boardUser(),
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'leer.bin' }));
    view.unmount();
    await act(async () => {
      gate.resolve(jsonResponse(new Uint8Array([4]).buffer, 'image/png'));
      await gate.promise;
    });
  });

  it('previews a file without a content type', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(new Uint8Array([4]).buffer, ''))
    );
    render(
      h(Receipts, {
        application: application({ files: [{ id: 9, name: 'leer.bin' }] }),
        user: boardUser(),
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'leer.bin' }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByRole('img', { name: 'leer.bin' })).toBeTruthy();
    fireEvent.click(document.querySelector('.modal'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('hides changes when the vote is closed', () => {
    render(
      h(Receipts, {
        application: application({ voting_closed: true, sealed: true, files: undefined }),
        user: boardUser({ can_write: false }),
      })
    );
    expect(screen.queryByLabelText('Beleg hinzufügen')).toBeNull();
  });

  it('lässt bei abgeschlossenen Anträgen Belege nachreichen und entfernen', () => {
    render(
      h(Receipts, {
        application: application({
          voting_closed: true,
          sealed: true,
          files: [{ id: 3, name: 'spaeter.pdf' }],
        }),
        user: boardUser({ can_write: true }),
      })
    );
    expect(screen.getByLabelText('Beleg hinzufügen')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'spaeter.pdf entfernen' })).toBeTruthy();

    cleanup();
    render(
      h(Receipts, {
        application: application({
          voting_closed: false,
          sealed: true,
          files: [{ id: 4, name: 'versiegelt.pdf' }],
        }),
        user: boardUser({ can_write: true }),
      })
    );
    expect(screen.getByLabelText('Beleg hinzufügen')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'versiegelt.pdf entfernen' })).toBeNull();
  });

  it('moves the loupe only when it exists', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(new Uint8Array([1]).buffer, 'image/png'))
    );
    const release = await freezeNullRefs(2);
    render(
      h(Receipts, {
        application: application({ files: [{ id: 1, name: 'foto.png' }] }),
        user: boardUser(),
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'foto.png' }));
    await act(async () => {
      await Promise.resolve();
    });
    const image = screen.queryByRole('img', { name: 'foto.png' });
    if (image) {
      fireEvent.pointerMove(image, { pointerType: 'mouse', clientX: 4, clientY: 4 });
      fireEvent.pointerLeave(image);
    }
    release();
  });

  it('meldet eine fehlgeschlagene auswahl und lässt eine weiterleitung durch', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('offline');
    });
    vi.stubGlobal('fetch', fetchMock);
    render(h(Receipts, { application: app, user: boardUser() }));
    const input = screen.getByLabelText('Beleg hinzufügen');
    const file = new File(['a'], 'neu.png', { type: 'image/png' });

    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    actions.addReceipts.mockRejectedValueOnce({});
    await act(async () => {
      fireEvent.change(input);
    });
    expect(screen.getByRole('alert').textContent).toContain('konnte nicht hinzugefügt');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      scope: 'datei auswahl',
      message: 'unbekannt',
      stack: '',
    });

    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    actions.addReceipts.mockRejectedValueOnce(new Error('netz'));
    await act(async () => {
      fireEvent.change(input);
    });
    const reported = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(reported.message).toBe('netz');
    expect(reported.stack).toContain('Error');

    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    actions.addReceipts.mockRejectedValueOnce(
      Object.assign(new Error('redirect'), { digest: 'NEXT_REDIRECT;replace;/dokumente' })
    );
    await act(async () => {
      fireEvent.change(input);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(globalThis.__next.router.refresh).not.toHaveBeenCalled();
  });
});

describe('Protocols', () => {
  it('shows the file name and hides the add icon without write access', () => {
    const files = [{ id: 4, name: 'sitzung.pdf', date: '2026-03-15' }];
    const hidden = render(h(Protocols, { files, canChange: false, column: 'datum' }));
    expect(screen.getByRole('button', { name: 'sitzung.pdf' })).toBeTruthy();
    expect(screen.getByText('15.03.26').className).toContain('small');
    expect(screen.getByText('15.03.26').className).toContain('document-date-col');
    expect(screen.queryByLabelText('Datum für sitzung.pdf')).toBeNull();
    expect(screen.getByRole('link', { name: /Datum aufsteigend/ }).getAttribute('href')).toBe(
      '/dokumente?spalte=datum&sort=desc'
    );
    expect(
      screen.getByRole('link', { name: 'Nach Name sortieren, A zuerst.' }).getAttribute('href')
    ).toBe('/dokumente');
    expect(screen.queryByLabelText('Protokoll hinzufügen')).toBeNull();
    expect(screen.queryByRole('button', { name: 'sitzung.pdf entfernen' })).toBeNull();
    hidden.unmount();

    const blank = render(
      h(Protocols, { files: [{ id: 5, name: 'leer.pdf', date: '' }], canChange: false })
    );
    expect(screen.getByText('—')).toBeTruthy();
    blank.unmount();

    const writable = render(h(Protocols, { files, canChange: true, sort: 'desc' }));
    expect(screen.getByLabelText('Protokoll hinzufügen')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'sitzung.pdf entfernen' })).toBeTruthy();
    expect(document.querySelector('input[name=sort]').value).toBe('desc');
    expect(document.querySelector('input[name=spalte]').value).toBe('name');
    const date = screen.getByLabelText('Datum für sitzung.pdf');
    expect(date.closest('td').className).toContain('small');
    expect(date.closest('td').className).toContain('document-date-col');
    expect(date.getAttribute('type')).toBe('date');
    expect(date.value).toBe('2026-03-15');
    const requestSubmit = vi
      .spyOn(HTMLFormElement.prototype, 'requestSubmit')
      .mockImplementation(() => {});
    fireEvent.change(date, { target: { value: '2026-04-01' } });
    expect(requestSubmit).toHaveBeenCalled();
    requestSubmit.mockRestore();
    writable.unmount();

    render(h(Protocols, { files, canChange: true, canAdd: false }));
    expect(screen.queryByLabelText('Protokoll hinzufügen')).toBeNull();
    expect(screen.getByRole('button', { name: 'sitzung.pdf entfernen' })).toBeTruthy();
  });

  it('opens the preview from the document notice link', async () => {
    const files = [{ id: 4, name: 'sitzung.pdf', date: '2026-03-15' }];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        headers: { get: () => 'application/pdf' },
        arrayBuffer: async () => new ArrayBuffer(8),
      }))
    );
    render(h(Protocols, { files, canChange: false, openId: 4 }));
    await act(async () => {});
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'sitzung.pdf' })).toBeTruthy();
  });
});
