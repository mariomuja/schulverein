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
import { act, deferred, installBrowser, submitForm } from './components-support.js';
import BoardChat from '../components/BoardChat.js';
import BoardLayout from '../app/(board)/layout.js';
import SectionTabs from '../components/SectionTabs.js';
import SiteHeader from '../components/SiteHeader.js';
import UserAdmin from '../components/UserAdmin.js';

const actions = vi.hoisted(() => ({
  logout: vi.fn(),
  addUser: vi.fn(),
  deactivateUserToken: vi.fn(),
  removeUser: vi.fn(),
  renewUserToken: vi.fn(),
  updateUserAccess: vi.fn(),
  updateUserEmail: vi.fn(),
}));

vi.mock('../app/actions', () => actions);

useTestState();

let restoreBrowser = () => {};
let restoreFetch = () => {};

beforeEach(() => {
  restoreBrowser = installBrowser();
  const previousFetch = globalThis.fetch;
  globalThis.fetch = vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ ids: [], members: [] }),
  }));
  restoreFetch = () => {
    globalThis.fetch = previousFetch;
  };
  for (const fn of Object.values(actions)) fn.mockReset();
  actions.updateUserAccess.mockResolvedValue(undefined);
  actions.updateUserEmail.mockResolvedValue({ ok: true });
  actions.deactivateUserToken.mockResolvedValue(undefined);
  actions.renewUserToken.mockResolvedValue(undefined);
  actions.addUser.mockResolvedValue(undefined);
  actions.removeUser.mockResolvedValue(undefined);
  globalThis.__next.searchParams = new URLSearchParams();
  lastUsedAt = null;
  sentMailCount = 0;
  tokenMatchRows = [];
  globalThis.__pg.query.mockImplementation(async (text) => {
    const sql = String(text);
    if (sql.includes('FROM sessions')) return { rows: sessionRows, rowCount: sessionRows.length };
    if (sql.includes('login_token = $2'))
      return { rows: tokenMatchRows, rowCount: tokenMatchRows.length };
    if (sql.includes('last_used_at FROM')) {
      return {
        rows: lastUsedAt ? [{ last_used_at: lastUsedAt }] : [],
        rowCount: lastUsedAt ? 1 : 0,
      };
    }
    if (sql.includes('FROM sent_mails')) return { rows: [{ count: sentMailCount }], rowCount: 1 };
    if (sql.includes('FROM users')) return { rows: userRows, rowCount: userRows.length };
    if (sql.includes('tokenaenderungen')) return { rows: tokenRows, rowCount: tokenRows.length };
    return { rows: [], rowCount: 0 };
  });
});

afterEach(() => {
  cleanup();
  restoreFetch();
  restoreBrowser();
});

let sessionRows = [];
let userRows = [];
let tokenRows = [];
let tokenMatchRows = [];
let lastUsedAt = null;
let sentMailCount = 0;

function dbUser(overrides = {}) {
  return {
    id: 3,
    name: 'Max Mustermann',
    role_label: 'Vorsitzender',
    can_write: true,
    is_treasurer: true,
    members_access: 'write',
    join_link: false,
    token_active: true,
    has_voted: false,
    ...overrides,
  };
}

