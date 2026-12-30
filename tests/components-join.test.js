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
  AT_IBAN,
  CH_IBAN,
  DE_IBAN,
  deferred,
  freezeNullRefs,
  GB_IBAN,
  installBrowser,
} from './components-support.js';
import JoinFeedback from '../components/JoinFeedback.js';
import JoinLocationNotice from '../components/JoinLocationNotice.js';
import JoinForm, { JoinResendButton } from '../components/JoinForm.js';
import JoinImpressum from '../components/JoinImpressum.js';
import JoinLanguage from '../components/JoinLanguage.js';
import AltchaCheck from '../components/AltchaCheck.js';
import JoinScope from '../components/JoinScope.js';

const altchaGate = vi.hoisted(() => ({ hold: null }));
const joinChallenge = { algorithm: 'SHA-256', parameters: { nonce: 'n' } };

vi.mock('altcha', () => {
  const finish = () => {
    if (typeof customElements !== 'undefined' && !customElements.get('altcha-widget')) {
      class AltchaWidget extends HTMLElement {
        configure(options) {
          this.options = options;
        }
      }
      customElements.define('altcha-widget', AltchaWidget);
    }
    return {};
  };
  if (altchaGate.hold) return altchaGate.hold.then(finish);
  return finish();
});

vi.mock('altcha/i18n/all', () => ({}));

const actions = vi.hoisted(() => ({
  lookupBank: vi.fn(),
  submitJoin: vi.fn(),
  submitJoinFeedback: vi.fn(),
  reportJoinFailure: vi.fn(),
  lockJoinSession: vi.fn(),
}));

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useFormStatus: () => globalThis.__formStatus ?? { pending: false },
  };
});

vi.mock('../app/actions/join', () => actions);
vi.mock('../app/actions/session', () => actions);

useTestState();

const copy = {
  angaben: 'angaben',
  nameform: 'nameform',
  emailInvalid: 'email-invalid',
  ibanInvalid: 'iban-invalid',
  bankMissing: 'bank-missing',
  bicInvalid: 'bic-invalid',
  mailFail: 'mail-fail',
  rate: 'rate',
  disposable: 'disposable',
  minimum: 'minimum',
  human: 'human',
  rejected: 'rejected',
  checking: 'checking',
  sent: 'sent-ok',
  javascript: 'javascript',
  accountHolder: 'Kontoinhaber',
  accountHolderHint: 'hint-name',
  email: 'E-Mail',
  emailHint: 'hint-email',
  contribution: 'Beitrag',
  otherAmount: 'Anderer Betrag',
  amountLabel: 'Betrag',
  ibanHelpLabel: 'Hilfe IBAN',
  ibanHelp: 'iban-hilfe',
  ibanHint: 'iban-hint',
  bankLooking: 'bank-looking',
  bank: 'Bank',
  bicLabel: 'BIC',
  bicHint: 'bic-hint',
  submit: 'Senden',
  submitting: 'Sendet',
  feedbackEmpty: 'leer-text',
  feedbackLong: 'lang-text',
  feedbackRate: 'rate-text',
  feedbackMail: 'mail-text',
  feedbackTitle:
    'Hat hier etwas nicht funktioniert? Bitte schicke uns etwas Feedback - ganz lieben Dank!',
  feedbackLabel: 'Nachricht',
  feedbackSending: 'Sendet Feedback',
  feedbackSend: 'Feedback senden',
  feedbackThanks: 'Danke',
  dir: 'ltr',
  impressum: 'Impressum',
  privacy: 'Datenschutz',
  impressumClose: 'Hinweis schliessen',
  impressumLaw: 'Gesetz',
  impressumName: 'Verein',
  impressumStreet: 'Strasse',
  impressumCity: 'Stadt',
  impressumEmailLabel: 'E-Mail',
  impressumEmail: 'verein@example.com',
  impressumRegister: 'Register',
  impressumRepresentative: 'Vorstand',
  impressumResponsible: 'Verantwortlich',
  privacy1: 'P1',
  privacy2: 'P2',
  privacy3: 'P3',
  privacy4: 'P4',
};

const languages = [
  { id: 'de', label: 'Deutsch' },
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Francais' },
];

let restoreBrowser = () => {};
const formGet = FormData.prototype.get;

