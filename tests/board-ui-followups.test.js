/** @vitest-environment happy-dom */
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { redirected, useTestState } from './helpers.js';

vi.mock('../components/SectionTabs', () => ({
  default: () => h('nav', null, 'tabs'),
}));

vi.mock('../lib/auth', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getUser: vi.fn(async () => null),
    getBoardChromeUser: vi.fn(async () => null),
    boardUser: vi.fn(async () => null),
  };
});

import BoardToast from '../components/BoardToast.js';
import {
  boardCopy,
  boardFlashMessage,
  boardLanguages,
  normalizeBoardLanguage,
} from '../lib/board-i18n';
import {
  BOARD_FLASH_COOKIE,
  BOARD_FLASH_HEADER,
  redirectWithFlash,
  setBoardFlash,
  takeBoardFlash,
} from '../lib/board-flash';
import { listErrorLogs, listMailLogs } from '../lib/board-logs';
import BoardLayout from '../app/(board)/layout.js';
import { boardUser, getBoardChromeUser, getUser } from '../lib/auth';

useTestState();

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  getUser.mockResolvedValue(null);
  getBoardChromeUser.mockResolvedValue(null);
  boardUser.mockResolvedValue(null);
});

describe('board i18n helpers', () => {
  it('normalizes language and resolves flash copy', () => {
    expect(normalizeBoardLanguage('en')).toBe('en');
    expect(normalizeBoardLanguage('de')).toBe('de');
    expect(normalizeBoardLanguage('fr')).toBe('de');
    expect(boardLanguages).toHaveLength(2);
    expect(boardFlashMessage('de', 'recht')).toMatch(/Recht/);
    expect(boardFlashMessage('en', 'recht')).toMatch(/permission/i);
    expect(boardFlashMessage('de', 'vorlage')).toMatch(/Betreff und Text/);
    expect(boardFlashMessage('en', 'vorlage')).toMatch(/Subject and body/i);
    expect(boardFlashMessage('de', 'backup-zip-password')).toMatch(/BACKUP_ZIP_PASSWORD/);
    expect(boardFlashMessage('en', 'backup-zip-password')).toMatch(/BACKUP_ZIP_PASSWORD/);
    expect(boardFlashMessage('de', 'unbekannt')).toBe('unbekannt');
    expect(boardCopy('en').language).toBe('Language');
    expect(boardCopy('de').language).toBe('Sprache');
  });
});

describe('board flash cookie', () => {
  it('stores, takes without mutating cookies, and redirects with a cleaned path', async () => {
    await setBoardFlash('recht');
    expect(globalThis.__next.cookies.get(BOARD_FLASH_COOKIE)).toBe('recht');
    // takeBoardFlash must only read during RSC render (cookie clear is proxy's job).
    expect(await takeBoardFlash()).toBe('recht');
    expect(globalThis.__next.cookies.get(BOARD_FLASH_COOKIE)).toBe('recht');

    globalThis.__next.headers.set(BOARD_FLASH_HEADER, 'gespeichert');
    expect(await takeBoardFlash()).toBe('gespeichert');
    globalThis.__next.headers.delete(BOARD_FLASH_HEADER);

    const outcome = await redirected(() =>
      redirectWithFlash('/dokumente?sort=desc&hinweis=datei', 'datei')
    );
    expect(outcome.url).toBe('/dokumente?sort=desc');
    expect(globalThis.__next.cookies.get(BOARD_FLASH_COOKIE)).toBe('datei');
  });
});

describe('BoardToast', () => {
  it('shows a message and can be dismissed', () => {
    const view = render(h(BoardToast, { message: 'Gespeichert.' }));
    expect(screen.getByRole('status').textContent).toContain('Gespeichert.');
    fireEvent.click(screen.getByLabelText('Schließen'));
    expect(screen.queryByRole('status')).toBeNull();
    view.rerender(h(BoardToast, { message: 'Hinweis' }));
    expect(screen.getByRole('status').textContent).toContain('Hinweis');
  });
});

describe('board logs helpers', () => {
  it('lists error and mail rows', async () => {
    globalThis.__pg.query.mockImplementation(async (sql) => {
      if (String(sql).includes('FROM error_log')) {
        return {
          rows: [
            {
              id: 1,
              occurred_at: new Date('2026-03-01T10:00:00Z'),
              scope: 'mail',
              code: 'SMTP',
              message: 'fail',
              stack: 'stack',
            },
          ],
        };
      }
      if (String(sql).includes('FROM mail_log')) {
        return {
          rows: [
            {
              id: 2,
              occurred_at: new Date('2026-03-01T11:00:00Z'),
              purpose: 'welcome',
              outcome: 'ok',
              stage: 'send',
              smtp_code: '250',
              detail: 'ok',
              recipient_mask: 'a***@example.com',
            },
          ],
        };
      }
      return { rows: [], rowCount: 0 };
    });

    expect((await listErrorLogs(10))[0].scope).toBe('mail');
    expect((await listMailLogs(10))[0].purpose).toBe('welcome');
    expect((await listErrorLogs(0)).length).toBe(1);
    expect((await listMailLogs(9999)).length).toBe(1);
  });
});

describe('board layout toast', () => {
  it('renders flash toast for signed-in users without a language switcher', async () => {
    getBoardChromeUser.mockResolvedValue({
      id: 1,
      name: 'Mario',
      role_label: 'Vorsitzender',
      members_access: 'write',
      join_link: false,
    });
    globalThis.__next.cookies.set(BOARD_FLASH_COOKIE, 'gespeichert');

    const tree = await BoardLayout({ children: h('div', null, 'Inhalt') });
    const view = render(tree);
    expect(view.container.textContent).toContain('Inhalt');
    expect(screen.getByRole('status').textContent).toMatch(/Gespeichert/);
    expect(screen.queryByLabelText(/Sprache|Language/i)).toBeNull();
  });

  it('skips chrome when signed out', async () => {
    getBoardChromeUser.mockResolvedValue(null);
    const tree = await BoardLayout({ children: h('div', null, 'Gast') });
    const view = render(tree);
    expect(view.container.textContent).toContain('Gast');
    expect(screen.queryByLabelText(/Sprache|Language/i)).toBeNull();
  });
});
