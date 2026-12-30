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
  deferred,
  freezeNullRefs,
  installBrowser,
  layout,
} from './components-support.js';
import AuditDateForm from '../components/AuditDateForm.js';
import ClearOpenAttempt from '../components/ClearOpenAttempt.js';
import CloseControl from '../components/CloseControl.js';
import ConfirmJoinButton from '../components/ConfirmJoinButton.js';
import CopyTokenButton from '../components/CopyTokenButton.js';
import DateSort from '../components/DateSort.js';
import DocumentSort from '../components/DocumentSort.js';
import EditApplication from '../components/EditApplication.js';
import EditableApplication from '../components/EditableApplication.js';
import EstablishSession from '../components/EstablishSession.js';
import FieldHelp from '../components/FieldHelp.js';
import InvitationDialog from '../components/InvitationDialog.js';
import LanguageFlag from '../components/LanguageFlag.js';
import MailTemplates from '../components/MailTemplates.js';
import MembershipCharts from '../components/MembershipCharts.js';
import NewApplication from '../components/NewApplication.js';
import RemoveApplication from '../components/RemoveApplication.js';
import SectionTabBar from '../components/SectionTabBar.js';
import SectionTabLink from '../components/SectionTabLink.js';
import { tabIdFromPath } from '../components/section-tabs.js';
import SepaDownload from '../components/SepaDownload.js';
import StatusIcon from '../components/StatusIcon.js';
import TokenReminder from '../components/TokenReminder.js';
import VoteControl from '../components/VoteControl.js';

const actions = vi.hoisted(() => ({
  setVotingClosed: vi.fn(),
  castVote: vi.fn(),
  saveAuditDate: vi.fn(),
  removeApplication: vi.fn(),
  establishSession: vi.fn(),
  saveMailTemplate: vi.fn(),
  sendAssemblyInvitation: vi.fn(),
  sendDebitNotice: vi.fn(),
  addApplication: vi.fn(),
  updateApplication: vi.fn(),
}));

vi.mock('../app/actions/applications', () => actions);
vi.mock('../app/actions/settings', () => actions);
vi.mock('../app/actions/session', () => actions);
vi.mock('../app/actions/mail', () => actions);

useTestState();

let restoreBrowser = () => {};

beforeEach(() => {
  restoreBrowser = installBrowser();
  for (const fn of Object.values(actions)) fn.mockReset();
  actions.establishSession.mockResolvedValue({ ok: true });
  actions.sendAssemblyInvitation.mockResolvedValue(null);
  actions.addApplication.mockResolvedValue(undefined);
  actions.updateApplication.mockResolvedValue(undefined);
  actions.saveMailTemplate.mockResolvedValue(undefined);
  globalThis.__next.pathname = '/verein';
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  restoreBrowser();
});

function voter(id = 7) {
  return { id, name: id === 7 ? 'Max Mustermann' : 'Ida Beispiel' };
}

describe('StatusIcon', () => {
  it('shows approval and rejection', () => {
    const { rerender } = render(h(StatusIcon, { application: application({ approved: true }) }));
    expect(screen.getByText(/angenommen/)).toBeTruthy();
    expect(document.querySelector('.text-success')).toBeTruthy();
    rerender(
      h(StatusIcon, { application: application({ approved: false, voters: [], votes: {} }) })
    );
    expect(screen.getByText(/läuft noch/)).toBeTruthy();
    expect(document.querySelector('.text-danger')).toBeTruthy();
    rerender(
      h(StatusIcon, {
        application: application({
          approved: false,
          voters: [voter()],
          votes: { 7: 'no' },
        }),
      })
    );
    expect(screen.getByText(/abgelehnt/)).toBeTruthy();
  });
});

describe('LanguageFlag', () => {
  it('renders every flag and falls back to Germany', () => {
    for (const id of [
      'de',
      'en',
      'hi',
      'es',
      'fr',
      'bn',
      'ar',
      'tr',
      'zh',
      'vi',
      'th',
      'xx',
      undefined,
    ]) {
      const view = render(h(LanguageFlag, { id }));
      expect(document.querySelector('svg')).toBeTruthy();
      view.unmount();
    }
  });
});

describe('DateSort', () => {
  it('links both directions and an empty class', () => {
    const view = render(h(DateSort, { sort: 'asc', filter: 'offen', className: 'extra' }));
    const link = screen.getByRole('link', { name: /aufwärts/ });
    expect(link.getAttribute('href')).toBe('/?filter=offen');
    expect(link.className).toContain('extra');
    expect(link.textContent).toContain('↑');
    view.rerender(h(DateSort, { sort: 'desc' }));
    const down = screen.getByRole('link', { name: /abwärts/ });
    expect(down.getAttribute('href')).toContain('sort=asc');
    expect(down.textContent).toContain('↓');
    expect(down.className.trim()).toBe('date-sort');
  });
});