describe('SectionTabs', () => {
  it('hides member tabs without a reader and shows the signed-in name', async () => {
    sessionRows = [];
    let view = render(await SectionTabs({ active: 'antraege' }));
    expect(screen.queryByText('Mitglieder')).toBeNull();
    expect(screen.queryByText('eMails')).toBeNull();
    expect(screen.queryByText('Vorlagen')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Dokumente' })).toBeNull();
    expect(document.querySelector('.nav-tabs')).toBeNull();
    expect(document.querySelector("[data-notice='antrag']")).toBeNull();
    expect(screen.queryByRole('link', { name: 'Förderanträge' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Änderungen' })).toBeNull();
    view.unmount();

    globalThis.__next.cookies.set('sv_session', 'session');
    sessionRows = [dbUser()];
    globalThis.__next.headers.set('x-login-token', 'a'.repeat(24));
    tokenMatchRows = [];
    view = render(await SectionTabs({ active: 'antraege' }));
    expect(document.querySelector('.nav-tabs')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Förderanträge' })).toBeNull();
    view.unmount();
    globalThis.__next.headers.delete('x-login-token');
    tokenMatchRows = [];

    globalThis.__next.cookies.set('sv_session', 'session');
    sessionRows = [dbUser({ role_label: '', members_access: 'read', can_write: false })];
    view = render(await SectionTabs({ active: 'mitglieder' }));
    expect(document.querySelector('.courage-box')).toBeNull();
    const greeting = screen.getByRole('link', {
      name: 'Hallo Max! Schön, dass du wieder hier bist.',
    });
    expect(greeting.className).toBe('chat-greeting');
    const messageSlot = document.getElementById('sv-chat-message-notice');
    expect(
      messageSlot.compareDocumentPosition(greeting) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    const signedInNotice = document.querySelector("[data-notice='antrag']");
    expect(
      greeting.compareDocumentPosition(signedInNotice) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      signedInNotice.compareDocumentPosition(document.querySelector('.nav-tabs')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    const heard = vi.fn();
    window.addEventListener('sv-open-chat', heard);
    fireEvent.click(greeting);
    expect(heard).toHaveBeenCalledTimes(1);
    window.removeEventListener('sv-open-chat', heard);
    expect(screen.getByRole('link', { name: 'Mitglieder' }).className).toContain('active');
    expect(screen.getByRole('link', { name: 'Vorlagen' }).getAttribute('href')).toBe('/vorlagen');
    expect(screen.getByRole('link', { name: 'eMails' }).getAttribute('href')).toBe('/emails');
    expect(screen.getByRole('link', { name: 'Einnahmen & Ausgaben' }).getAttribute('href')).toBe(
      '/einnahmen'
    );
    expect(screen.getByRole('link', { name: 'Änderungen' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Statistik' }).className).not.toContain('active');
    view.unmount();

    sessionRows = [dbUser({ role_label: 'Schatzmeister', members_access: 'none' })];
    view = render(await SectionTabs({ active: 'statistik' }));
    expect(
      screen.getByRole('link', { name: 'Hallo Max! Schön, dass du wieder hier bist.' })
    ).toBeTruthy();
    expect(screen.queryByText(/Schatzmeister/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Mitglieder' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Dokumente' }).getAttribute('href')).toBe('/dokumente');
    expect(screen.getByRole('link', { name: 'Änderungen' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Vorlagen' }).getAttribute('href')).toBe('/vorlagen');
    expect(screen.getByRole('link', { name: 'eMails' }).getAttribute('href')).toBe('/emails');
    expect(screen.getByRole('link', { name: 'Statistik' }).className).toContain('active');
    view.unmount();

    sessionRows = [
      dbUser({
        role_label: 'Beisitz',
        members_access: 'none',
        changes_access: 'none',
        stats_access: 'none',
      }),
    ];
    view = render(await SectionTabs({ active: 'antraege' }));
    expect(screen.queryByRole('link', { name: 'Änderungen' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Statistik' })).toBeNull();
    expect(screen.getByRole('link', { name: 'eMails' })).toBeTruthy();
    view.unmount();

    sessionRows = [dbUser({ emails_access: 'none' })];
    view = render(await SectionTabs({ active: 'vorlagen' }));
    expect(screen.getByRole('link', { name: 'Vorlagen' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'eMails' })).toBeNull();
    view.unmount();

    sessionRows = [dbUser({ ledger_access: 'none' })];
    view = render(await SectionTabs({ active: 'vorlagen' }));
    expect(screen.queryByRole('link', { name: 'Einnahmen & Ausgaben' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Vorlagen' })).toBeTruthy();
    view.unmount();

    sessionRows = [
      dbUser({
        applications_access: 'none',
        documents_access: 'none',
        mails_access: 'none',
        can_write: true,
      }),
    ];
    view = render(await SectionTabs({ active: 'statistik' }));
    expect(screen.queryByRole('link', { name: 'Förderanträge' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Dokumente' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Vorlagen' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Statistik' })).toBeTruthy();
    view.unmount();

    sessionRows = [dbUser()];
    globalThis.__next.headers.set('x-join-page', '1');
    view = render(await SectionTabs({ active: 'antraege' }));
    expect(document.querySelector("[data-notice='antrag']")).toBeNull();
    expect(document.querySelector("[data-notice='online']")).toBeNull();
    expect(document.getElementById('sv-chat-message-notice')).toBeNull();
    expect(screen.getByRole('link', { name: 'Dokumente' }).getAttribute('href')).toBe('/dokumente');
    view.unmount();
    globalThis.__next.headers.delete('x-join-page');
  });

  it('shows new mail above the tabs for readers and records every visit', async () => {
    lastUsedAt = '2026-12-01T10:00:00.000Z';
    sentMailCount = 1;
    sessionRows = [dbUser()];
    globalThis.__next.cookies.set('sv_session', 'session');
    let view = render(await SectionTabs({ active: 'antraege' }));
    const notice = screen.getByRole('link', { name: 'Es ist eine neue eMail eingegangen.' });
    expect(notice.getAttribute('href')).toBe('/emails');
    expect(notice.className).toContain('alert-warning');
    const tabs = document.querySelector('.nav-tabs');
    expect(notice.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      globalThis.__pg.query.mock.calls.some((call) =>
        String(call[0]).includes('last_used_at = NOW()')
      )
    ).toBe(true);
    view.unmount();

    sentMailCount = 2;
    view = render(await SectionTabs({ active: 'antraege' }));
    expect(screen.getByRole('link', { name: 'Es sind 2 neue eMails eingegangen.' })).toBeTruthy();
    view.unmount();

    sessionRows = [dbUser({ emails_access: 'none' })];
    view = render(await SectionTabs({ active: 'vorlagen' }));
    expect(screen.queryByText(/eingegangen/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Vorlagen' })).toBeTruthy();
    view.unmount();

    sessionRows = [dbUser()];
    globalThis.__next.headers.set('x-join-page', '1');
    view = render(await SectionTabs({ active: 'antraege' }));
    expect(screen.queryByText(/eingegangen/)).toBeNull();
    view.unmount();
  });

  it('keeps greeting and tabs in the shared layout and loads only the panel', async () => {
    sessionRows = [];
    let shell = await BoardLayout({ children: h('p', null, 'Gastinhalt') });
    const guestKids = Array.isArray(shell.props.children)
      ? shell.props.children
      : [shell.props.children];
    expect(guestKids.some((child) => child?.props?.children === 'Gastinhalt')).toBe(true);
    expect(guestKids.some((child) => child?.type === SectionTabs)).toBe(false);

    globalThis.__next.cookies.set('sv_session', 'session');
    sessionRows = [dbUser()];
    globalThis.__next.pathname = '/dokumente';
    shell = await BoardLayout({ children: h('p', null, 'Dokumenteinhalt') });
    const kids = Array.isArray(shell.props.children)
      ? shell.props.children
      : [shell.props.children];
    expect(kids.some((child) => child?.type === SectionTabs)).toBe(true);
    expect(kids.some((child) => child?.props?.children === 'Dokumenteinhalt')).toBe(true);
    const view = render(h('div', null, await SectionTabs({}), h('p', null, 'Dokumenteinhalt')));
    const greeting = screen.getByRole('link', {
      name: 'Hallo Max! Schön, dass du wieder hier bist.',
    });
    const tabs = document.querySelector('.nav-tabs');
    const panel = screen.getByText('Dokumenteinhalt');
    expect(greeting.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tabs.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Dokumente' }).className).toContain('active');
    expect(screen.getByRole('link', { name: 'Förderanträge' }).className).not.toContain('active');
    expect(screen.getByRole('link', { name: 'Dokumente' }).getAttribute('href')).toBe('/dokumente');
    view.unmount();
  });
});

describe('SiteHeader', () => {
  it('renders the join page, a signed-out board, and the administration', async () => {
    sessionRows = [dbUser({ join_link: true, name: 'Beitritt' })];
    globalThis.__next.cookies.set('sv_join', 'join');
    let view = render(await SiteHeader());
    expect(screen.queryByRole('button', { name: 'Abmelden' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Chat' })).toBeNull();
    expect(document.querySelector('img').getAttribute('alt')).toContain('Schulverein');
    view.unmount();

    sessionRows = [];
    globalThis.__next.cookies.clear();
    globalThis.__next.headers.set('x-join-page', '1');
    view = render(await SiteHeader());
    expect(screen.queryByRole('button', { name: 'Abmelden' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Chat' })).toBeNull();
    view.unmount();

    globalThis.__next.headers.clear();
    view = render(await SiteHeader());
    expect(screen.queryByRole('button', { name: 'Abmelden' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Chat' })).toBeNull();
    expect(document.querySelector('header')).toBeTruthy();
    view.unmount();

    globalThis.__next.cookies.set('sv_session', 'session');
    sessionRows = [dbUser()];
    globalThis.__next.headers.set('x-login-token', 'b'.repeat(24));
    tokenMatchRows = [];
    view = render(await SiteHeader());
    expect(screen.queryByRole('button', { name: 'Abmelden' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Benutzerverwaltung' })).toBeNull();
    view.unmount();
    globalThis.__next.headers.delete('x-login-token');

    globalThis.__next.cookies.set('sv_session', 'session');
    globalThis.__next.cookies.set('sv_token_hint', '1');
    globalThis.__next.headers.set('x-join-page', '1');
    sessionRows = [dbUser()];
    userRows = [
      dbUser(),
      dbUser({
        id: 4,
        name: 'Ida Beispiel',
        role_label: 'Beisitzer',
        can_write: false,
        members_access: 'read',
      }),
      dbUser({ id: 5, join_link: true, name: 'Beitritt' }),
    ];
    view = render(await SiteHeader());
    expect(screen.queryByRole('button', { name: 'Abmelden' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Chat' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Benutzerverwaltung' })).toBeNull();
    view.unmount();

    globalThis.__next.headers.delete('x-join-page');
    view = render(await SiteHeader());
    expect(screen.getByRole('button', { name: 'Abmelden' }).className).toBe('logout-btn');
    expect(screen.getByRole('button', { name: 'Chat' })).toBeTruthy();
    expect(screen.getByText(/Anmeldetoken/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Benutzerverwaltung' }));
    expect(screen.getByText('Ida Beispiel')).toBeTruthy();
    fireEvent.click(screen.getByText('Tokenänderungen'));
    expect(screen.getByText('Bisher sind keine Tokenänderungen verzeichnet.')).toBeTruthy();
    view.unmount();

    tokenRows = [
      {
        id: 8,
        occurred_at: '2026-11-20T09:32:23.889Z',
        actor_name: 'Max Mustermann',
        action: 'token_erneuert',
        detail: 'Neues Anmeldetoken für Max Mustermann erstellt.',
      },
      {
        id: 7,
        occurred_at: '2026-11-17T09:48:07.941Z',
        actor_name: 'Max Mustermann',
        action: 'token_deaktiviert',
        detail: 'Anmeldetoken für Ida Beispiel deaktiviert.',
      },
    ];
    view = render(await SiteHeader());
    fireEvent.click(screen.getByRole('button', { name: 'Benutzerverwaltung' }));
    fireEvent.click(screen.getByText('Tokenänderungen'));
    expect(screen.getByText('Max Mustermann: Neues Anmeldetoken für Max Mustermann erstellt.')).toBeTruthy();
    expect(screen.getByText('Max Mustermann: Anmeldetoken für Ida Beispiel deaktiviert.')).toBeTruthy();
    view.unmount();
    tokenRows = [];

    sessionRows = [dbUser({ role_label: 'Beisitzer', members_access: 'read' })];
    userRows = [
      dbUser({ role_label: 'Beisitzer', members_access: 'read' }),
      dbUser({ id: 4, name: 'Ida Beispiel', role_label: 'Beisitzer' }),
    ];
    globalThis.__next.cookies.delete('sv_token_hint');
    view = render(await SiteHeader());
    expect(screen.queryByText(/Anmeldetoken/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Benutzerverwaltung' }));
    expect(screen.queryByText('Ida Beispiel')).toBeNull();
    expect(screen.getByText('Max Mustermann')).toBeTruthy();
    fireEvent.click(screen.getByText('Tokenänderungen'));
    expect(screen.getByText('Bisher sind keine Tokenänderungen verzeichnet.')).toBeTruthy();
    view.unmount();

    tokenRows = [
      {
        id: 8,
        occurred_at: '2026-11-20T09:32:23.889Z',
        actor_name: 'Max Mustermann',
        action: 'token_erneuert',
        detail: 'Neues Anmeldetoken für Max Mustermann erstellt.',
      },
      {
        id: 7,
        occurred_at: '2026-11-17T09:48:07.941Z',
        actor_name: 'Max Mustermann',
        action: 'token_deaktiviert',
        detail: 'Anmeldetoken für Ida Beispiel deaktiviert.',
      },
    ];
    view = render(await SiteHeader());
    fireEvent.click(screen.getByRole('button', { name: 'Benutzerverwaltung' }));
    fireEvent.click(screen.getByText('Tokenänderungen'));
    expect(screen.getByText('Max Mustermann: Neues Anmeldetoken für Max Mustermann erstellt.')).toBeTruthy();
    expect(screen.queryByText('Max Mustermann: Anmeldetoken für Ida Beispiel deaktiviert.')).toBeNull();
    view.unmount();
    tokenRows = [];
  });
});

describe('BoardChat', () => {
  it('opens a chat without a close button and keeps a message when sending fails', async () => {
    globalThis.__reactFlags.skipEffect = true;
    let view = render(h(BoardChat));
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    view.unmount();
    globalThis.__reactFlags.skipEffect = false;

    const pending = deferred();
    globalThis.fetch = vi.fn(() => pending.promise);
    view = render(h(BoardChat));
    view.unmount();
    await act(async () => {
      pending.resolve({
        ok: true,
        json: async () => ({ notice: 'Ada ist online.', messages: [] }),
      });
      await pending.promise;
    });

    globalThis.fetch = vi.fn(async () => {
      throw new Error('netz');
    });
    view = render(h(BoardChat));
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Chat' }).getAttribute('title')).toBe('Chat');
    view.unmount();

    globalThis.fetch = vi.fn(async () => ({ ok: false, json: async () => ({}) }));
    view = render(h(BoardChat));
    await act(async () => {});
    view.unmount();

    globalThis.fetch = vi.fn(async (_url, options) => {
      if (options?.method === 'POST') {
        return {
          ok: true,
          json: async () => ({
            notice: 'Ida ist online.',
            self: 'Max',
            online: [
              { id: 8, name: 'Ida' },
              { id: 9, name: ' ' },
            ],
            messages: [
              { id: 1, name: 'Max', at: '', text: 'Hallo' },
              { id: 2, name: 'Ida', at: '10:00', text: '😀' },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          notice: 1,
          messages: 'nein',
          self: 1,
          online: 'nein',
          typing: ['Ida', 'Bea'],
        }),
      };
    });
    view = render(h(BoardChat));
    await act(async () => {});
    const button = screen.getByRole('button', { name: 'Chat' });
    expect(button.className).not.toContain('is-live');
    fireEvent.click(button);
    await act(async () => {});
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Höhe anpassen' })).toBeTruthy();
    expect(document.body.classList.contains('modal-open')).toBe(true);
    expect(document.querySelector('.board-chat-log')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Schließen' })).toBeTruthy();
    expect(screen.getByText('Neue Nachricht:')).toBeTruthy();
    expect(screen.getByText('Noch keine Nachricht.')).toBeTruthy();
    const typing = screen.getByText('Ida und Bea schreiben...');
    expect(typing.className).toContain('board-chat-typing');
    expect(
      typing.compareDocumentPosition(document.querySelector('.board-chat-log')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(document.querySelector('.board-chat-dialog.is-android')).toBeNull();
    expect(screen.getByText(/Gerade online: —/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Senden' })).toBeNull();
    const field = screen.getByLabelText('Neue Nachricht:');
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(screen.queryByRole('button', { name: 'Smileys' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '😀' }));
    expect(field.value).toBe('😀');
    fireEvent.change(field, { target: { value: 'Hallo' } });
    fireEvent.keyDown(field, { key: 'a' });
    fireEvent.keyDown(field, { key: 'Enter', shiftKey: true });
    expect(field.value).toBe('Hallo');
    fireEvent.keyDown(field, { key: 'Enter' });
    await act(async () => {});
    expect(screen.getByText(/Hallo/)).toBeTruthy();
    expect(screen.queryByText('Ida und Bea schreiben...')).toBeNull();
    expect(screen.getByText('10:00')).toBeTruthy();
    expect(screen.getByText(/Gerade online: Max \(du\), Ida/)).toBeTruthy();
    expect(button.className).toContain('is-live');
    expect(button.getAttribute('title')).toContain('Ida ist online.');
    fireEvent.click(screen.getByRole('dialog'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.classList.contains('modal-open')).toBe(false);
    fireEvent.click(button);
    fireEvent.click(document.querySelector('.modal-backdrop'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(button);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    window.dispatchEvent(new Event('sv-open-chat'));
    await act(async () => {});
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    window.dispatchEvent(new CustomEvent('sv-open-chat', { detail: { draft: 'Hallo @Ida' } }));
    await act(async () => {});
    expect(screen.getByLabelText('Neue Nachricht:').value).toBe('Hallo @Ida');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    globalThis.fetch = vi.fn(async () => {
      throw new Error('netz');
    });
    fireEvent.click(button);
    fireEvent.change(screen.getByLabelText('Neue Nachricht:'), { target: { value: 'Bleibt' } });
    fireEvent.keyDown(screen.getByLabelText('Neue Nachricht:'), { key: 'Enter' });
    await act(async () => {});
    expect(screen.getByLabelText('Neue Nachricht:').value).toBe('Bleibt');

    globalThis.fetch = vi.fn(async () => ({ ok: false, json: async () => ({}) }));
    fireEvent.keyDown(screen.getByLabelText('Neue Nachricht:'), { key: 'Enter' });
    await act(async () => {});
    expect(screen.getByLabelText('Neue Nachricht:').value).toBe('Bleibt');
    fireEvent.click(button);
    expect(screen.queryByRole('dialog')).toBeNull();
    const agent = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      get: () => 'Mozilla/5.0 (Linux; Android 14)',
    });
    fireEvent.click(button);
    expect(document.querySelector('.board-chat-dialog.is-android')).toBeTruthy();
    if (agent) Object.defineProperty(navigator, 'userAgent', agent);
    view.unmount();
  });

  it('polls rarely while closed and slower while open', async () => {
    vi.useFakeTimers();
    try {
      globalThis.fetch = vi.fn(async () => ({
        ok: true,
        json: async () => ({ messages: [] }),
      }));
      const view = render(h(BoardChat));
      await act(async () => {});
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(29999);
      });
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(globalThis.fetch).toHaveBeenCalledTimes(2);
      fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
      await act(async () => {});
      const afterOpen = globalThis.fetch.mock.calls.length;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(9999);
      });
      expect(globalThis.fetch.mock.calls.length).toBe(afterOpen);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(globalThis.fetch.mock.calls.length).toBe(afterOpen + 1);
      view.unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it('pings while typing and keeps the signal off the message text', async () => {
    vi.useFakeTimers();
    try {
      globalThis.fetch = vi.fn(async () => ({
        ok: true,
        json: async () => ({ self: 'Max', typing: ['Anna'], messages: [] }),
      }));
      const view = render(h(BoardChat));
      await act(async () => {});
      fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
      await act(async () => {});
      const line = screen.getByText('Anna schreibt...');
      expect(line.className).toContain('board-chat-typing');
      expect(
        line.compareDocumentPosition(document.querySelector('.board-chat-log')) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      fireEvent.change(screen.getByLabelText('Neue Nachricht:'), { target: { value: 'Hallo' } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(400);
      });
      const ping = globalThis.fetch.mock.calls.find((call) => call[1]?.method === 'POST');
      expect(JSON.parse(ping[1].body)).toEqual({ typing: true });
      view.unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it('asks before a chat message is deleted', async () => {
    globalThis.fetch = vi.fn(async (_url, options) => {
      if (options?.method === 'DELETE') {
        return {
          ok: true,
          json: async () => ({ messages: [{ id: 2, name: 'Ida', at: '10:00', text: '😀' }] }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          selfId: 7,
          messages: [
            { id: 1, userId: 7, name: 'Max', at: '', text: 'Hallo' },
            { id: 2, userId: 8, name: 'Ida', at: '10:00', text: '😀' },
          ],
        }),
      };
    });
    const view = render(h(BoardChat));
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nachricht von Max löschen' }));
    expect(screen.getByText('Die Nachricht wirklich löschen?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByText('Die Nachricht wirklich löschen?')).toBeNull();
    expect(screen.getByText('Hallo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Nachricht von Max löschen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    await act(async () => {});
    expect(screen.queryByText('Hallo')).toBeNull();
    expect(screen.getByText('10:00')).toBeTruthy();
    const sent = globalThis.fetch.mock.calls.find((call) => call[1]?.method === 'DELETE');
    expect(JSON.parse(sent[1].body)).toEqual({ id: 1 });
    view.unmount();
  });

  it('colors a mention only when that given name exists', async () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        names: ['Ida', 'Anna Maria'],
        messages: [
          { id: 1, name: 'Max', at: '10:00', text: 'Hallo @ida. mail@ida.de @Zoe @Anna Maria!' },
        ],
      }),
    }));
    const view = render(h(BoardChat));
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
    const blue = [...document.querySelectorAll('.board-chat-log .text-primary')].map(
      (node) => node.textContent
    );
    expect(blue).toEqual(['@ida', '@Anna Maria']);
    expect(document.querySelector('.board-chat-log .text-primary').tagName).toBe('SPAN');
    expect(document.querySelector('.board-chat-log').textContent).toContain('mail@ida.de');
    expect(document.querySelector('.board-chat-log').textContent).toContain('@Zoe');
    expect(screen.getByLabelText('Neue Nachricht:').tagName).toBe('TEXTAREA');
    view.unmount();
  });
});

function account(overrides = {}) {
  return {
    id: 3,
    name: 'Max Mustermann',
    roleLabel: 'Beisitzer',
    canWrite: true,
    membersAccess: 'read',
    hasVoted: false,
    tokenActive: true,
    joinLink: false,
    ...overrides,
  };
}

function renderAdmin(props = {}) {
  return render(
    h(UserAdmin, {
      accounts: props.accounts || [account()],
      canAdminister: props.canAdminister ?? true,
      currentUserId: props.currentUserId ?? 3,
      tokenChanges: props.tokenChanges,
    })
  );
}

describe('UserAdmin', () => {
  it('opens for a hint and manages every kind of account', async () => {
    globalThis.__next.searchParams = new URLSearchParams('hinweis=benutzer');
    const accounts = [
      account(),
      account({
        id: 4,
        name: 'Ida Beispiel',
        roleLabel: '',
        canWrite: false,
        membersAccess: undefined,
        tokenActive: false,
        hasVoted: false,
        changesAccess: 'none',
        statsAccess: 'write',
      }),
      account({
        id: 5,
        name: 'Tim Wahl',
        canWrite: true,
        hasVoted: true,
        tokenActive: true,
        membersAccess: 'write',
      }),
      account({ id: 6, name: 'Beitritt', joinLink: true, tokenActive: false, roleLabel: 'Link' }),
      account({ id: 7, name: 'Link aktiv', joinLink: true, tokenActive: true }),
    ];
    const view = renderAdmin({ accounts, currentUserId: 4 });
    expect(screen.getByRole('dialog')).toBeTruthy();
    const userFolds = [...document.querySelectorAll('.modal-body > .d-flex .application-fold')];
    expect(userFolds.map((fold) => fold.querySelector('summary').textContent.trim())).toEqual([
      'Max Mustermann',
      'Ida Beispiel',
      'Tim Wahl',
      'Beitritt',
      'Link aktiv',
    ]);
    expect(userFolds.every((fold) => fold.open === false)).toBe(true);
    expect(screen.getByText(/konnte nicht gespeichert/)).toBeTruthy();
    expect(screen.getByText(/Noch kein Token/)).toBeTruthy();
    expect(screen.getByText('Hat bereits abgestimmt')).toBeTruthy();
    expect(screen.getByText(/Token deaktiviert/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Neuer Benutzer' })).toBeTruthy();
    expect(screen.getByText(/kein Zugang - der Tab wird nicht angezeigt/)).toBeTruthy();
    expect(
      screen.getByText(/Lesen - der Tab ist sichtbar aber Änderungen nicht möglich/)
    ).toBeTruthy();
    expect(screen.getByText(/Schreiben - darf Änderungen vornehmen/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Benutzer hinzufügen' })).toBeNull();
    expect(document.getElementById('applications-3')).toBeNull();
    expect(document.getElementById('changesAccess-4')).toBeNull();

    function openRights(id) {
      const button = screen
        .getAllByRole('button', { name: 'Rechte' })
        .find((entry) => entry.dataset.userId === String(id));
      fireEvent.click(button);
    }

    openRights(4);
    openRights(3);
    expect(screen.getAllByLabelText('Vorlagen').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Leserecht').length).toBeGreaterThan(0);
    expect(document.getElementById('changesAccess-4').value).toBe('none');
    expect(document.getElementById('statsAccess-4').value).toBe('read');
    expect(
      [...document.getElementById('changesAccess-3').options].map((option) => option.value)
    ).toEqual(['none', 'read']);
    expect(screen.getAllByLabelText('eMails')).toHaveLength(2);
    expect(document.getElementById('emailsAccess-4').value).toBe('read');
    expect(
      [...document.getElementById('emailsAccess-3').options].map((option) => option.value)
    ).toEqual(['none', 'read']);
    expect(
      [...document.getElementById('applications-3').options].map((option) => option.value)
    ).toEqual(['none', 'read', 'write']);
    expect(
      [...document.getElementById('documentsAccess-3').options].map((option) => option.value)
    ).toEqual(['none', 'read', 'write']);
    expect(
      [...document.getElementById('mailsAccess-3').options].map((option) => option.value)
    ).toEqual(['none', 'read', 'write']);

    fireEvent.change(document.getElementById('applications-3'), { target: { value: 'read' } });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('Gespeichert')).toBeTruthy();
    expect(globalThis.__next.router.refresh).toHaveBeenCalled();
    fireEvent.change(document.getElementById('documentsAccess-3'), { target: { value: 'write' } });
    await act(async () => {
      await Promise.resolve();
    });
    expect(actions.updateUserAccess.mock.calls.at(-1)[0].get('documentsAccess')).toBe('write');
    expect(actions.updateUserAccess.mock.calls.at(-1)[0].get('statsAccess')).toBe('read');
    fireEvent.change(document.getElementById('members-3'), { target: { value: 'none' } });
    await act(async () => {
      await Promise.resolve();
    });

    const first = deferred();
    actions.updateUserAccess.mockImplementationOnce(() => first.promise);
    actions.updateUserAccess.mockResolvedValueOnce(undefined);
    fireEvent.change(document.getElementById('applications-3'), { target: { value: 'write' } });
    fireEvent.change(document.getElementById('applications-3'), { target: { value: 'read' } });
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      first.resolve();
      await first.promise;
    });

    async function confirmToken(label, id) {
      const opener = screen
        .getAllByRole('button', { name: label })
        .find((button) => button.dataset.userId === String(id));
      fireEvent.click(opener);
      const action = document.querySelector(
        '.token-confirm-modal .modal-footer .btn-primary, .token-confirm-modal .modal-footer .btn-danger'
      );
      await act(async () => {
        fireEvent.click(action);
      });
    }
    const renewIda = screen
      .getAllByRole('button', { name: 'Neues Token' })
      .find((button) => button.dataset.userId === '4');
    fireEvent.click(renewIda);
    expect(screen.getByText(/neues Anmelde-Token für den Benutzer Ida Beispiel/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(actions.renewUserToken).not.toHaveBeenCalled();
    fireEvent.click(renewIda);
    fireEvent.click(document.querySelector('.token-confirm-backdrop'));
    expect(document.querySelector('.token-confirm-modal')).toBeNull();
    fireEvent.click(renewIda);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.querySelector('.token-confirm-modal')).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(renewIda);
    fireEvent.click(document.querySelector('.token-confirm-modal .modal-dialog'));
    expect(document.querySelector('.token-confirm-modal')).toBeTruthy();
    fireEvent.click(document.querySelector('.token-confirm-modal'));
    expect(document.querySelector('.token-confirm-modal')).toBeNull();
    fireEvent.click(renewIda);
    fireEvent.click(document.querySelector('.token-confirm-modal .btn-close'));
    expect(document.querySelector('.token-confirm-modal')).toBeNull();
    const deactivateTim = screen
      .getAllByRole('button', { name: 'Token deaktivieren' })
      .find((button) => button.dataset.userId === '5');
    fireEvent.click(deactivateTim);
    expect(screen.getByText(/Token von Benutzer Tim Wahl deaktiviert werden soll/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(actions.deactivateUserToken).not.toHaveBeenCalled();
    actions.renewUserToken.mockResolvedValueOnce({
      id: 4,
      name: 'Ida Beispiel',
      loginUrl: 'https://example.test/ida',
    });
    await confirmToken('Neues Token', 4);
    expect(screen.getByText(/Anmeldelink für Ida/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Anmeldelink kopieren' }));
    await act(async () => {
      await Promise.resolve();
    });
    await confirmToken('Token deaktivieren', 5);
    expect(screen.getByText(/Anmeldelink für Ida/)).toBeTruthy();
    actions.renewUserToken.mockResolvedValueOnce({
      id: 3,
      name: 'Max Mustermann',
      loginUrl: 'https://example.test/max',
      joinLink: false,
    });
    await confirmToken('Neues Token', 3);
    await confirmToken('Token deaktivieren', 3);
    expect(screen.queryByText(/Anmeldelink für Ida/)).toBeNull();

    actions.addUser.mockResolvedValueOnce({
      id: 8,
      name: 'Neu Mitglied',
      loginUrl: 'https://example.test/neu',
    });
    expect(document.querySelector('.user-email-field')).toBeTruthy();
    expect(document.getElementById('email-3').labels[0].textContent.trim()).toBe('E-Mail-Adresse');
    fireEvent.change(document.getElementById('email-3'), {
      target: { value: 'max@example.de' },
    });
    fireEvent.blur(document.getElementById('email-3'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(actions.updateUserEmail.mock.calls.at(-1)[0].get('email')).toBe('max@example.de');
    expect(actions.updateUserEmail.mock.calls.at(-1)[0].get('userId')).toBe('3');

    fireEvent.click(screen.getByRole('button', { name: 'Neuer Benutzer' }));
    expect(document.querySelector('.user-add-modal')).toBeTruthy();
    expect(document.querySelector('.user-add-modal .user-add-dialog')).toBeTruthy();
    expect(document.querySelector('.user-add-backdrop')).toBeTruthy();
    const addDetails = [...document.querySelectorAll('.user-add-modal details.join-disclosure')];
    expect(addDetails.map((entry) => entry.querySelector('summary')?.textContent.trim())).toEqual([
      'Rollen',
      'Rechte',
    ]);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Neu Mitglied' } });
    fireEvent.change(document.getElementById('userEmail'), {
      target: { value: 'neu@example.de' },
    });
    expect(screen.getByRole('checkbox', { name: 'Vorsitzende(r)' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Beisitzer im Vorstand' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Kassenprüfung' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Mitgliederverwaltung' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'stellvertretende(r) Vorsitzende(r)' }));
    expect(document.getElementById('documentsAccess').value).toBe('write');
    expect(document.getElementById('changesAccess').value).toBe('read');
    expect(document.getElementById('mailsAccess').value).toBe('write');
    expect(document.getElementById('emailsAccess').value).toBe('read');
    expect(
      [...document.getElementById('emailsAccess').options].map((option) => option.value)
    ).toEqual(['none', 'read']);
    expect(
      [...document.getElementById('applicationsAccess').options].map((option) => option.value)
    ).toEqual(['none', 'read', 'write']);
    expect(
      [...document.getElementById('documentsAccess').options].map((option) => option.value)
    ).toEqual(['none', 'read', 'write']);
    expect(
      [...document.getElementById('mailsAccess').options].map((option) => option.value)
    ).toEqual(['none', 'read', 'write']);
    expect(document.getElementById('statsAccess').value).toBe('read');
    fireEvent.change(document.getElementById('documentsAccess'), { target: { value: 'read' } });
    expect(document.getElementById('documentsAccess').value).toBe('read');
    fireEvent.click(screen.getByRole('checkbox', { name: 'stellvertretende(r) Vorsitzende(r)' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Kassenprüfung' }));
    expect(document.getElementById('documentsAccess').value).toBe('read');
    await submitForm(screen.getByRole('button', { name: 'Benutzer hinzufügen' }).form);
    expect(document.querySelector('.user-add-modal')).toBeNull();
    expect(screen.getByText(/Anmeldelink für Neu/)).toBeTruthy();
    fireEvent.click(document.querySelector('.token-link-backdrop'));
    actions.renewUserToken.mockResolvedValueOnce({
      id: 3,
      name: 'Max Mustermann',
      loginUrl: 'https://example.test/beitritt',
      joinLink: true,
    });
    await confirmToken('Neues Token', 3);
    expect(
      screen.getByText('Beitrittslink für neue Mitglieder. Er wird nur dieses eine Mal angezeigt.')
    ).toBeTruthy();
    fireEvent.click(document.querySelector('.token-link-backdrop'));
    fireEvent.click(screen.getByRole('button', { name: 'Neuer Benutzer' }));
    actions.addUser.mockResolvedValueOnce({
      id: 9,
      name: 'Zweite Person',
      loginUrl: 'https://example.test/zwei',
    });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Zweite Person' } });
    const roleCalls = actions.addUser.mock.calls.length;
    await submitForm(screen.getByRole('button', { name: 'Benutzer hinzufügen' }).form);
    expect(actions.addUser.mock.calls.length).toBe(roleCalls);
    expect(screen.getByText('Bitte mindestens eine Rolle auswählen.')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Schatzmeister' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Vorsitzende(r)' }));
    await submitForm(screen.getByRole('button', { name: 'Benutzer hinzufügen' }).form);
    const issuedModal = document.querySelector('.token-link-modal');
    expect(issuedModal).toBeTruthy();
    fireEvent.click(issuedModal);
    fireEvent.click(screen.getByRole('button', { name: 'Neuer Benutzer' }));
    actions.addUser.mockResolvedValueOnce({});
    await submitForm(screen.getByRole('button', { name: 'Benutzer hinzufügen' }).form);
    fireEvent.click(document.querySelector('.user-add-backdrop'));
    expect(document.querySelector('.user-add-modal')).toBeNull();
    actions.renewUserToken.mockResolvedValue({});
    await confirmToken('Neues Token', 3);
    expect(actions.renewUserToken).toHaveBeenCalled();
    actions.renewUserToken.mockResolvedValueOnce({
      id: 4,
      name: 'Ida Beispiel',
      loginUrl: 'https://example.test/beitritt',
      joinLink: true,
    });
    await confirmToken('Neues Token', 4);
    expect(
      screen.getByText('Beitrittslink für neue Mitglieder. Er wird nur dieses eine Mal angezeigt.')
    ).toBeTruthy();
    fireEvent.click(document.querySelector('.token-link-modal'));

    fireEvent.keyDown(document, { key: 'Enter' });
    const adminBackdrop = document.querySelector(
      '.modal-backdrop:not(.token-link-backdrop):not(.token-confirm-backdrop):not(.user-add-backdrop)'
    );
    if (adminBackdrop) fireEvent.click(adminBackdrop);
    fireEvent.click(screen.getByRole('button', { name: 'Benutzerverwaltung' }));
    fireEvent.click(screen.getByRole('dialog'));
    fireEvent.keyDown(document, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    globalThis.__next.searchParams = new URLSearchParams('hinweis=stimme');
    view.rerender(h(UserAdmin, { accounts, canAdminister: true, currentUserId: 3 }));
    expect(screen.getByText(/kann nicht entfernt werden/)).toBeTruthy();
    globalThis.__next.searchParams = new URLSearchParams('hinweis=anders');
    view.rerender(h(UserAdmin, { accounts, canAdminister: true, currentUserId: 3 }));
    view.unmount();
  });

  it('lets a member renew only their own token', async () => {
    globalThis.__next.searchParams = new URLSearchParams();
    renderAdmin({
      canAdminister: false,
      currentUserId: 4,
      accounts: [account(), account({ id: 4, name: 'Ida Beispiel', canWrite: false })],
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Benutzerverwaltung' }));
    expect(screen.getByText(/nur einmal angezeigt/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Neues Token' })).toHaveLength(1);
    actions.renewUserToken.mockResolvedValueOnce({
      id: 4,
      name: 'Ida Beispiel',
      loginUrl: 'https://example.test/ida',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Neues Token' }));
    await act(async () => {
      fireEvent.click(document.querySelector('.token-confirm-modal .modal-footer .btn-primary'));
    });
    expect(screen.getByText(/Anmeldelink für Ida/)).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText(/Anmeldelink für Ida/)).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
    actions.renewUserToken.mockResolvedValueOnce({
      id: 4,
      name: 'Ida Beispiel',
      loginUrl: 'https://example.test/ida',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Neues Token' }));
    await act(async () => {
      fireEvent.click(document.querySelector('.token-confirm-modal .modal-footer .btn-primary'));
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Schließen' }).at(-1));
    expect(screen.queryByText(/Anmeldelink für Ida/)).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