beforeEach(() => {
  restoreBrowser = installBrowser();
  for (const fn of Object.values(actions)) fn.mockReset();
  actions.lookupBank.mockResolvedValue({ name: 'VR Bank' });
  actions.submitJoin.mockResolvedValue({ ok: true });
  actions.submitJoinFeedback.mockResolvedValue({ ok: true });
  actions.reportJoinFailure.mockResolvedValue({ ok: true });
  actions.lockJoinSession.mockResolvedValue({ moved: false });
  globalThis.__formStatus = { pending: false };
  globalThis.__next.pathname = '/beitritt';
  globalThis.__next.searchParams = new URLSearchParams();
});

afterEach(() => {
  cleanup();
  FormData.prototype.get = formGet;
  restoreBrowser();
});

function renderForm(props = {}) {
  return render(
    h(JoinForm, {
      ticket: { issued: '1', nonce: 'n', seal: 's' },
      copy,
      lang: 'de',
      challenge: null,
      ...props,
    })
  );
}

function setField(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function submitJoinForm() {
  const form = document.querySelector('form');
  form.noValidate = true;
  const button = [...form.querySelectorAll('button')].find((item) => item.type === 'submit');
  expect(button.disabled).toBe(false);
  await act(async () => {
    form.requestSubmit(button);
  });
}

async function fillBase({
  iban = DE_IBAN,
  email = 'ada@example.com',
  name = 'Ada Lovelace',
  amount = null,
} = {}) {
  setField(copy.accountHolder, name);
  setField(copy.email, email);
  fireEvent.blur(screen.getByLabelText(copy.email));
  if (amount != null) {
    fireEvent.click(screen.getByLabelText(copy.otherAmount));
    setField(copy.amountLabel, amount);
  }
  setField('IBAN', iban);
  fireEvent.blur(screen.getByLabelText('IBAN'));
  await act(async () => {
    await Promise.resolve();
  });
}

describe('JoinScope', () => {
  it('reloads when the session moves and ignores a second run', async () => {
    globalThis.__reactFlags.doubleEffect = true;
    actions.lockJoinSession.mockResolvedValueOnce({ moved: true });
    render(h(JoinScope));
    await act(async () => {
      await Promise.resolve();
    });
    expect(window.location.reload).toHaveBeenCalled();
    expect(actions.lockJoinSession).toHaveBeenCalledTimes(1);
    globalThis.__reactFlags.doubleEffect = false;
  });

  it('stays quiet when nothing moves or the call fails', async () => {
    actions.lockJoinSession.mockResolvedValueOnce({ moved: false });
    const view = render(h(JoinScope));
    await act(async () => {
      await Promise.resolve();
    });
    expect(window.location.reload).not.toHaveBeenCalled();
    view.unmount();
    actions.lockJoinSession.mockResolvedValueOnce(undefined);
    const empty = render(h(JoinScope));
    await act(async () => {
      await Promise.resolve();
    });
    expect(window.location.reload).not.toHaveBeenCalled();
    empty.unmount();
    actions.lockJoinSession.mockResolvedValueOnce(null);
    const nil = render(h(JoinScope));
    await act(async () => {
      await Promise.resolve();
    });
    expect(window.location.reload).not.toHaveBeenCalled();
    nil.unmount();
    actions.lockJoinSession.mockRejectedValueOnce(new Error('x'));
    render(h(JoinScope));
    await act(async () => {
      await Promise.resolve();
    });
    expect(window.location.reload).not.toHaveBeenCalled();
  });
});

describe('JoinLanguage', () => {
  it('chooses a language from the pointer and the keyboard', () => {
    globalThis.__next.searchParams = new URLSearchParams('foo=1&sprache=en');
    const view = render(h(JoinLanguage, { label: 'Sprache', languages }));
    const button = screen.getByRole('button', { name: 'Sprache: English' });
    fireEvent.keyDown(button, { key: 'a' });
    fireEvent.keyDown(button, { key: 'ArrowDown' });
    const list = screen.getByRole('listbox', { name: 'Sprache' });
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    fireEvent.keyDown(list, { key: 'ArrowUp' });
    fireEvent.keyDown(list, { key: 'Home' });
    fireEvent.keyDown(list, { key: 'End' });
    fireEvent.keyDown(list, { key: 'a' });
    fireEvent.keyDown(list, { key: 'Enter' });
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith('/beitritt?foo=1&sprache=fr');
    fireEvent.click(button);
    fireEvent.click(button);
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('option', { name: 'Deutsch' }));
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith('/beitritt?foo=1');
    fireEvent.click(button);
    fireEvent.mouseDown(button);
    expect(screen.getByRole('listbox')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.keyDown(screen.getByRole('listbox'), { key: ' ' });
    fireEvent.keyDown(button, { key: ' ' });
    fireEvent.mouseEnter(screen.getByRole('option', { name: 'English' }));
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.keyDown(button, { key: 'ArrowUp' });
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Tab' });
    expect(screen.queryByRole('listbox')).toBeNull();
    view.rerender(
      h(JoinLanguage, { label: 'Sprache', languages: [{ id: 'en', label: 'English' }] })
    );
    globalThis.__next.searchParams = new URLSearchParams('sprache=xx');
    view.rerender(
      h(JoinLanguage, { label: 'Sprache', languages: [{ id: 'en', label: 'English' }] })
    );
    expect(screen.getByRole('button', { name: 'Sprache: English' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sprache: English' }));
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'ArrowUp' });
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'ArrowDown' });
  });

  it('drops the query when German is the only change', () => {
    globalThis.__next.pathname = '/accession';
    render(h(JoinLanguage, { label: 'Sprache', languages }));
    fireEvent.click(screen.getByRole('button', { name: 'Sprache: Deutsch' }));
    fireEvent.click(screen.getByRole('option', { name: 'Deutsch' }));
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith('/beitritt');
  });

  it('moves from a language that disappeared', () => {
    const view = render(h(JoinLanguage, { label: 'Sprache', languages }));
    fireEvent.click(screen.getByRole('button'));
    fireEvent.mouseEnter(screen.getByRole('option', { name: 'English' }));
    view.rerender(
      h(JoinLanguage, { label: 'Sprache', languages: [{ id: 'de', label: 'Deutsch' }] })
    );
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'ArrowDown' });
    expect(screen.getByRole('option', { name: 'Deutsch' }).className).toContain('is-active');
  });
});