describe('DocumentSort', () => {
  it('starts ascending and links to descending', () => {
    const view = render(h(DocumentSort, { sort: 'asc' }));
    const up = screen.getByRole('link', { name: /aufsteigend/ });
    expect(up.getAttribute('href')).toBe('/dokumente?sort=desc');
    expect(up.textContent).toContain('↑');
    view.rerender(h(DocumentSort, { sort: 'desc' }));
    const down = screen.getByRole('link', { name: /absteigend/ });
    expect(down.getAttribute('href')).toBe('/dokumente');
    expect(down.textContent).toContain('↓');
    view.rerender(h(DocumentSort, { sort: 'asc', column: 'datum', active: 'datum' }));
    const dateUp = screen.getByRole('link', { name: /Datum aufsteigend/ });
    expect(dateUp.getAttribute('href')).toBe('/dokumente?spalte=datum&sort=desc');
    expect(dateUp.textContent).toContain('↑');
    view.rerender(h(DocumentSort, { sort: 'desc', column: 'datum', active: 'datum' }));
    const dateDown = screen.getByRole('link', { name: /Datum absteigend/ });
    expect(dateDown.getAttribute('href')).toBe('/dokumente?spalte=datum');
    expect(dateDown.textContent).toContain('↓');
    view.rerender(h(DocumentSort, { sort: 'desc', column: 'name', active: 'datum' }));
    const nameOnly = screen.getByRole('link', { name: 'Nach Name sortieren, A zuerst.' });
    expect(nameOnly.getAttribute('href')).toBe('/dokumente');
    expect(nameOnly.textContent).toBe('Name');
  });
});

describe('RemoveApplication', () => {
  it('posts the application id', () => {
    render(h(RemoveApplication, { applicationId: 4 }));
    expect(document.querySelector('input[name=applicationId]').value).toBe('4');
    expect(screen.getByRole('button', { name: 'Entfernen' })).toBeTruthy();
  });
});

describe('FieldHelp', () => {
  it('toggles the tip at both alignments', () => {
    const view = render(h(FieldHelp, { label: 'Hilfe', text: 'Hinweis' }));
    const button = screen.getByRole('button', { name: 'Hilfe' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.is-open')).toBeTruthy();
    expect(screen.getByRole('tooltip').textContent).toBe('Hinweis');
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('.is-dismissed')).toBeTruthy();
    fireEvent.pointerLeave(button.closest('.join-help'));
    expect(document.querySelector('.is-dismissed')).toBeNull();
    view.rerender(h(FieldHelp, { label: 'Hilfe', text: 'Hinweis', align: 'end' }));
    expect(document.querySelector('.join-help-end')).toBeTruthy();
  });
});

describe('SectionTabLink', () => {
  it('changes the tab without reloading the page', () => {
    globalThis.__next.router.push.mockClear();
    window.location.assign.mockClear();
    render(
      h(SectionTabLink, { href: '/mitglieder', className: 'nav-link', current: true }, 'Mitglieder')
    );
    const link = screen.getByRole('link', { name: 'Mitglieder' });
    expect(link.getAttribute('aria-current')).toBe('page');
    fireEvent.click(link);
    expect(globalThis.__next.router.push).toHaveBeenCalledWith('/mitglieder');
    expect(window.location.assign).not.toHaveBeenCalled();
    globalThis.__next.router.push.mockClear();
    for (const extra of [
      { button: 2 },
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
    ]) {
      fireEvent.click(link, extra);
    }
    link.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(link);
    expect(globalThis.__next.router.push).not.toHaveBeenCalled();
    expect(window.location.assign).not.toHaveBeenCalled();
  });

  it('omits aria-current when the tab is not the page', () => {
    render(h(SectionTabLink, { href: '/', className: 'nav-link', current: false }, 'Antraege'));
    expect(screen.getByRole('link').getAttribute('aria-current')).toBeNull();
  });
});

describe('tab paths', () => {
  const tabs = [
    { id: 'mitglieder', href: '/mitglieder', label: 'Mitglieder' },
    { id: 'antraege', href: '/', label: 'Förderanträge' },
    { id: 'emails', href: '/emails', label: 'eMails' },
  ];

  it('maps each board address to its tab', () => {
    expect(tabIdFromPath('/')).toBe('antraege');
    expect(tabIdFromPath('/mitglieder')).toBe('mitglieder');
    expect(tabIdFromPath('/mitglieder?buchstabe=A')).toBe('mitglieder');
    expect(tabIdFromPath('/dokumente')).toBe('dokumente');
    expect(tabIdFromPath('/aenderungen')).toBe('aenderungen');
    expect(tabIdFromPath('/vorlagen')).toBe('vorlagen');
    expect(tabIdFromPath('/emails')).toBe('emails');
    expect(tabIdFromPath('/statistik')).toBe('statistik');
    expect(tabIdFromPath('/einnahmen')).toBe('einnahmen');
    expect(tabIdFromPath('/backup')).toBe('backup');
    expect(tabIdFromPath('/' + 'a'.repeat(24))).toBe('antraege');
    expect(tabIdFromPath('')).toBe('antraege');
  });

  it('changes only the active tab when the address changes', () => {
    globalThis.__next.pathname = '/emails';
    const view = render(h(SectionTabBar, { tabs }));
    const list = document.querySelector('.nav-tabs');
    expect(screen.getByRole('link', { name: 'eMails' }).className).toContain('active');
    expect(screen.getByRole('link', { name: 'Förderanträge' }).className).not.toContain('active');
    globalThis.__next.pathname = '/';
    view.rerender(h(SectionTabBar, { tabs }));
    expect(document.querySelector('.nav-tabs')).toBe(list);
    expect(screen.getByRole('link', { name: 'Förderanträge' }).className).toContain('active');
    expect(screen.getByRole('link', { name: 'eMails' }).className).not.toContain('active');
    expect(screen.getByRole('link', { name: 'Förderanträge' }).getAttribute('href')).toBe('/');
    view.unmount();
  });
});

describe('ClearOpenAttempt and TokenReminder', () => {
  it('clears the open attempt', () => {
    sessionStorage.setItem('sv-open-attempt', '1');
    const view = render(h(ClearOpenAttempt));
    expect(sessionStorage.getItem('sv-open-attempt')).toBeNull();
    expect(view.container.textContent).toBe('');
  });

  it('clears the hint cookie and hides the reminder', async () => {
    vi.useFakeTimers();
    const writes = [];
    let owner = document;
    let desc;
    while (owner && !desc) {
      desc = Object.getOwnPropertyDescriptor(owner, 'cookie');
      if (!desc) owner = Object.getPrototypeOf(owner);
    }
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get() {
        return desc.get.call(document);
      },
      set(value) {
        writes.push(String(value));
        desc.set.call(document, value);
      },
    });
    window.location.protocol = 'https:';
    const view = render(h(TokenReminder));
    expect(screen.getByRole('status').textContent).toContain('Benutzerverwaltung');
    expect(writes.some((value) => value.includes('secure'))).toBe(true);
    const { unmount } = render(h(TokenReminder));
    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.queryByRole('status')).toBeNull();
    view.unmount();
    writes.length = 0;
    window.location.protocol = 'http:';
    render(h(TokenReminder));
    expect(writes.some((value) => value.includes('secure'))).toBe(false);
    delete document.cookie;
  });
});

