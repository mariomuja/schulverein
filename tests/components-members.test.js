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
  CH_IBAN,
  DE_IBAN,
  deferred,
  freezeNullRefs,
  hooks,
  installBrowser,
  layout,
  resizeObservers,
  submitForm,
} from './components-support.js';
import MemberForm from '../components/MemberForm.js';
import MembersList from '../components/MembersList.js';

const actions = vi.hoisted(() => ({
  deleteMember: vi.fn(),
  restoreMember: vi.fn(),
  updateMember: vi.fn(),
  resendMemberConfirmation: vi.fn(),
  resendMandateLink: vi.fn(),
  attachMandatePhoto: vi.fn(),
  lookupBank: vi.fn(),
}));

const crop = vi.hoisted(() => ({
  cropMandatePhotoFile: vi.fn(async (file) => file),
}));

vi.mock('../app/actions/members', () => actions);
vi.mock('../app/actions/join', () => actions);
vi.mock('../lib/mandate-photo-crop.mjs', () => crop);

useTestState();

let restoreBrowser = () => {};

const members = [
  {
    id: 1,
    memberNumber: '2',
    familyName: 'Zander',
    givenName: 'Ada',
    joinedOn: '2020-01-02',
    email: 'ada@example.com',
    contributionCents: 2500,
    draft: false,
    confirmationNote: '',
    accountHolder: 'Ada Zander',
  },
  {
    id: 2,
    memberNumber: '10',
    familyName: 'Adler',
    givenName: 'Bea',
    joinedOn: '2021-05-03',
    email: 'bea@example.com',
    contributionCents: 5000,
    draft: true,
    confirmationNote: 'offen',
    accountHolder: 'Bea Adler',
  },
  {
    id: 6,
    memberNumber: '11',
    familyName: 'Adler',
    givenName: 'Anna',
    joinedOn: '2021-05-03',
    email: 'anna@example.com',
    contributionCents: 2500,
    accountHolder: 'Anna Adler',
  },
  {
    id: 3,
    memberNumber: '',
    familyName: '',
    givenName: '',
    joinedOn: '',
    email: '   ',
    contributionCents: 0,
    accountHolder: '',
  },
  {
    id: 4,
    memberNumber: 'x',
    familyName: 'Müller',
    givenName: 'Özgür',
    joinedOn: 'bad',
    email: 'oz@example.com',
    contributionCents: null,
    accountHolder: 'Özgür Müller',
  },
  {
    id: 5,
    unreadable: true,
    memberNumber: '1',
    familyName: 'Nope',
    givenName: 'Nope',
    joinedOn: '2022-01-01',
    email: null,
    contributionCents: 2500,
    accountHolder: 'Nope',
  },
];

beforeEach(() => {
  restoreBrowser = installBrowser();
  for (const fn of Object.values(actions)) fn.mockReset();
  crop.cropMandatePhotoFile.mockReset();
  crop.cropMandatePhotoFile.mockImplementation(async (file) => file);
  actions.deleteMember.mockResolvedValue(undefined);
  actions.restoreMember.mockResolvedValue(undefined);
  actions.updateMember.mockResolvedValue(undefined);
  actions.resendMemberConfirmation.mockResolvedValue(undefined);
  actions.lookupBank.mockResolvedValue({ bic: 'INGDDEFFXXX', name: 'ING-DiBa' });
});

afterEach(() => {
  cleanup();
  restoreBrowser();
});

function renderList(props = {}) {
  return render(
    h(MembersList, { members, deletedMembers: [], letter: 'A', canEdit: true, ...props })
  );
}

function tableRows() {
  return [...document.querySelectorAll('tbody tr')].map((row) => row.textContent);
}