const feedbackAddressError =
  'Bitte gib deine Mail-Adresse ein, damit wir dich zu deinem Feedback erreichen können.';

describe('JoinFeedback', () => {
  it('shows every result and the pending label', async () => {
    const gate = deferred();
    actions.submitJoinFeedback.mockReturnValueOnce(gate.promise);
    render(h(JoinFeedback, { copy }, h('p', null, 'Kind')));
    expect(screen.getByText('Kind')).toBeTruthy();
    const box = document.querySelector('details.join-feedback');
    expect(box.open).toBe(false);
    expect(box.querySelector('summary').textContent).toBe('Feedback');
    const hint = screen.getByText(copy.feedbackTitle);
    expect(box.contains(hint)).toBe(true);
    expect(hint.closest('summary')).toBeNull();
    const text = box.querySelector('textarea');
    const mail = box.querySelector("input[name='email']");
    expect(hint.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(text.compareDocumentPosition(mail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(box.contains(screen.getByLabelText('Nachricht'))).toBe(true);
    expect(box.contains(screen.getByLabelText('eMail-Adresse'))).toBe(true);
    fireEvent.change(screen.getByLabelText('Nachricht'), { target: { value: 'Hallo' } });
    fireEvent.change(screen.getByLabelText('eMail-Adresse'), {
      target: { value: 'feedback@example.com' },
    });
    const form = document.querySelector('form');
    form.noValidate = true;
    const button = () =>
      [...form.querySelectorAll('button')].find((item) => item.type === 'submit');
    await act(async () => {
      form.requestSubmit(button());
    });
    expect(screen.getByRole('button', { name: 'Sendet Feedback' }).disabled).toBe(true);
    await act(async () => {
      gate.resolve({ ok: true });
      await gate.promise;
    });
    expect(screen.getByText('Danke')).toBeTruthy();

    for (const error of ['leer', 'lang', 'rate', 'mail', 'recht', 'sonst', undefined]) {
      actions.submitJoinFeedback.mockResolvedValueOnce(error ? { error } : undefined);
      button().disabled = false;
      await act(async () => {
        form.requestSubmit(button());
      });
    }
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('blocks empty and invalid addresses and sends a valid one', async () => {
    render(h(JoinFeedback, { copy }));
    const feedback = screen.getByLabelText('Nachricht');
    const email = screen.getByLabelText('eMail-Adresse');
    const form = email.closest('form');
    const button = () =>
      [...form.querySelectorAll('button')].find((item) => item.type === 'submit');
    expect(feedback.compareDocumentPosition(email) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(email.compareDocumentPosition(button()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(email.className).toContain('w-100');
    expect(email.closest('.d-flex')).toBeNull();
    fireEvent.change(feedback, { target: { value: 'Hallo' } });

    await act(async () => {
      form.requestSubmit(button());
    });
    expect(actions.submitJoinFeedback).not.toHaveBeenCalled();
    expect(email.className).toContain('is-invalid');
    expect(screen.getByRole('alert').textContent).toBe(feedbackAddressError);

    fireEvent.change(email, { target: { value: '   ' } });
    await act(async () => {
      form.requestSubmit(button());
    });
    expect(actions.submitJoinFeedback).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe(feedbackAddressError);

    fireEvent.change(email, { target: { value: 'kein' } });
    await act(async () => {
      form.requestSubmit(button());
    });
    expect(actions.submitJoinFeedback).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe(feedbackAddressError);

    fireEvent.change(email, { target: { value: 'feedback@example.com' } });
    actions.submitJoinFeedback.mockResolvedValueOnce({ ok: true });
    await act(async () => {
      form.requestSubmit(button());
    });
    expect(actions.submitJoinFeedback).toHaveBeenCalledTimes(1);
    expect(actions.submitJoinFeedback.mock.calls[0][0].get('email')).toBe('feedback@example.com');
    expect(screen.getByText('Danke')).toBeTruthy();

    actions.submitJoinFeedback.mockResolvedValueOnce({ error: 'adresse' });
    await act(async () => {
      form.requestSubmit(button());
    });
    expect(screen.getByRole('alert').textContent).toBe(feedbackAddressError);
    expect(email.className).toContain('is-invalid');
  });
});

describe('JoinImpressum', () => {
  it('opens both notices and returns focus', () => {
    render(h(JoinImpressum, { copy, lang: 'de' }));
    const impressum = screen.getByRole('button', { name: 'Impressum' });
    const privacy = screen.getByRole('button', { name: 'Datenschutz' });
    fireEvent.click(impressum);
    expect(screen.getByRole('dialog').textContent).toContain('Gesetz');
    expect(screen.getByRole('link', { name: 'verein@example.com' }).getAttribute('href')).toBe(
      'mailto:verein@example.com'
    );
    fireEvent.click(screen.getByRole('dialog'));
    fireEvent.keyDown(document, { key: 'Enter' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(privacy);
    expect(screen.getByText('P1')).toBeTruthy();
    fireEvent.click(document.querySelector('.join-impressum-backdrop'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(impressum);
    fireEvent.click(screen.getByRole('button', { name: 'Hinweis schliessen' }));
    expect(document.body.classList.contains('modal-open')).toBe(false);
    fireEvent.click(privacy);
    fireEvent.click(document.querySelector('.join-impressum-modal'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('AltchaCheck', () => {
  function check(props = {}) {
    return h(AltchaCheck, {
      challenge: joinChallenge,
      resetKey: 0,
      failedText: 'fehl',
      onPayload: vi.fn(),
      ...props,
    });
  }

  it('renders nothing without a challenge', () => {
    const view = render(check({ challenge: null }));
    expect(view.container.textContent).toBe('');
  });

  it('ignores a widget that resolves after unmount', async () => {
    let release;
    altchaGate.hold = new Promise((resolve) => {
      release = resolve;
    });
    const view = render(check());
    view.unmount();
    release();
    await act(async () => {
      await altchaGate.hold;
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(document.querySelector('altcha-widget')).toBeNull();
  });

  it('returns before rendering when the holder is missing', async () => {
    const release = await freezeNullRefs(1);
    const view = render(check());
    expect(screen.queryByRole('alert')).toBeNull();
    view.unmount();
    release();
  });

  it('reports the payload and ignores late events', async () => {
    const onPayload = vi.fn();
    const view = render(check({ onPayload }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const widget = document.querySelector('altcha-widget');
    const help = document.querySelector('.join-check .join-help-bubble');
    expect(help.textContent).toContain('Prüfung in dieser Website');
    expect(help.closest('.join-help-end')).toBeNull();
    expect(widget.getAttribute('language')).toBe('de');
    expect(widget.getAttribute('configuration')).toContain('hideFooter');
    act(() =>
      widget.dispatchEvent(
        new CustomEvent('statechange', { detail: { state: 'verified', payload: '' } })
      )
    );
    expect(onPayload).not.toHaveBeenCalled();
    act(() => widget.dispatchEvent(new CustomEvent('statechange', {})));
    act(() =>
      widget.dispatchEvent(new CustomEvent('statechange', { detail: { state: 'verifying' } }))
    );
    act(() => widget.dispatchEvent(new CustomEvent('statechange', { detail: { state: 'error' } })));
    expect(onPayload).toHaveBeenCalledWith('');
    expect(screen.getByRole('alert').textContent).toBe('fehl');
    const next = vi.fn();
    view.rerender(check({ onPayload: next, resetKey: 0 }));
    act(() =>
      widget.dispatchEvent(
        new CustomEvent('statechange', { detail: { state: 'verified', payload: 'neu' } })
      )
    );
    expect(next).toHaveBeenCalledWith('neu');
    view.rerender(check({ lang: 'es', onPayload: next, resetKey: 1 }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const replaced = document.querySelector('altcha-widget');
    expect(replaced.getAttribute('language')).toBe('es-es');
    view.rerender(check({ lang: 'xx', onPayload: next, resetKey: 2 }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const fallback = document.querySelector('altcha-widget');
    expect(fallback.getAttribute('language')).toBe('de');
    act(() =>
      fallback.dispatchEvent(
        new CustomEvent('statechange', { detail: { state: 'expired', payload: 'old' } })
      )
    );
    expect(next).toHaveBeenCalledWith('');
    expect(screen.getByRole('alert')).toBeTruthy();
    view.unmount();
    act(() =>
      fallback.dispatchEvent(
        new CustomEvent('statechange', { detail: { state: 'verified', payload: 'late' } })
      )
    );
    expect(next).toHaveBeenCalledTimes(2);
  });
});

describe('JoinLocationNotice', () => {
  it('zeigt den Hinweis auf Deutsch und Englisch', () => {
    render(h(JoinLocationNotice));
    expect(
      screen.getByText('Diese Seite ist für deinen Aufenthaltsort leider nicht verfügbar.')
    ).toBeTruthy();
    expect(
      screen.getByText('This page is unfortunately not available for your location.')
    ).toBeTruthy();
  });
});

describe('JoinForm', () => {
  it('sends a valid German contribution and updates the seal', async () => {
    const view = renderForm();
    expect(screen.queryByText(/einen Fehler behoben/)).toBeNull();
    expect(document.querySelector('input[name=client]')).toBeTruthy();
    expect(document.querySelector('noscript')).toBeTruthy();
    await fillBase();
    expect(screen.getByText('VR Bank')).toBeTruthy();
    view.rerender(
      h(JoinForm, {
        ticket: { issued: '2', nonce: 'm', seal: 't' },
        copy,
        lang: 'de',
        challenge: null,
      })
    );
    expect(document.querySelector('input[name=issued]').value).toBe('2');
    await submitJoinForm();
    expect(actions.submitJoin).toHaveBeenCalled();
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith('/beitritt?hinweis=gesendet');
    expect(screen.getByRole('status').textContent).toBe('sent-ok');
  });

  it('keeps another language in the address', async () => {
    globalThis.__next.pathname = '/accession';
    actions.submitJoin.mockResolvedValueOnce({ ok: true });
    renderForm({ lang: 'en' });
    await fillBase({ iban: AT_IBAN });
    await submitJoinForm();
    expect(globalThis.__next.router.replace).toHaveBeenCalledWith(
      '/beitritt?hinweis=gesendet&sprache=en'
    );
  });

  it('shows the bank lookup, a missing bank, and a stale response', async () => {
    const first = deferred();
    const second = deferred();
    actions.lookupBank.mockImplementationOnce(() => first.promise);
    renderForm();
    setField('IBAN', DE_IBAN);
    expect(screen.getByText('bank-looking')).toBeTruthy();
    actions.lookupBank.mockImplementationOnce(() => second.promise);
    setField('IBAN', `${DE_IBAN} `);
    await act(async () => {
      second.resolve(null);
      await second.promise;
    });
    expect(screen.getByText('bank-missing')).toBeTruthy();
    await act(async () => {
      first.resolve({ name: 'Alt' });
      await first.promise;
    });
    expect(screen.queryByText('Alt')).toBeNull();

    const failed = deferred();
    const later = deferred();
    actions.lookupBank.mockImplementationOnce(() => failed.promise);
    setField('IBAN', DE_IBAN);
    actions.lookupBank.mockImplementationOnce(() => later.promise);
    setField('IBAN', 'DE89370400440532013000');
    await act(async () => {
      later.resolve({ name: 'Neu' });
      await later.promise;
    });
    await act(async () => {
      failed.reject(new Error('alt'));
      await failed.promise.catch(() => {});
    });
    expect(screen.getByText('Neu')).toBeTruthy();

    actions.lookupBank.mockRejectedValueOnce(new Error('weg'));
    setField('IBAN', DE_IBAN);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('bank-missing')).toBeTruthy();
  });

  it('checks the amount, the name, the mail, and the IBAN field', async () => {
    renderForm();
    fireEvent.click(screen.getByLabelText(copy.otherAmount));
    setField(copy.amountLabel, '');
    setField(copy.amountLabel, '10');
    expect(screen.getByRole('alert').textContent).toContain('minimum');
    setField(copy.amountLabel, 'abc');
    setField(copy.amountLabel, '1000,01');
    setField(copy.amountLabel, '30');
    expect(screen.queryByText('minimum')).toBeNull();
    fireEvent.click(screen.getByLabelText('25 €'));
    expect(screen.queryByLabelText(copy.amountLabel)).toBeNull();

    const name = screen.getByLabelText(copy.accountHolder);
    name.removeAttribute('maxLength');
    fireEvent.change(name, { target: { value: 'A'.repeat(171) } });
    expect(screen.getByText('nameform')).toBeTruthy();
    fireEvent.change(name, { target: { value: 'Ada Lovelace' } });

    const email = screen.getByLabelText(copy.email);
    fireEvent.change(email, { target: { value: 'ada@mailinator.com' } });
    expect(screen.getByText('disposable')).toBeTruthy();
    fireEvent.change(email, { target: { value: 'ada@example.com' } });
    fireEvent.blur(email, { target: { value: '' } });
    fireEvent.blur(email, { target: { value: 'ungueltig' } });
    expect(screen.getByText('email-invalid')).toBeTruthy();
    fireEvent.change(email, { target: { value: 'ada@example.com' } });
    fireEvent.blur(email);

    setField('IBAN', 'D');
    expect(screen.queryByText('iban-invalid')).toBeNull();
    fireEvent.blur(screen.getByLabelText('IBAN'));
    expect(screen.getByText('iban-invalid')).toBeTruthy();
    setField('IBAN', '12');
    expect(screen.getByText('iban-invalid')).toBeTruthy();
    setField('IBAN', DE_IBAN);
    await act(async () => {
      await Promise.resolve();
    });

    setField('IBAN', CH_IBAN);
    expect(screen.queryByLabelText(copy.bicLabel)).toBeNull();
  });

  it('blocks the submit for each guard and for a second click', async () => {
    const gate = deferred();
    actions.submitJoin.mockReturnValueOnce(gate.promise);
    renderForm();
    await fillBase();
    const form = document.querySelector('form');
    form.noValidate = true;
    const button = form.querySelector('button[type="submit"]');
    await act(async () => {
      form.requestSubmit(button);
    });
    await act(async () => {
      form.requestSubmit(button);
    });
    expect(actions.submitJoin).toHaveBeenCalledTimes(1);
    await act(async () => {
      gate.resolve({ ok: false, error: 'rate', reload: true });
      await gate.promise;
    });
    expect(screen.getByText('rate')).toBeTruthy();
    expect(globalThis.__next.router.refresh).toHaveBeenCalled();
  });

  async function solveJoin() {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    const widget = document.querySelector('altcha-widget');
    await act(async () => {
      widget.dispatchEvent(
        new CustomEvent('statechange', { detail: { state: 'verified', payload: 'human-payload' } })
      );
    });
  }

  it('maps server errors and a thrown action', async () => {
    renderForm({ challenge: joinChallenge });
    await fillBase({ iban: GB_IBAN });
    expect(screen.queryByLabelText(copy.bicLabel)).toBeNull();
    await solveJoin();

    for (const error of ['email', 'iban', 'bank', 'mensch', 'unbekannt']) {
      actions.submitJoin.mockResolvedValueOnce(
        error === 'unbekannt' ? {} : { error, reload: false }
      );
      await submitJoinForm();
      if (error === 'mensch') await solveJoin();
    }
    expect(screen.getByRole('alert')).toBeTruthy();
    actions.submitJoin.mockRejectedValueOnce(new Error('kaputt'));
    await submitJoinForm();
    expect(screen.getByText('angaben')).toBeTruthy();
    actions.submitJoin.mockResolvedValueOnce(undefined);
    await submitJoinForm();
    expect(screen.getByText('angaben')).toBeTruthy();
  });

  it('reaches the action checks when the form data differs', async () => {
    let phase = 'holder';
    let emailReads = 0;
    FormData.prototype.get = function patched(key) {
      const value = formGet.call(this, key);
      if (phase === 'holder' && key === 'accountHolder') return '';
      if (phase === 'disposable' && key === 'email') {
        emailReads += 1;
        if (emailReads > 1) return 'ada@mailinator.com';
      }
      if (phase === 'invalid' && key === 'email') {
        emailReads += 1;
        if (emailReads > 1) return 'not-an-email';
      }
      if (phase === 'token' && key === 'altcha') return '   ';
      return value;
    };
    renderForm({ challenge: joinChallenge });
    await fillBase();
    await solveJoin();
    await submitJoinForm();
    expect(screen.getByText('nameform')).toBeTruthy();
    phase = 'disposable';
    emailReads = 0;
    await submitJoinForm();
    expect(screen.getAllByText('disposable').length).toBeGreaterThan(0);
    phase = 'invalid';
    emailReads = 0;
    await submitJoinForm();
    expect(screen.getAllByText('email-invalid').length).toBeGreaterThan(0);
    phase = 'token';
    await submitJoinForm();
    expect(screen.getByText('human')).toBeTruthy();
  });

  it('shows the human check and an empty failure text', async () => {
    renderForm({ challenge: joinChallenge, copy: { ...copy, nameform: '' } });
    await fillBase();
    await submitJoinForm();
    expect(screen.getByText('human')).toBeTruthy();
    await solveJoin();
    FormData.prototype.get = function patched(key) {
      if (key === 'accountHolder') return '';
      return formGet.call(this, key);
    };
    await submitJoinForm();
    expect(screen.queryByRole('alert')).toBeNull();
    FormData.prototype.get = formGet;
    const name = screen.getByLabelText(copy.accountHolder);
    name.removeAttribute('maxLength');
    fireEvent.change(name, { target: { value: 'A'.repeat(171) } });
    await submitJoinForm();
    expect(screen.getByRole('alert').textContent).toBe('');
    fireEvent.change(screen.getByLabelText(copy.email), {
      target: { value: 'ada@mailinator.com' },
    });
    fireEvent.change(name, { target: { value: 'Ada Lovelace' } });
    await submitJoinForm();
    expect(screen.getAllByText('disposable').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText(copy.email), { target: { value: 'ada@example.com' } });
    setField('IBAN', AT_IBAN);
    actions.lookupBank.mockImplementationOnce(() => new Promise(() => {}));
    setField('IBAN', DE_IBAN);
    await submitJoinForm();
    expect(screen.getAllByText('checking').length).toBeGreaterThan(0);
  });

  it('reports a missing German bank from the form', async () => {
    renderForm();
    await fillBase({ iban: CH_IBAN });
    expect(screen.queryByLabelText(copy.bicLabel)).toBeNull();
    actions.lookupBank.mockResolvedValueOnce(null);
    await fillBase({ iban: DE_IBAN });
    await submitJoinForm();
    expect(screen.getAllByText('bank-missing').length).toBeGreaterThan(0);
    setField(copy.email, 'nein');
    await submitJoinForm();
    expect(screen.getAllByText('email-invalid').length).toBeGreaterThan(0);
    setField(copy.email, 'ada@example.com');
    setField('IBAN', 'keine-iban');
    await submitJoinForm();
    expect(screen.getAllByText('iban-invalid').length).toBeGreaterThan(0);
  });

  it('sends one client block with the feedback address and leaves server errors to the action', async () => {
    render(
      h(
        'div',
        null,
        h(JoinForm, {
          ticket: { issued: '1', nonce: 'n', seal: 's' },
          copy,
          lang: 'de',
          challenge: null,
        }),
        h(JoinFeedback, { copy })
      )
    );
    await fillBase();
    fireEvent.change(screen.getByLabelText('Nachricht'), { target: { value: 'Hilfe' } });
    fireEvent.change(screen.getByLabelText('eMail-Adresse'), {
      target: { value: 'feedback@example.com' },
    });
    setField(copy.email, 'nein');
    await submitJoinForm();
    expect(actions.submitJoin).not.toHaveBeenCalled();
    expect(actions.reportJoinFailure).toHaveBeenCalledTimes(1);
    const sent = actions.reportJoinFailure.mock.calls[0][0];
    expect(sent.get('failureCode')).toBe('email');
    expect(sent.get('email')).toBe('nein');
    expect(sent.get('feedback')).toBe('Hilfe');
    expect(sent.get('feedbackEmail')).toBe('feedback@example.com');
    expect(screen.getAllByText('email-invalid').length).toBeGreaterThan(0);

    actions.reportJoinFailure.mockClear();
    actions.submitJoin.mockResolvedValueOnce({ error: 'abgelehnt' });
    setField(copy.email, 'ada@example.com');
    await submitJoinForm();
    expect(actions.submitJoin).toHaveBeenCalledTimes(1);
    expect(actions.reportJoinFailure).not.toHaveBeenCalled();
    expect(screen.getByText('rejected')).toBeTruthy();
  });

  it('keeps Absenden enabled even when the form is incomplete', async () => {
    renderForm({ challenge: joinChallenge });
    const button = screen.getByRole('button', { name: copy.submit });
    expect(button.disabled).toBe(false);
    await submitJoinForm();
    expect(actions.submitJoin).not.toHaveBeenCalled();
    expect(document.querySelector('.join-submit-modal')).toBeTruthy();
    expect(document.querySelector('.join-submit-modal .modal-body').textContent).toContain(
      'nameform'
    );
    fireEvent.click(document.querySelector('.join-submit-modal .modal-footer .btn-primary'));
    expect(document.querySelector('.join-submit-modal')).toBeNull();
    expect(button.disabled).toBe(false);
  });

  it('sends the join form when the feedback address is empty', async () => {
    render(
      h(
        'div',
        null,
        h(JoinForm, {
          ticket: { issued: '1', nonce: 'n', seal: 's' },
          copy,
          lang: 'de',
          challenge: null,
        }),
        h(JoinFeedback, { copy })
      )
    );
    await fillBase();
    fireEvent.change(screen.getByLabelText('Nachricht'), { target: { value: 'Hallo' } });
    fireEvent.change(screen.getByLabelText('eMail-Adresse'), { target: { value: '' } });
    expect(screen.getByLabelText('eMail-Adresse').value).toBe('');
    actions.submitJoin.mockClear();
    actions.submitJoin.mockResolvedValueOnce({ ok: true });
    const joinForm = screen.getByRole('button', { name: copy.submit }).closest('form');
    joinForm.noValidate = true;
    const button = joinForm.querySelector('button[type="submit"]');
    expect(button.disabled).toBe(false);
    await act(async () => {
      joinForm.requestSubmit(button);
    });
    expect(actions.submitJoin).toHaveBeenCalledTimes(1);
    expect(actions.submitJoin.mock.calls[0][0].get('feedbackEmail')).toBeNull();
    expect(actions.submitJoinFeedback).not.toHaveBeenCalled();
    expect(screen.queryByText(feedbackAddressError)).toBeNull();
  });

  it('keeps the feedback address in step with the join email until it is edited', () => {
    render(
      h(
        'div',
        null,
        h(JoinForm, {
          ticket: { issued: '1', nonce: 'n', seal: 's' },
          copy,
          lang: 'de',
          challenge: null,
        }),
        h(JoinFeedback, { copy })
      )
    );
    const reply = screen.getByLabelText('eMail-Adresse');
    expect(reply.value).toBe('');
    setField(copy.email, 'ada@example.com');
    expect(reply.value).toBe('ada@example.com');
    setField(copy.email, 'ada2@example.com');
    expect(reply.value).toBe('ada2@example.com');
    fireEvent.change(reply, { target: { value: 'feedback@example.com' } });
    setField(copy.email, 'neu@example.com');
    expect(reply.value).toBe('feedback@example.com');
    fireEvent.change(reply, { target: { value: '' } });
    setField(copy.email, 'noch@example.com');
    expect(reply.value).toBe('');
    setField(copy.email, '');
    expect(reply.value).toBe('');
  });

  it('reads missing form values as empty text', async () => {
    let emailReads = 0;
    FormData.prototype.get = function patched(key) {
      const value = formGet.call(this, key);
      if (key === 'accountHolder') return undefined;
      if (key === 'email') {
        emailReads += 1;
        if (emailReads > 1) return null;
      }
      if (key === 'altcha') return undefined;
      return value;
    };
    renderForm({ challenge: joinChallenge });
    await fillBase();
    await solveJoin();
    await submitJoinForm();
    expect(screen.getByText('nameform')).toBeTruthy();
    let laterEmailReads = 0;
    FormData.prototype.get = function patched(key) {
      const value = formGet.call(this, key);
      if (key === 'email') {
        laterEmailReads += 1;
        if (laterEmailReads > 1) return null;
      }
      if (key === 'altcha') return undefined;
      return value;
    };
    await submitJoinForm();
    expect(screen.getByText('human')).toBeTruthy();
  });
});

describe('JoinResendButton', () => {
  it('names the send while it is busy', () => {
    render(
      h(
        'form',
        null,
        h(JoinResendButton, { label: 'E-Mail erneut senden', busy: 'Wird gesendet …' })
      )
    );
    expect(screen.getByRole('button', { name: 'E-Mail erneut senden' }).disabled).toBe(false);
    cleanup();
    globalThis.__formStatus = { pending: true };
    render(
      h(
        'form',
        null,
        h(JoinResendButton, { label: 'E-Mail erneut senden', busy: 'Wird gesendet …' })
      )
    );
    const button = screen.getByRole('button', { name: 'Wird gesendet …' });
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
  });
});