describe('CopyTokenButton', () => {
  it('copies through the clipboard and the fallback', async () => {
    vi.useFakeTimers();
    const url = 'https://example.test/anmeldung';
    const view = render(h(CopyTokenButton, { url }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Anmeldelink kopieren' }));
      await Promise.resolve();
    });
    expect(screen.getByRole('button', { name: 'Kopiert' })).toBeTruthy();
    expect(screen.getByText('Anmeldelink kopiert')).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(screen.getByRole('button', { name: 'Anmeldelink kopieren' })).toBeTruthy();

    layout.writeText = vi.fn(async () => {
      throw new Error('denied');
    });
    layout.execCommandResult = true;
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Anmeldelink kopieren' }));
      await Promise.resolve();
    });
    expect(screen.getByRole('button', { name: 'Kopiert' })).toBeTruthy();
    layout.execCommandResult = false;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Anmeldelink kopieren' }));
      await Promise.resolve();
    });
    expect(screen.getByRole('button', { name: 'Anmeldelink kopieren' })).toBeTruthy();
    expect(screen.queryByText('Anmeldelink kopiert')).toBeNull();
    view.unmount();
  });
});

describe('ConfirmJoinButton', () => {
  it('disables itself while the form action is pending', async () => {
    const gate = deferred();
    render(h('form', { action: () => gate.promise }, h(ConfirmJoinButton)));
    const button = screen.getByRole('button');
    expect(button.textContent).toContain('zahlungspflichtig bestellen');
    expect(button.disabled).toBe(false);
    await act(async () => {
      fireEvent.click(button);
    });
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Wird bestätigt');
    await act(async () => {
      gate.resolve();
      await gate.promise;
    });
    expect(button.disabled).toBe(false);
  });
});

describe('AuditDateForm', () => {
  it('submits on change when writing is allowed', () => {
    const requestSubmit = vi
      .spyOn(HTMLFormElement.prototype, 'requestSubmit')
      .mockImplementation(() => {});
    const view = render(
      h(AuditDateForm, { canWrite: true, defaultValue: '2024-01-02', min: '2020-01-01' })
    );
    expect(screen.getByLabelText(/Kassenprüfung/).disabled).toBe(false);
    fireEvent.change(screen.getByLabelText(/Kassenprüfung/), { target: { value: '2024-02-02' } });
    expect(requestSubmit).toHaveBeenCalled();
    view.rerender(h(AuditDateForm, { canWrite: false, defaultValue: '', min: '' }));
    expect(screen.getByLabelText(/Kassenprüfung/).disabled).toBe(true);
    expect(screen.getByLabelText(/Kassenprüfung/).getAttribute('min')).toBeNull();
    requestSubmit.mockRestore();
  });

  it('skips submit when the form ref is empty', async () => {
    const release = await freezeNullRefs(1);
    render(h(AuditDateForm, { canWrite: true, defaultValue: '2024-01-02' }));
    fireEvent.change(screen.getByLabelText(/Kassenprüfung/), { target: { value: '2024-03-03' } });
    release();
  });
});