describe('MembersList', () => {
  it('zeigt einen offenen Beitritt ohne Bearbeitung', async () => {
    renderList({
      members: [
        {
          id: 'antrag-3',
          memberNumber: '9',
          familyName: '',
          givenName: '',
          accountHolder: 'Clara Quante',
          email: 'clara@example.de',
          contributionCents: 2500,
          joinedOn: '',
          pending: true,
          draft: false,
        },
      ],
      letter: 'Q',
    });
    expect(screen.getAllByText('noch nicht bestätigt').length).toBeGreaterThan(0);
    expect(document.querySelector('.member-fields dt').className).not.toContain('col-');
    const helpButtons = screen.getAllByRole('button', {
      name: 'Hinweis zu unbestätigten Mitgliedern',
    });
    expect(helpButtons.length).toBeGreaterThan(1);
    expect(helpButtons[0].closest('.join-help-end')).toBeNull();
    fireEvent.click(helpButtons[0]);
    fireEvent.keyDown(helpButtons[0], { key: ' ' });
    expect(screen.getAllByRole('tooltip')[0].textContent).toBe(
      'Unbestätigte Mitglieder haben das Beitrittsformular ausgefüllt und abgesendet aber ihre eMail-Adresse und das Lastschriftmandat noch nicht bestätigt. Hierzu wurde eine Mail mit einem 2 Tage gültigen Link an den Interessenten gesendet.'
    );
    const tableHelp = helpButtons.find((node) => node.closest('tbody'));
    fireEvent.click(tableHelp.closest('.member-unconfirmed-help'));
    fireEvent.keyDown(tableHelp.closest('.member-unconfirmed-help'), { key: 'Enter' });
    expect(globalThis.__next.router.push).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Quante, Clara ändern' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Quante, Clara löschen' }).length).toBeGreaterThan(
      0
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Quante, Clara löschen' })[0]);
    expect(screen.getByRole('dialog').textContent).toContain('keine Austrittsbestätigung');
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Quante, Clara löschen' })[1]);
    expect(screen.getByRole('dialog').textContent).toContain('keine Austrittsbestätigung');
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));

    const resend = screen.getAllByRole('button', { name: 'Bestätigungslink erneut versenden' });
    expect(resend).toHaveLength(2);
    expect(resend[0].querySelector('br')).toBeNull();
    expect(resend[0].className).toContain('resend-link-compact');
    expect(resend[1].className).not.toContain('resend-link-compact');
    fireEvent.click(resend[0]);
    fireEvent.keyDown(resend[0], { key: 'Enter' });
    fireEvent.click(resend[1]);
    fireEvent.keyDown(resend[1], { key: ' ' });
    expect(globalThis.__next.router.push).not.toHaveBeenCalled();
    expect(actions.resendMandateLink).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog').textContent).toContain(
      'Dem Interessenten wird eine neue Mail zur Bestätigung der Lastschrift gesendet mit einem frischen Link, der zwei Tage gültig ist.'
    );
    expect(screen.getByRole('dialog').querySelector('[name=memberId]').value).toBe('antrag-3');
    fireEvent.click(screen.getByRole('dialog'));
    fireEvent.keyDown(document, { key: 'a' });
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(resend[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(resend[0]);
    fireEvent.click(document.querySelector('.member-delete-backdrop'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(resend[0]);
    fireEvent.click(document.querySelector('.member-delete-modal'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(resend[1]);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(resend[0]);
    await submitForm(screen.getByRole('dialog').querySelector('form'));
    expect(actions.resendMandateLink).toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Suchen'), { target: { value: 'bestatigt' } });
    expect(screen.getAllByText('Quante, Clara').length).toBeGreaterThan(0);
    globalThis.__next.router.push.mockClear();
    fireEvent.click(document.querySelector('article'));
    fireEvent.keyDown(document.querySelector('tbody tr'), { key: 'Enter' });
    expect(globalThis.__next.router.push).not.toHaveBeenCalled();
  });

  it('keeps the letter when opening an unconfirmed member', () => {
    renderList({
      members: [
        {
          id: 4,
          familyName: 'Offen',
          givenName: 'Bea',
          email: 'bea@example.de',
          draft: true,
          accountHolder: 'Bea Offen',
        },
      ],
      letter: 'O',
    });
    const help = screen.getAllByRole('button', { name: 'Hinweis zu unbestätigten Mitgliedern' })[0];
    fireEvent.click(help);
    fireEvent.keyDown(help, { key: 'Enter' });
    expect(globalThis.__next.router.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Offen, Bea ändern' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Offen, Bea ändern' })[1]);
    expect(globalThis.__next.router.push).toHaveBeenCalledWith(
      '/mitglieder?buchstabe=O&bearbeiten=4',
      { scroll: false }
    );
    renderList({
      members: [
        {
          id: 4,
          familyName: 'Offen',
          givenName: 'Bea',
          email: 'bea@example.de',
          draft: true,
          accountHolder: 'Bea Offen',
        },
      ],
      letter: '',
    });
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Bestätigungslink erneut versenden' }).at(-1)
    );
    const letters = [...document.querySelectorAll('[name=letter]')].map((node) => node.value);
    expect(letters.at(-1)).toBe('');
  });

  it('filters, sorts, and opens a member from both layouts', () => {
    const view = renderList();
    expect(screen.getAllByText('eMail-Adresse noch nicht bestätigt').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Suchen'), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText('Suchen'), { target: { value: 'ozgur' } });
    expect(screen.getAllByText('Müller, Özgür').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Suchen'), { target: { value: 'zzz' } });
    expect(screen.getByText('Keine Mitglieder für diese Suche.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Suchen'), { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: 'Nr. aufsteigend sortieren' }));
    let rows = tableRows();
    expect(rows[0]).toContain('Zander');
    expect(rows.at(-1)).toContain('Nicht lesbar');
    fireEvent.click(screen.getByRole('button', { name: 'Nr. absteigend sortieren' }));
    expect(tableRows().some((row) => row.includes('Nicht lesbar'))).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Eintritt aufsteigend sortieren' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eintritt absteigend sortieren' }));
    fireEvent.click(screen.getByRole('button', { name: 'E-Mail aufsteigend sortieren' }));
    fireEvent.click(screen.getByRole('button', { name: 'E-Mail absteigend sortieren' }));
    fireEvent.click(screen.getByRole('button', { name: 'Beitrag aufsteigend sortieren' }));
    fireEvent.click(screen.getByRole('button', { name: 'Beitrag absteigend sortieren' }));
    fireEvent.click(screen.getByRole('button', { name: 'Name aufsteigend sortieren' }));
    const named = tableRows().filter((row) => row.includes('Adler'));
    expect(named[0]).toContain('Anna');
    fireEvent.click(screen.getByRole('button', { name: 'Name absteigend sortieren' }));

    const card = screen.getAllByRole('button', { name: 'Zander, Ada ändern' })[0];
    fireEvent.click(card);
    expect(globalThis.__next.router.push).toHaveBeenCalledWith(
      '/mitglieder?buchstabe=A&bearbeiten=1',
      { scroll: false }
    );
    const row = screen.getAllByRole('button', { name: 'Zander, Ada ändern' })[1];
    fireEvent.keyDown(row, { key: 'Escape' });
    fireEvent.keyDown(row, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });
    expect(globalThis.__next.router.push).toHaveBeenCalled();

    const original = Element.prototype.closest;
    hooks.closest = (node, sel) =>
      sel === '.member-delete, .member-unconfirmed-help, .member-mandate' ? node : undefined;
    fireEvent.click(card);
    fireEvent.keyDown(row, { key: 'Enter' });
    hooks.closest = null;
    Element.prototype.closest = original;

    view.rerender(h(MembersList, { members, letter: '', canEdit: false }));
    expect(screen.queryByRole('button', { name: /löschen/ })).toBeNull();
    fireEvent.click(view.container.querySelector('article'));
    fireEvent.keyDown(view.container.querySelector('article'), { key: 'Enter' });
    fireEvent.click(view.container.querySelector('tbody tr'));
    fireEvent.keyDown(view.container.querySelector('tbody tr'), { key: 'a' });
    view.rerender(h(MembersList, { members: [], letter: 'Q', canEdit: false }));
    expect(screen.getByText('Keine Mitglieder für diesen Anfangsbuchstaben.')).toBeTruthy();
    view.rerender(h(MembersList, { members: [], letter: '', canEdit: false }));
    expect(screen.getByText('Keine Mitglieder für diesen Anfangsbuchstaben.')).toBeTruthy();
  });

  it('asks before deleting and restoring', async () => {
    const deleted = [
      { id: 9, familyName: 'Alt', givenName: 'Ute', email: 'ute@example.com' },
      { id: 10, unreadable: true, email: null },
      { id: 11, familyName: '', givenName: '', accountHolder: '  ', email: '' },
    ];
    renderList({ deletedMembers: deleted, letter: 'B' });
    const membersEnd = document.querySelector('tbody');
    const deletedLabel = screen.getByText('Gelöschte Mitglieder');
    expect(
      membersEnd.compareDocumentPosition(deletedLabel) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Gelöschte Mitglieder'), { target: { value: '999' } });
    expect(screen.getByLabelText('Gelöschte Mitglieder').value).toBe('');
    fireEvent.change(screen.getByLabelText('Gelöschte Mitglieder'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Löschen rückgängig' }));
    expect(screen.getByRole('dialog').textContent).toContain('Alt, Ute');
    fireEvent.click(screen.getByRole('dialog'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Löschen rückgängig' }));
    fireEvent.click(document.querySelector('.member-delete-backdrop'));
    fireEvent.click(screen.getByRole('button', { name: 'Löschen rückgängig' }));
    fireEvent.click(document.querySelector('.member-delete-modal'));
    fireEvent.click(screen.getByRole('button', { name: 'Löschen rückgängig' }));
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Löschen rückgängig' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Löschen rückgängig' }));
    await submitForm(document.querySelector('form'));
    expect(actions.restoreMember).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    const unreadCard = [...document.querySelectorAll('article')].find((card) =>
      card.textContent.includes('Nicht lesbar')
    );
    const unreadRow = [...document.querySelectorAll('tbody tr')].find((row) =>
      row.textContent.includes('Nicht lesbar')
    );
    fireEvent.click(unreadCard);
    fireEvent.keyDown(unreadCard, { key: 'Enter' });
    fireEvent.click(unreadRow);
    fireEvent.keyDown(unreadRow, { key: 'Enter' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Zander, Ada löschen' })[0]);
    fireEvent.click(document.querySelector('.member-delete-modal'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Zander, Ada löschen' })[0]);
    fireEvent.click(document.querySelector('.member-delete-modal .btn-close'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Zander, Ada löschen' })[0]);
    expect(screen.getByRole('switch')).toBeTruthy();
    expect(screen.getByRole('switch').disabled).toBe(false);
    fireEvent.click(screen.getByRole('dialog'));
    fireEvent.keyDown(document, { key: 'a' });
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Zander, Ada löschen' })[1]);
    fireEvent.keyDown(screen.getAllByRole('button', { name: 'Zander, Ada löschen' })[0], {
      key: 'Enter',
    });
    fireEvent.click(document.querySelector('.modal-backdrop'));
    fireEvent.click(document.querySelector('tbody tr'));
    const quiet = renderList({ canEdit: false });
    fireEvent.click(quiet.container.querySelector('article'));
    fireEvent.click(quiet.container.querySelector('tbody tr'));
    quiet.unmount();
    renderList();
    fireEvent.click(screen.getAllByRole('button', { name: 'Nicht lesbar ändern' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Nicht lesbar löschen' })[0]);
    expect(screen.getByText(/keine E-Mail/)).toBeTruthy();
    expect(screen.getByRole('switch').disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Zander, Ada löschen' })[0]);
    await submitForm(document.querySelector('.member-delete-modal form'));
    expect(actions.deleteMember).toHaveBeenCalled();
  });

  it('compares missing values in both orders', () => {
    const original = Array.prototype.sort;
    Array.prototype.sort = function patched(compare) {
      if (typeof compare === 'function' && this.length >= 2) {
        compare(this[0], this[1]);
        compare(this[1], this[0]);
      }
      return original.call(this, compare);
    };
    const rows = [
      {
        id: 1,
        memberNumber: null,
        familyName: null,
        givenName: null,
        joinedOn: null,
        email: null,
        contributionCents: null,
        accountHolder: null,
      },
      {
        id: 2,
        memberNumber: '4',
        familyName: 'B',
        givenName: 'B',
        joinedOn: '2020-01-01',
        email: 'b@example.com',
        contributionCents: 100,
        accountHolder: 'B',
      },
    ];
    const view = renderList({ members: rows, letter: '' });
    for (const label of ['Nr.', 'Eintritt', 'E-Mail', 'Beitrag', 'Name']) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
    }
    view.unmount();
    Array.prototype.sort = original;
  });

  it('shows an empty deleted list', () => {
    renderList({ deletedMembers: [], canEdit: true });
    expect(screen.getByRole('option', { name: 'Keine gelöschten Mitglieder' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Löschen rückgängig' })).toBeNull();
  });

  it('reads saved widths and ignores broken values', () => {
    const cases = [
      'not-json',
      JSON.stringify({ a: 1 }),
      JSON.stringify([1, 2]),
      JSON.stringify([0, 1, 2, 3, 4, 5]),
      JSON.stringify(['a', 1, 2, 3, 4, 5]),
      JSON.stringify([10, 20, 30, 40, 50, 60]),
    ];
    for (const saved of cases) {
      localStorage.setItem('schulverein-member-column-widths', saved);
      const view = renderList();
      view.unmount();
    }
    localStorage.setItem(
      'schulverein-member-column-widths-read',
      JSON.stringify([10, 10, 10, 10, 10])
    );
    const quiet = renderList({ canEdit: false });
    quiet.unmount();
    localStorage.setItem(
      'schulverein-member-column-widths',
      JSON.stringify([10, 20, 30, 40, 50, 60])
    );
    hooks.querySelectorAll = (node, sel, orig) =>
      sel === 'col' ? [...orig.call(node, sel)].slice(0, 1) : undefined;
    const short = renderList();
    hooks.querySelectorAll = null;
    short.unmount();
  });

  it('resizes columns and tolerates missing lines', () => {
    layout.thWidth = 120;
    layout.wordWidth = 10;
    const view = renderList();
    const line = document.querySelector('.col-line');
    fireEvent.pointerDown(line, { button: 2, pointerId: 1, clientX: 100 });
    layout.captureThrows = true;
    fireEvent.pointerDown(line, { button: 0, pointerId: 1, clientX: 100 });
    layout.captureThrows = false;
    fireEvent.pointerDown(line, { button: 0, pointerId: 1, clientX: 100 });
    resizeObservers.at(-1).callback();
    fireEvent.pointerMove(line, { pointerId: 9, clientX: 40 });
    fireEvent.pointerMove(line, { pointerId: 1, clientX: 10 });
    fireEvent.pointerMove(line, { pointerId: 1, clientX: 400 });
    fireEvent.pointerMove(line, { pointerId: 1, clientX: 110 });
    fireEvent.pointerUp(line, { pointerId: 9, clientX: 110 });
    fireEvent.pointerCancel(line, { pointerId: 1, clientX: 110 });
    expect(localStorage.getItem('schulverein-member-column-widths')).toBeTruthy();
    document.querySelector('colgroup').appendChild(document.createElement('col'));
    const headerRow = document.querySelector('thead tr');
    headerRow.appendChild(document.createElement('th'));
    resizeObservers.at(-1).callback();
    fireEvent.pointerDown(line, { button: 0, pointerId: 2, clientX: 80 });
    fireEvent.pointerUp(line, { pointerId: 2, clientX: 90 });
    resizeObservers.at(-1).callback();
    view.unmount();
    resizeObservers.at(-1).callback();
  });

  it('returns early when the table refs are empty', async () => {
    const release = await freezeNullRefs(2);
    renderList();
    const line = document.querySelector('.col-line');
    fireEvent.pointerDown(line, { button: 0, pointerId: 1, clientX: 20 });
    release();
  });
});

function member(overrides = {}) {
  return {
    id: 4,
    memberNumber: '8',
    givenName: 'Ada',
    familyName: 'Lovelace',
    accountHolder: '',
    email: 'ada@example.com',
    contributionCents: 2500,
    joinedOn: '2024-01-02',
    draft: true,
    confirmationNote: 'Bitte bestaetigen',
    ...overrides,
  };
}

async function submitMember() {
  const form = document.querySelector('form');
  form.noValidate = true;
  await submitForm(form);
}

describe('MemberForm', () => {
  it('updates a member, resends mail, and cleans the address', async () => {
    window.location.search = '?buchstabe=A&bearbeiten=4';
    const view = render(
      h(MemberForm, {
        member: member({ ibanStored: true, accountHolder: 'Ada Lovelace' }),
        letter: 'A',
      })
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Bitte bestaetigen')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'E-Mail zur Bestätigung' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Abbrechen' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'E-Mail zur Bestätigung' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Senden' }));
      await Promise.resolve();
    });
    expect(actions.resendMemberConfirmation).toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Kontoinhaber'), { target: { value: 'Ada Lovelace' } });
    fireEvent.click(screen.getByLabelText('Anderer Betrag'));
    fireEvent.change(screen.getByLabelText('Betrag in Euro'), { target: { value: '30' } });
    expect(screen.getByRole('button', { name: 'Mitglied speichern' }).disabled).toBe(false);
    fireEvent.change(screen.getByLabelText('Betrag in Euro'), { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Mitglied speichern' }).disabled).toBe(true);
    await submitMember();
    fireEvent.change(screen.getByLabelText('Betrag in Euro'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mitglied speichern' }));
    await submitMember();
    expect(actions.updateMember).toHaveBeenCalled();
    window.location.search = '?buchstabe=A&bearbeiten=4';
    view.rerender(
      h(MemberForm, {
        member: member({
          email: '',
          confirmationNote: '',
          draft: false,
          contributionCents: 3000,
          accountHolder: 'Ada Lovelace',
          ibanStored: true,
        }),
        letter: 'A',
      })
    );
    expect(screen.queryByLabelText('IBAN')).toBeNull();
    fireEvent.click(document.querySelector('.modal-footer .btn-outline-secondary'));
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith('/mitglieder?buchstabe=A', {
      scroll: false,
    });
    window.location.search = '?bearbeiten=4';
    render(
      h(MemberForm, {
        member: member({
          email: '',
          confirmationNote: '',
          draft: false,
          contributionCents: 3000,
          accountHolder: 'Ada Lovelace',
        }),
        letter: '',
      })
    );
    fireEvent.click(
      document.querySelectorAll('.modal-footer .btn-outline-secondary')[
        document.querySelectorAll('.modal-footer .btn-outline-secondary').length - 1
      ]
    );
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith('/mitglieder', { scroll: false });
    window.location.search = '';
    render(
      h(MemberForm, {
        member: member({
          contributionCents: 0,
          accountHolder: '',
          givenName: '',
          familyName: 'Nur',
        }),
        letter: 'A',
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByLabelText('IBAN')).toBeNull();
  });

  it('fills empty member fields', () => {
    render(
      h(MemberForm, {
        member: member({
          memberNumber: null,
          accountHolder: null,
          email: null,
          joinedOn: null,
          contributionCents: null,
          givenName: null,
          familyName: null,
        }),
        letter: '',
      })
    );
    expect(screen.getByLabelText('Kontoinhaber').value).toBe('');
  });

  it('captures IBAN and BIC when bank data is missing', async () => {
    render(
      h(MemberForm, {
        member: member({ ibanStored: false, accountHolder: 'Ada Lovelace' }),
        letter: 'A',
      })
    );
    expect(screen.getByLabelText('IBAN')).toBeTruthy();
    await act(async () => {
      fireEvent.change(screen.getByLabelText('IBAN'), { target: { value: DE_IBAN } });
      await Promise.resolve();
    });
    expect(actions.lookupBank).toHaveBeenCalled();
    expect(screen.getByText('ING-DiBa')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('IBAN'), { target: { value: CH_IBAN } });
    fireEvent.change(screen.getByLabelText('BIC'), { target: { value: 'DEUTDEFF' } });
    fireEvent.keyDown(document, { key: 'Escape' });
  });

  it('uses the given name when the holder is empty', () => {
    render(
      h(MemberForm, {
        member: member({
          accountHolder: '  ',
          givenName: 'Ada',
          familyName: '',
          contributionCents: null,
        }),
        letter: '',
      })
    );
    expect(screen.getByLabelText('Kontoinhaber').value).toBe('Ada');
  });

  it('lädt das Mandat nur für Mitglieder aus dem neuen Beitritt', () => {
    const confirmed = { ...members[0], mandateProof: true };
    const view = renderList({ canMandate: true, members: [confirmed, members[1]] });
    const links = screen.getAllByRole('link', { name: 'Mandat als PDF herunterladen' });
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute('href')).toBe('/mitglieder/mandat/1');
    expect(links[0].textContent).toBe('Mandat');
    expect(links[0].className).toContain('member-mandate');
    fireEvent.click(links[0]);
    fireEvent.keyDown(links[0], { key: 'Enter' });
    expect(globalThis.__next.router.push).not.toHaveBeenCalled();
    view.rerender(
      h(MembersList, { members: [confirmed], letter: 'A', canEdit: false, canMandate: false })
    );
    expect(screen.queryByRole('link', { name: 'Mandat als PDF herunterladen' })).toBeNull();
  });

  it('fügt bei fehlendem Mandat eine Beitrittserklärung an und zeigt das Foto', async () => {
    const open = { ...members[0], mandateProof: false, mandatePhoto: false };
    const view = renderList({ canMandate: true, members: [open, members[1]] });
    const attachButtons = screen.getAllByRole('button', { name: 'Beitrittserklärung anfügen' });
    expect(attachButtons).toHaveLength(2);
    expect(attachButtons[0].className).toContain('member-mandate');
    expect(attachButtons[0].textContent).toBe('Mandat');
    fireEvent.click(attachButtons[0]);
    expect(screen.getByRole('heading', { name: 'Beitrittserklärung anfügen' })).toBeTruthy();
    expect(
      screen.getByText(
        'Wähle das Foto der Beitrittserklärung für dieses Mitglied als Nachweis des zugehörigen Lastschriftmandats. Auf Verlangen kann der Nachweis vorgezeigt werden.'
      )
    ).toBeTruthy();
    expect(screen.getByLabelText('Foto der Beitrittserklärung')).toBeTruthy();
    const camera = screen.getByLabelText('Foto aufnehmen');
    expect(camera.getAttribute('capture')).toBe('environment');
    expect(camera.getAttribute('accept')).toBe('image/*');
    expect(camera.closest('label').className).toContain('btn btn-primary');
    expect(camera.closest('label').className).not.toContain('btn-lg');
    expect(screen.getByLabelText('Vorhandenes Foto wählen').hasAttribute('capture')).toBe(false);
    expect(screen.getByLabelText('Vorhandenes Foto wählen').closest('label').className).toContain(
      'btn btn-outline-primary'
    );
    expect(
      screen.getByLabelText('Vorhandenes Foto wählen').closest('label').className
    ).not.toContain('btn-lg');
    await submitForm(camera.form);
    expect(screen.getByText('Bitte ein Foto aufnehmen oder auswählen.')).toBeTruthy();
    expect(actions.attachMandatePhoto).not.toHaveBeenCalled();
    const shot = new File([Uint8Array.from([0xff, 0xd8, 0xff])], 'kamera.jpg', {
      type: 'image/jpeg',
    });
    Object.defineProperty(camera, 'files', { configurable: true, value: [shot] });
    fireEvent.change(camera);
    expect(await screen.findByText('Ausgewählt: kamera.jpg')).toBeTruthy();
    expect(screen.queryByText('Bitte ein Foto aufnehmen oder auswählen.')).toBeNull();
    const library = screen.getByLabelText('Vorhandenes Foto wählen');
    const chosen = new File([Uint8Array.from([0xff, 0xd8, 0xff])], 'galerie.jpg', {
      type: 'image/jpeg',
    });
    Object.defineProperty(library, 'files', { configurable: true, value: [chosen] });
    fireEvent.change(library);
    expect(await screen.findByText('Ausgewählt: galerie.jpg')).toBeTruthy();
    Object.defineProperty(library, 'files', { configurable: true, value: [] });
    fireEvent.change(library);
    expect(screen.queryByText(/Ausgewählt:/)).toBeNull();
    Object.defineProperty(library, 'files', { configurable: true, value: [chosen] });
    fireEvent.change(library);
    expect(await screen.findByText('Ausgewählt: galerie.jpg')).toBeTruthy();
    await submitForm(library.form);
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('heading', { name: 'Beitrittserklärung anfügen' })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Beitrittserklärung anfügen' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('heading', { name: 'Beitrittserklärung anfügen' })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Beitrittserklärung anfügen' })[0]);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('heading', { name: 'Beitrittserklärung anfügen' })).toBeNull();
    view.rerender(
      h(MembersList, {
        members: [open, members[1]],
        letter: '',
        canEdit: true,
        canMandate: true,
      })
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Beitrittserklärung anfügen' })[0]);
    expect(document.querySelector('input[name="letter"]').value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));

    view.rerender(
      h(MembersList, {
        members: [{ ...open, mandatePhoto: true, mandatePhotoName: 'erklaerung.jpg' }],
        letter: 'A',
        canEdit: true,
        canMandate: true,
      })
    );
    const previewButtons = screen.getAllByRole('button', { name: 'Mandat ansehen' });
    expect(previewButtons).toHaveLength(2);
    expect(previewButtons[0].className).toContain('member-mandate');
    expect(previewButtons[0].textContent).toBe('Mandat');
    const fetchMock = vi.fn(async () => ({
      ok: true,
      headers: { get: () => 'image/jpeg' },
      arrayBuffer: async () => Uint8Array.from([0xff, 0xd8, 0xff]).buffer,
    }));
    vi.stubGlobal('fetch', fetchMock);
    fireEvent.click(previewButtons[0]);
    expect(await screen.findByAltText('erklaerung.jpg')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    vi.unstubAllGlobals();

    view.rerender(
      h(MembersList, {
        members: [open],
        letter: 'A',
        canEdit: false,
        canMandate: true,
      })
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Mandat fehlt' })[0]);
    expect(screen.getByText('Für dieses Mitglied ist noch kein Mandat hinterlegt.')).toBeTruthy();
    expect(screen.queryByLabelText('Foto der Beitrittserklärung')).toBeNull();
    expect(screen.queryByLabelText('Foto aufnehmen')).toBeNull();
    fireEvent.keyDown(screen.getAllByRole('button', { name: 'Mandat fehlt' })[0], { key: 'Enter' });
    expect(globalThis.__next.router.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));

    view.rerender(
      h(MembersList, {
        members: [
          { ...members[1], mandateProof: false },
          { ...members[5], mandateProof: false },
          { id: 'antrag-3', pending: true, draft: false, accountHolder: 'Clara Quante' },
        ],
        letter: 'A',
        canEdit: true,
        canMandate: true,
      })
    );
    expect(screen.queryAllByRole('button', { name: 'Beitrittserklärung anfügen' })).toHaveLength(0);
    expect(screen.queryAllByRole('link', { name: 'Mandat als PDF herunterladen' })).toHaveLength(0);

    view.rerender(
      h(MembersList, {
        members: [{ ...open, mandatePhoto: true, mandatePhotoName: '' }],
        letter: 'A',
        canEdit: true,
        canMandate: true,
      })
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        headers: { get: () => 'image/jpeg' },
        arrayBuffer: async () => Uint8Array.from([0xff, 0xd8, 0xff]).buffer,
      }))
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Mandat ansehen' })[0]);
    expect(await screen.findByAltText('Beitrittserklärung')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Schließen' })[0]);
    vi.unstubAllGlobals();
  });

  it('schneidet das Mandatsfoto vor dem Anfügen auf die A4-Seite zu', async () => {
    const open = { ...members[0], mandateProof: false, mandatePhoto: false };
    renderList({ canMandate: true, members: [open] });
    fireEvent.click(screen.getAllByRole('button', { name: 'Beitrittserklärung anfügen' })[0]);
    const shot = new File([Uint8Array.from([0xff, 0xd8, 0xff])], 'kamera.jpg', {
      type: 'image/jpeg',
    });
    const cropped = new File([Uint8Array.from([0xff, 0xd8, 0xff, 0x00])], 'kamera.jpg', {
      type: 'image/jpeg',
    });
    const choosePhoto = (label, file) => {
      const input = screen.getByLabelText(label);
      Object.defineProperty(input, 'files', { configurable: true, writable: true, value: [file] });
      fireEvent.change(input);
      return input;
    };
    const first = deferred();
    crop.cropMandatePhotoFile.mockImplementationOnce(() => first.promise);
    const camera = choosePhoto('Foto aufnehmen', shot);
    expect(screen.getByText('Das Foto wird auf die A4-Seite zugeschnitten.')).toBeTruthy();
    await act(async () => {
      first.resolve(cropped);
    });
    expect(crop.cropMandatePhotoFile).toHaveBeenCalledWith(shot);
    expect(screen.getByLabelText('Foto aufnehmen').files[0]).toBe(cropped);
    expect(await screen.findByText('Ausgewählt: kamera.jpg')).toBeTruthy();

    const stale = deferred();
    const fresh = new File([Uint8Array.from([0xff, 0xd8, 0xff])], 'neu.jpg', {
      type: 'image/jpeg',
    });
    crop.cropMandatePhotoFile.mockImplementationOnce(() => stale.promise);
    choosePhoto('Vorhandenes Foto wählen', chosenFile('alt.jpg'));
    expect(screen.getByText('Das Foto wird auf die A4-Seite zugeschnitten.')).toBeTruthy();
    crop.cropMandatePhotoFile.mockImplementationOnce(async () => fresh);
    choosePhoto('Vorhandenes Foto wählen', fresh);
    expect(await screen.findByText('Ausgewählt: neu.jpg')).toBeTruthy();
    await act(async () => {
      stale.resolve(chosenFile('alt.jpg'));
    });
    expect(screen.getByText('Ausgewählt: neu.jpg')).toBeTruthy();
    expect(screen.getByLabelText('Vorhandenes Foto wählen').files[0].name).toBe('neu.jpg');

    crop.cropMandatePhotoFile.mockImplementationOnce(() => {
      throw new Error('crop');
    });
    choosePhoto(
      'Vorhandenes Foto wählen',
      new File([Uint8Array.from([0xff, 0xd8, 0xff])], 'roh.jpg', { type: 'image/jpeg' })
    );
    expect(await screen.findByText('Ausgewählt: roh.jpg')).toBeTruthy();

    crop.cropMandatePhotoFile.mockImplementationOnce(async () => {
      throw new Error('crop');
    });
    choosePhoto(
      'Vorhandenes Foto wählen',
      new File([Uint8Array.from([0xff, 0xd8, 0xff])], 'spaeter.jpg', { type: 'image/jpeg' })
    );
    expect(await screen.findByText('Ausgewählt: spaeter.jpg')).toBeTruthy();

    crop.cropMandatePhotoFile.mockImplementationOnce(async () => null);
    choosePhoto(
      'Vorhandenes Foto wählen',
      new File([Uint8Array.from([0xff, 0xd8, 0xff])], 'leer.jpg', { type: 'image/jpeg' })
    );
    expect(await screen.findByText('Ausgewählt: leer.jpg')).toBeTruthy();

    const late = deferred();
    crop.cropMandatePhotoFile.mockImplementationOnce(() => late.promise);
    choosePhoto('Foto aufnehmen', shot);
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    late.resolve(cropped);
    await act(async () => {});
    expect(screen.queryByRole('heading', { name: 'Beitrittserklärung anfügen' })).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: 'Beitrittserklärung anfügen' })[0]);
    const duringSubmit = deferred();
    crop.cropMandatePhotoFile.mockImplementationOnce(() => duringSubmit.promise);
    choosePhoto('Foto aufnehmen', shot);
    const pending = submitForm(screen.getByLabelText('Foto aufnehmen').form);
    await act(async () => {
      duringSubmit.resolve(cropped);
    });
    await pending;
    expect(screen.getByRole('heading', { name: 'Beitrittserklärung anfügen' })).toBeTruthy();
  });
});

function chosenFile(name) {
  return new File([Uint8Array.from([0xff, 0xd8, 0xff])], name, { type: 'image/jpeg' });
}
