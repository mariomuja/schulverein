// @vitest-environment happy-dom
import { createElement as h } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sendBoardMail = vi.hoisted(() => vi.fn());

vi.mock('../app/actions/mail', () => ({
  sendBoardMail,
}));

import ComposeMailProvider, { useComposeMail } from '../components/ComposeMailProvider.js';
import { useTestState } from './helpers.js';

useTestState();

function OpenProbe() {
  const compose = useComposeMail();
  return h('button', { type: 'button', onClick: () => compose.openNew() }, 'Neu');
}

beforeEach(() => {
  globalThis.__next.pathname = '/emails';
  sendBoardMail.mockReset();
  sendBoardMail.mockResolvedValue({ error: 'versand' });
});

afterEach(() => {
  cleanup();
});

describe('ComposeMailProvider', () => {
  it('blockiert das Senden ohne Betreff oder Text', async () => {
    render(h(ComposeMailProvider, { enabled: true }, h(OpenProbe)));
    fireEvent.click(screen.getByRole('button', { name: 'Neu' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Neue Mail');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.querySelector('.modal-footer')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Abbrechen' })).toBeNull();
    const send = screen.getByRole('button', { name: 'Senden' });
    expect(send.className).toContain('btn-primary');
    expect(send.className).toContain('w-100');
    expect(screen.getByLabelText('Betreff').className).not.toContain('is-invalid');
    expect(screen.getByLabelText('Text').className).not.toContain('is-invalid');

    fireEvent.click(send);
    const blocked = screen.getByRole('alert');
    expect(blocked.textContent).toBe('Bitte Betreff und Text ausfüllen.');
    expect(blocked.className).toContain('alert-danger');
    expect(blocked.className).toContain('text-break');
    expect(
      screen.getByLabelText('Text').compareDocumentPosition(blocked) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      blocked.compareDocumentPosition(screen.getByLabelText('Anhang')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(screen.getByLabelText('Betreff').className).toContain('is-invalid');
    expect(screen.getByLabelText('Betreff').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('Text').className).toContain('is-invalid');
    expect(screen.getByLabelText('Text').getAttribute('aria-invalid')).toBe('true');
    expect(sendBoardMail).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Betreff'), { target: { value: ' \t ' } });
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'Guten Tag' } });
    fireEvent.click(screen.getByRole('button', { name: 'Senden' }));
    expect(screen.getByRole('alert').textContent).toBe('Bitte Betreff und Text ausfüllen.');
    expect(screen.getByLabelText('Betreff').className).toContain('is-invalid');
    expect(screen.getByLabelText('Text').className).not.toContain('is-invalid');
    expect(screen.getByLabelText('Text').getAttribute('aria-invalid')).toBeNull();
    expect(sendBoardMail).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Betreff'), { target: { value: 'Einladung' } });
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: ' \n\t ' } });
    const file = screen.getByLabelText('Anhang');
    Object.defineProperty(file, 'files', {
      configurable: true,
      value: [new File(['%PDF'], 'beleg.pdf', { type: 'application/pdf' })],
    });
    fireEvent.change(file);
    const form = document.querySelector('form');
    form.noValidate = true;
    await act(async () => {
      form.requestSubmit(screen.getByRole('button', { name: 'Senden' }));
    });
    expect(screen.getByLabelText('Betreff').className).not.toContain('is-invalid');
    expect(screen.getByLabelText('Betreff').getAttribute('aria-invalid')).toBeNull();
    expect(screen.getByLabelText('Text').className).toContain('is-invalid');
    expect(sendBoardMail).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'Guten Tag' } });
    fireEvent.change(screen.getByLabelText('An'), { target: { value: '' } });
    await act(async () => {
      form.requestSubmit(screen.getByRole('button', { name: 'Senden' }));
    });
    expect(sendBoardMail).toHaveBeenCalledTimes(1);
    const sent = sendBoardMail.mock.calls[0][1];
    expect(sent.get('subject')).toBe('Einladung');
    expect(sent.get('body')).toBe('Guten Tag');
    expect(sent.get('to')).toBe('');
    expect(sent.get('cc')).toBe('');
    expect(sent.get('bcc')).toBe('');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('nicht gesendet');
    expect(screen.getByLabelText('Betreff').className).not.toContain('is-invalid');
    expect(screen.getByLabelText('Text').className).not.toContain('is-invalid');

    sendBoardMail.mockResolvedValueOnce({ error: 'text' });
    await act(async () => {
      form.requestSubmit(screen.getByRole('button', { name: 'Senden' }));
    });
    expect(sendBoardMail).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert').textContent).toBe('Bitte Betreff und Text ausfüllen.');
    expect(screen.getByLabelText('Betreff').className).toContain('is-invalid');
    expect(screen.getByLabelText('Text').className).toContain('is-invalid');
    expect(document.querySelector('.modal-footer')).toBeNull();
  });
});