describe('EstablishSession', () => {
  it('reloads, fails, and ignores a later token', async () => {
    sessionStorage.setItem('sv-open-attempt', '1');
    const blocked = render(h(EstablishSession, { token: 'one' }));
    expect(screen.getByRole('status').textContent).toContain('stimmt etwas nicht');
    expect(actions.establishSession).not.toHaveBeenCalled();
    blocked.unmount();

    sessionStorage.clear();
    actions.establishSession.mockResolvedValueOnce({ ok: true });
    const ok = render(h(EstablishSession, { token: 'two' }));
    expect(screen.getByText('Anmeldung…')).toBeTruthy();
    await act(async () => {
      await Promise.resolve();
    });
    expect(window.location.reload).toHaveBeenCalled();
    ok.rerender(h(EstablishSession, { token: 'three' }));
    expect(actions.establishSession).toHaveBeenCalledTimes(1);
    ok.unmount();

    sessionStorage.clear();
    actions.establishSession.mockResolvedValueOnce({ ok: false });
    const denied = render(h(EstablishSession, { token: 'four' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole('status')).toBeTruthy();
    denied.unmount();

    sessionStorage.clear();
    actions.establishSession.mockResolvedValueOnce(undefined);
    const empty = render(h(EstablishSession, { token: 'five' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole('status')).toBeTruthy();
    empty.unmount();

    sessionStorage.clear();
    let rejectedCalls = 0;
    actions.establishSession.mockImplementationOnce(() => {
      rejectedCalls += 1;
      return Promise.reject(new Error('netz'));
    });
    render(h(EstablishSession, { token: 'six' }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(rejectedCalls).toBe(1);
    expect(screen.getByRole('status').textContent).toContain('stimmt etwas nicht');
  });
});

describe('CloseControl', () => {
  it('shows the close switch to the treasurer and the status text to everyone else', () => {
    const clicks = [];
    const view = render(
      h(
        'div',
        { onClick: () => clicks.push('parent') },
        h(CloseControl, {
          user: boardUser({ role_label: 'Beisitzer', can_write: true, is_treasurer: false }),
          application: application({ files: [{ id: 1 }] }),
        })
      )
    );
    expect(screen.getByText('nicht').tagName).toBe('STRONG');
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === 'P' && /noch/.test(el.textContent) && /nicht/.test(el.textContent)
      ).textContent
    ).toContain('genehmigten Höchstbetrag');
    expect(screen.queryByRole('button', { name: 'Abschließen' })).toBeNull();

    view.rerender(
      h(CloseControl, {
        user: boardUser({ role_label: 'Vorsitzende', is_treasurer: false }),
        application: application({
          voting_closed: true,
          sealedAt: '2024-06-02T10:00:00Z',
          sealedByName: 'Max',
          proofOk: false,
        }),
      })
    );
    expect(
      screen.getByText('Dieser Antrag ist abgeschlossen. Es erfolgen keine weiteren Überweisungen.')
    ).toBeTruthy();
    expect(screen.queryByText('(weitere Überweisungen nicht mehr möglich)')).toBeNull();
    expect(screen.queryByText('Festgeschrieben')).toBeNull();
    expect(screen.queryByText(/noch nicht/)).toBeNull();
    expect(screen.queryByText(/Prüfcode/)).toBeNull();

    view.rerender(
      h(
        'div',
        { onClick: () => clicks.push('parent') },
        h(CloseControl, {
          user: boardUser({ role_label: 'Schatzmeister', is_treasurer: false }),
          application: application({ files: [{ id: 1 }] }),
        })
      )
    );
    expect(screen.queryByText(/noch nicht/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Abschließen' })).toBeTruthy();
    expect(screen.getByText('(weitere Überweisungen nicht mehr möglich)').className).toContain(
      'close-btn-note'
    );
    expect(screen.getByText('(weitere Überweisungen nicht mehr möglich)').className).toContain(
      'text-center'
    );
    expect(document.querySelector('input[name=closed]').value).toBe('true');
    fireEvent.click(document.querySelector('.close-control'));
    expect(clicks).toEqual([]);

    view.rerender(
      h(
        'div',
        { onClick: () => clicks.push('parent') },
        h(CloseControl, { user: boardUser(), application: application({ files: undefined }) })
      )
    );
    expect(screen.queryByText('Beleg fehlt')).toBeNull();
    expect(screen.getByText('(weitere Überweisungen nicht mehr möglich)').className).toContain(
      'close-btn-note'
    );
    expect(screen.getByText('(weitere Überweisungen nicht mehr möglich)').className).toContain(
      'text-center'
    );
    expect(screen.queryByText(/noch nicht/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.querySelector('input[name=closed]').value).toBe('true');
    fireEvent.click(document.querySelector('.close-control'));
    fireEvent.click(screen.getByRole('button', { name: 'Abschließen' }));
    expect(clicks).toEqual([]);
  });
});

describe('VoteControl', () => {
  it('labels a closed vote and offers both layouts', () => {
    const app = application({ votes: {} });
    const view = render(
      h(VoteControl, { application: app, voter: voter(), user: boardUser({ can_write: false }) })
    );
    expect(screen.getByText('—')).toBeTruthy();
    view.rerender(h(VoteControl, { application: app, voter: voter(8), user: boardUser() }));
    expect(screen.getByText('—')).toBeTruthy();
    view.rerender(
      h(VoteControl, {
        application: application({ voting_closed: true, votes: { 7: 'yes' } }),
        voter: voter(),
        user: boardUser(),
      })
    );
    expect(screen.getByText('Ja')).toBeTruthy();
    view.rerender(
      h(VoteControl, {
        application: application({ voting_closed: true, votes: { 7: 'no' } }),
        voter: voter(),
        user: boardUser(),
      })
    );
    expect(screen.getByText('Nein')).toBeTruthy();
    view.rerender(
      h(VoteControl, {
        application: application({ approved: true, votes: { 7: 'yes' } }),
        voter: voter(),
        user: boardUser(),
      })
    );
    expect(screen.getByText('Ja')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ich stimme zu' })).toBeNull();
    view.rerender(
      h(VoteControl, {
        application: application({ approved: true, votes: { 7: 'no' } }),
        voter: voter(),
        user: boardUser(),
        compact: true,
      })
    );
    expect(screen.getByText('Nein')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ich stimme nicht zu' })).toBeNull();
    expect(screen.queryByText('(Antrag vor Stimmabgabe genehmigt)')).toBeNull();

    view.rerender(
      h(VoteControl, {
        application: application({ approved: true, votes: {} }),
        voter: voter(),
        user: boardUser(),
        compact: true,
      })
    );
    expect(screen.getByText('—')).toBeTruthy();
    const missed = screen.getByText('(Antrag vor Stimmabgabe genehmigt)');
    expect(missed.className).toContain('vote-missed-note');

    view.rerender(
      h(VoteControl, {
        application: application({ approved: true, votes: {} }),
        voter: voter(),
        user: boardUser(),
      })
    );
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.queryByText('(Antrag vor Stimmabgabe genehmigt)')).toBeNull();

    view.rerender(
      h(VoteControl, {
        application: application({ approved: false, votes: {} }),
        voter: voter(),
        user: boardUser({ can_write: false }),
        compact: true,
      })
    );
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.queryByText('(Antrag vor Stimmabgabe genehmigt)')).toBeNull();

    for (const decision of [null, 'yes', 'no']) {
      const votes = decision ? { 7: decision } : {};
      view.rerender(
        h(VoteControl, {
          application: application({ votes }),
          voter: voter(),
          user: boardUser(),
        })
      );
      expect(screen.getByRole('button', { name: 'Ich stimme zu' }).textContent).toContain('stimme');
      expect(screen.getByRole('button', { name: 'Ich stimme nicht zu' })).toBeTruthy();
      view.rerender(
        h(VoteControl, {
          application: application({ votes }),
          voter: voter(),
          user: boardUser(),
          compact: true,
        })
      );
      expect(screen.getByRole('button', { name: 'Ich stimme zu' }).textContent).toBe('Ja');
    }
  });
});

describe('SepaDownload', () => {
  it('opens and closes the notice', async () => {
    render(h(SepaDownload));
    fireEvent.click(screen.getByRole('button', { name: 'SEPA' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByText('Vorschau')).toBeNull();
    fireEvent.click(document.querySelector('.modal'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'SEPA' }));
    expect(document.body.classList.contains('modal-open')).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'SEPA' }));
    fireEvent.keyDown(document, { key: 'Enter' });
    fireEvent.click(screen.getByRole('dialog'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(document.querySelector('.modal-backdrop'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'SEPA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    fireEvent.click(screen.getByRole('button', { name: 'SEPA' }));
    expect(screen.queryByRole('button', { name: 'Abbrechen' })).toBeNull();
    expect(screen.queryByText(/Die Adressen stehen/)).toBeNull();
    expect(screen.getByText(/Vor der Abbuchung/)).toBeTruthy();
    expect(screen.getByText(/Möchtest du jetzt eine Vorankündigung/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Vorankündigung senden' }));
    expect(screen.getByText(/Wenn du Senden drückst/)).toBeTruthy();
    fireEvent.click(document.querySelectorAll('.modal-backdrop')[1]);
    expect(screen.queryByText(/Wenn du Senden drückst/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Vorankündigung senden' }));
    fireEvent.click(document.querySelectorAll('.modal')[1]);
    expect(screen.queryByText(/Wenn du Senden drückst/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Vorankündigung senden' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Schließen' })[1]);
    expect(screen.queryByText(/Wenn du Senden drückst/)).toBeNull();
    expect(actions.sendDebitNotice).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Vorankündigung senden' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText(/Wenn du Senden drückst/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Vorankündigung senden' }));
    const waiting = deferred();
    actions.sendDebitNotice.mockReturnValueOnce(waiting.promise);
    fireEvent.click(screen.getByRole('button', { name: 'Senden' }));
    expect(screen.getByRole('button', { name: 'Wird gesendet …' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(document.querySelectorAll('.modal-backdrop')[1]);
    fireEvent.click(document.querySelectorAll('.modal')[1]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Schließen' })[0]);
    expect(screen.getByText(/Wenn du Senden drückst/)).toBeTruthy();
    await act(async () => {
      waiting.resolve({ message: 'Die Vorankündigung wurde an 2 Adressen gesendet.' });
    });
    expect(screen.getByRole('status').textContent).toContain('2 Adressen');
    fireEvent.click(screen.getByRole('button', { name: 'Vorankündigung senden' }));
    actions.sendDebitNotice.mockResolvedValueOnce({
      error: 'Die Vorankündigung konnte nicht zugestellt werden.',
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Senden' }));
    });
    expect(screen.getByRole('status').textContent).toContain('nicht zugestellt');
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.classList.contains('modal-open')).toBe(false);
  });

  it('shows the mail wording', () => {
    const view = render(
      h(SepaDownload, {
        subject: 'Vorankündigung der Abbuchung',
        body: 'Liebes Mitglied,\n\nwir werden den Beitrag einziehen.',
      })
    );
    fireEvent.click(screen.getByRole('button', { name: 'SEPA' }));
    expect(screen.getByText('Vorschau')).toBeTruthy();
    expect(screen.getByText('Vorankündigung der Abbuchung')).toBeTruthy();
    expect(screen.getByText(/Liebes Mitglied/)).toBeTruthy();
    expect(screen.getByText(/Beitrag einziehen/)).toBeTruthy();
    view.rerender(h(SepaDownload, { subject: 'Nur Betreff' }));
    fireEvent.click(screen.getByRole('button', { name: 'SEPA' }));
    expect(screen.getByText('Nur Betreff')).toBeTruthy();
    expect(screen.queryByText(/Liebes Mitglied/)).toBeNull();
    view.rerender(h(SepaDownload, { body: 'Nur der Text' }));
    fireEvent.click(screen.getByRole('button', { name: 'SEPA' }));
    expect(screen.getByText('Nur der Text')).toBeTruthy();
    expect(screen.queryByText('Nur Betreff')).toBeNull();
  });
});

describe('MailTemplates', () => {
  const templates = [
    { id: 'welcome', name: 'Willkommen', subject: 'Hallo', body: 'Text' },
    { id: 'exit', name: 'Austritt', subject: 'Tschuess', body: 'Weg' },
    {
      id: 'neues-mitglied',
      name: 'Hinweis: neues Mitglied',
      subject: 'Neues Mitglied: {Kontoinhaber}',
      body: 'Mitglieder: {Anzahl}',
    },
  ];

  it('returns nothing without templates', () => {
    const view = render(h(MailTemplates, { templates: [], canEdit: true, initialId: 'missing' }));
    expect(view.container.textContent).toBe('');
  });

  it('edits a known template and ignores unknown ids', async () => {
    const view = render(h(MailTemplates, { templates, canEdit: true, initialId: 'exit' }));
    expect(screen.getByLabelText('Betreff').value).toBe('Tschuess');
    fireEvent.change(screen.getByLabelText('Betreff'), { target: { value: 'Neu' } });
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'Inhalt' } });
    fireEvent.change(screen.getByLabelText('E-Mail-Vorlage'), { target: { value: 'welcome' } });
    expect(screen.getByLabelText('Betreff').value).toBe('Hallo');
    fireEvent.change(screen.getByLabelText('E-Mail-Vorlage'), { target: { value: 'fremd' } });
    expect(screen.getByLabelText('Betreff').value).toBe('');
    fireEvent.change(screen.getByLabelText('Betreff'), { target: { value: 'Ersatz' } });
    await submitForm(document.querySelector('form'));
    expect(actions.saveMailTemplate).toHaveBeenCalled();
    view.rerender(h(MailTemplates, { templates, canEdit: false, initialId: 'nope' }));
    expect(screen.getByLabelText('Betreff').readOnly).toBe(true);
    expect(screen.queryByRole('button', { name: 'Speichern' })).toBeNull();
    const form = document.querySelector('form');
    const event = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('documents {Anzahl} for the neues-mitglied template', () => {
    render(h(MailTemplates, { templates, canEdit: true, initialId: 'neues-mitglied' }));
    expect(screen.getByText(/\{Anzahl\} = aktuelle Mitgliederzahl/)).toBeTruthy();
    expect(screen.getByText(/ohne CC/)).toBeTruthy();
  });
});

async function submitForm(form) {
  form.noValidate = true;
  const button = [...form.querySelectorAll('button')].find((item) => item.type === 'submit');
  button.disabled = false;
  await act(async () => {
    form.requestSubmit(button);
  });
}

describe('MembershipCharts', () => {
  it('draws empty and populated years', () => {
    const view = render(h(MembershipCharts, { years: [] }));
    expect(screen.getByLabelText('Säulen der Eintritte je Jahr')).toBeTruthy();
    const years = Array.from({ length: 8 }, (_, index) => ({
      year: 2018 + index,
      added: index,
      stock: index * 3,
    }));
    view.rerender(h(MembershipCharts, { years }));
    expect(document.querySelectorAll('rect').length).toBe(8);
    expect(document.querySelectorAll('circle').length).toBe(8);
    const counts = [
      ...screen.getByLabelText('Säulen der Eintritte je Jahr').querySelectorAll('text'),
    ];
    expect(
      counts
        .filter((node) => node.getAttribute('font-size') === '10')
        .map((node) => node.textContent)
    ).toEqual(['0', '1', '2', '3', '4', '5', '6', '7']);
    const stocks = [
      ...screen.getByLabelText('Verlauf des Mitgliederbestands').querySelectorAll('text'),
    ];
    expect(
      stocks
        .filter((node) => node.getAttribute('font-size') === '10')
        .map((node) => node.textContent)
    ).toEqual(['0', '3', '6', '9', '12', '15', '18', '21']);
  });
});

describe('InvitationDialog', () => {
  it('sends a test, confirms every recipient, and blocks escape while pending', async () => {
    const view = render(
      h(InvitationDialog, { subject: 'Betreff', body: 'Text', recipientCount: 0 })
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mail an alle' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Betreff'), { target: { value: 'Neu' } });
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'Inhalt' } });
    expect(screen.getByRole('button', { name: /Test an diese Mail-Adresse/ }).disabled).toBe(false);
    const agendaInput = screen.getByLabelText('Einladung als PDF');
    Object.defineProperty(agendaInput, 'files', {
      configurable: true,
      value: [new File(['%PDF'], 'agenda.pdf', { type: 'application/pdf' })],
    });
    fireEvent.change(agendaInput);
    expect(screen.getByRole('button', { name: /Test an diese Mail-Adresse/ }).disabled).toBe(false);
    expect(screen.getByRole('button', { name: 'An alle Mitglieder senden' }).disabled).toBe(true);
    view.rerender(h(InvitationDialog, { subject: 'Betreff', body: 'Text', recipientCount: 3 }));
    expect(screen.getByRole('button', { name: 'An alle Mitglieder senden' }).disabled).toBe(false);
    view.rerender(h(InvitationDialog, { subject: 'Betreff', body: 'Text', recipientCount: 0 }));
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    view.rerender(h(InvitationDialog, { subject: 'Betreff', body: 'Text', recipientCount: 3 }));
    fireEvent.click(screen.getByRole('button', { name: 'Mail an alle' }));
    fireEvent.click(document.querySelector('.modal'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mail an alle' }));
    fireEvent.click(screen.getByRole('dialog'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mail an alle' }));
    fireEvent.click(screen.getByRole('button', { name: 'An alle Mitglieder senden' }));
    expect(screen.getByText(/3 Mitglieder/)).toBeTruthy();
    const pendingAll = deferred();
    actions.sendAssemblyInvitation.mockImplementationOnce(() => pendingAll.promise);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Senden' }));
    });
    expect(screen.getByRole('button', { name: 'Wird gesendet …' }).disabled).toBe(true);
    await act(async () => {
      pendingAll.resolve({ message: 'Alle', done: true });
      await pendingAll.promise;
    });
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByText(/3 Mitglieder/)).toBeNull();

    const gate = deferred();
    actions.sendAssemblyInvitation.mockImplementation(() => gate.promise);
    const calls = actions.sendAssemblyInvitation.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: /Test an diese Mail-Adresse/ }));
    expect(
      screen.getByText('Bitte eine E-Mail-Adresse für die Testnachricht eingeben.')
    ).toBeTruthy();
    expect(actions.sendAssemblyInvitation.mock.calls.length).toBe(calls);
    const addressField = screen.getByLabelText('E-Mail-Adresse');
    fireEvent.blur(addressField);
    fireEvent.change(addressField, { target: { value: 'keine-mail' } });
    expect(
      screen.queryByText('Bitte eine E-Mail-Adresse für die Testnachricht eingeben.')
    ).toBeNull();
    fireEvent.blur(addressField);
    expect(screen.getByText('Bitte eine gültige E-Mail-Adresse eingeben.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Test an diese Mail-Adresse/ }));
    expect(actions.sendAssemblyInvitation.mock.calls.length).toBe(calls);
    fireEvent.change(addressField, { target: { value: 'ada@example.com' } });
    fireEvent.blur(addressField);
    expect(screen.queryByText('Bitte eine gültige E-Mail-Adresse eingeben.')).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Test an diese Mail-Adresse/ }));
    });
    expect(screen.getAllByText('Wird gesendet …').length).toBeGreaterThan(0);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(document.querySelector('.modal-backdrop'));
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    await act(async () => {
      gate.resolve({ message: 'Gesendet', done: true });
      await gate.promise;
    });
    expect(screen.getByText('Gesendet')).toBeTruthy();
    actions.sendAssemblyInvitation.mockResolvedValueOnce({ error: 'Fehler', done: true });
    fireEvent.click(screen.getByRole('button', { name: 'An alle Mitglieder senden' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Senden' }));
    });
    expect(screen.getByText('Fehler')).toBeTruthy();
  });

  it('keeps the dialog unmounted until the portal exists', async () => {
    globalThis.__reactFlags.skipEffect = true;
    render(h(InvitationDialog, { subject: 'S', body: 'B', recipientCount: 2 }));
    fireEvent.click(screen.getByRole('button', { name: 'Mail an alle' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    globalThis.__reactFlags.skipEffect = false;
  });
});

describe('NewApplication and EditApplication', () => {
  it('opens from the button, from an error, and saves', async () => {
    const view = render(h(NewApplication, { sort: 'asc', filter: 'offen', className: 'extra' }));
    fireEvent.click(screen.getByRole('button', { name: 'Neuer Förderantrag' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByLabelText('Antragsteller').type).toBe('email');
    expect(screen.getByText('Es muss eine gültige E-Mail-Adresse sein.')).toBeTruthy();
    expect(screen.getByLabelText('Datum').value).toBe(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Berlin',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date())
    );
    fireEvent.keyDown(document, { key: 'a' });
    fireEvent.click(document.querySelector('.modal'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Neuer Förderantrag' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Neuer Förderantrag' }));
    fireEvent.click(screen.getByRole('dialog'));
    fireEvent.click(document.querySelector('.modal-backdrop'));
    expect(screen.queryByRole('dialog')).toBeNull();
    view.rerender(h(NewApplication, { sort: 'desc', filter: '', openOnError: true }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    await fillApplicationForm();
    await submitForm(document.querySelector('form'));
    expect(actions.addApplication).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('resets even if the form ref is empty', async () => {
    const release = await freezeNullRefs(2);
    render(h(NewApplication, { sort: 'asc', filter: '', openOnError: true }));
    const form = document.querySelector('form');
    if (form) await submitForm(form);
    release();
  });

  it('edits an application from the dialog', async () => {
    const onClose = vi.fn();
    render(
      h(EditApplication, {
        application: application(),
        sort: 'desc',
        filter: 'alle',
        onClose,
      })
    );
    expect(screen.getByRole('heading', { name: 'Förderantrag bearbeiten' })).toBeTruthy();
    expect(screen.getByDisplayValue('Ada Lovelace')).toBeTruthy();
    expect(screen.getByText(/vom Schatzmeister abgeschlossen/)).toBeTruthy();
    expect(screen.getByText('Es muss eine gültige E-Mail-Adresse sein.')).toBeTruthy();
    fireEvent.click(document.querySelector('.modal'));
    expect(onClose).toHaveBeenCalled();
    onClose.mockClear();
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Tab' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    onClose.mockClear();
    fireEvent.click(document.querySelector('.modal-backdrop'));
    expect(onClose).toHaveBeenCalled();
    onClose.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    await submitForm(document.querySelector('form'));
    expect(actions.updateApplication).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});

async function fillApplicationForm() {
  fireEvent.click(screen.getByRole('button', { name: 'Neuer Förderantrag' }));
  fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '2024-06-01' } });
  fireEvent.change(screen.getByLabelText('Antragsteller'), { target: { value: 'ada@example.de' } });
  fireEvent.change(screen.getByLabelText('Zweck'), { target: { value: 'Buecher' } });
  fireEvent.change(screen.getByLabelText('Höchstbetrag in EUR'), { target: { value: '12,50' } });
}

describe('EditableApplication', () => {
  it('opens for a free click and for the matching layout', () => {
    layout.mediaMatches = false;
    const app = application();
    const view = render(
      h(
        EditableApplication,
        {
          enabled: true,
          editOnLoad: true,
          wideLayout: false,
          application: app,
          sort: 'asc',
          filter: 'offen',
          className: 'karte',
        },
        h('span', null, 'frei')
      )
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByText('frei'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    view.rerender(
      h(
        EditableApplication,
        {
          enabled: true,
          editOnLoad: true,
          wideLayout: true,
          application: app,
          sort: 'asc',
          filter: '',
        },
        h(
          'div',
          null,
          h('button', { type: 'button' }, 'knopf'),
          h('a', { href: '/x' }, 'link'),
          h('input', { 'aria-label': 'feld' }),
          h('textarea', { 'aria-label': 'notiz' }),
          h('select', { 'aria-label': 'wahl' }, h('option', null, 'a')),
          h('label', null, 'label'),
          h('div', { className: 'close-control' }, 'zu'),
          h('span', null, 'offen')
        )
      )
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    for (const name of ['knopf', 'link', 'label', 'zu']) fireEvent.click(screen.getByText(name));
    fireEvent.click(screen.getByLabelText('feld'));
    fireEvent.click(screen.getByLabelText('notiz'));
    fireEvent.click(screen.getByLabelText('wahl'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByText('offen'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    view.unmount();

    layout.mediaMatches = true;
    render(
      h(
        'table',
        null,
        h(
          'tbody',
          null,
          h(
            EditableApplication,
            {
              as: 'tr',
              enabled: false,
              editOnLoad: true,
              wideLayout: true,
              application: app,
              sort: 'desc',
              filter: '',
            },
            h('td', null, 'zelle')
          )
        )
      )
    );
    fireEvent.click(screen.getByText('zelle'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens from a render prop', () => {
    render(
      h(
        EditableApplication,
        { enabled: true, application: application(), sort: 'desc', filter: '' },
        (open) => h('button', { type: 'button', onClick: open }, 'korrigieren')
      )
    );
    fireEvent.click(screen.getByRole('button', { name: 'korrigieren' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('ignores a click when editing is disabled', () => {
    render(
      h(
        EditableApplication,
        { enabled: false, application: application(), sort: 'asc', filter: '' },
        'Text'
      )
    );
    fireEvent.click(screen.getByText('Text'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('skips the load effect when editing is disabled', () => {
    layout.mediaMatches = true;
    render(
      h(
        EditableApplication,
        {
          enabled: false,
          editOnLoad: false,
          wideLayout: false,
          application: application(),
          sort: 'desc',
          filter: '',
        },
        'ruhig'
      )
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('ruhig').getAttribute('title')).toBeNull();
  });

  it('opens on load for any viewport when wideLayout is unset', () => {
    layout.mediaMatches = true;
    render(
      h(
        EditableApplication,
        {
          enabled: true,
          editOnLoad: true,
          application: application(),
          sort: 'asc',
          filter: '',
        },
        'ueberall'
      )
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
