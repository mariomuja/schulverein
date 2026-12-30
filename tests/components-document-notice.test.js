// @vitest-environment happy-dom
import { createElement as h } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from './components-support.js';
import DocumentNotice from '../components/DocumentNotice.js';

vi.mock('react', async () => {
  const actual = await vi.importActual('react');
  const { applyReactFlags } = await import('./components-react-flags.js');
  return applyReactFlags(actual);
});

const actions = vi.hoisted(() => ({
  markDocumentNoticesSeen: vi.fn(),
}));

vi.mock('../app/actions/documents.js', () => actions);

beforeEach(() => {
  vi.useFakeTimers();
  actions.markDocumentNoticesSeen.mockReset();
  actions.markDocumentNoticesSeen.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('DocumentNotice', () => {
  it('zeigt den Dateilink zehn Sekunden und merkt den Hinweis', async () => {
    const files = [
      { id: 23, name: 'KSt Erklärung 2025.pdf' },
      { id: 24, name: 'KSt Erklärung 2025 Tätigkeitsbericht.pdf' },
    ];
    const view = render(h(DocumentNotice, { files }));
    const notice = document.querySelector("[data-notice='dokument']");
    expect(notice.className).toContain('alert-warning');
    expect(notice.className).toContain('document-notice');
    expect(screen.getByRole('link', { name: 'KSt Erklärung 2025.pdf' }).getAttribute('href')).toBe(
      '/dokumente?vorschau=23'
    );
    expect(
      screen.getByRole('link', { name: 'KSt Erklärung 2025 Tätigkeitsbericht.pdf' }).className
    ).toContain('document-notice-link');
    expect(screen.getAllByText(/Es wurde ein neues Dokument eingestellt:/)).toHaveLength(2);
    await act(async () => {});
    expect(actions.markDocumentNoticesSeen).toHaveBeenCalledWith([23, 24]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(9999);
    });
    expect(document.querySelector("[data-notice='dokument']")).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(document.querySelector("[data-notice='dokument']")).toBeNull();
    view.unmount();

    render(h(DocumentNotice, { files: [] }));
    expect(document.querySelector("[data-notice='dokument']")).toBeNull();
  });
});
