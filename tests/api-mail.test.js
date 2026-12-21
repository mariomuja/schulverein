import { afterEach, describe, expect, it, vi } from 'vitest';
import { DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT } from '../app/api/mail/route.js';
import { mailApiAuthorized } from '../lib/mail-api-auth.mjs';
import { readInbox } from '../lib/inbox.mjs';
import { sendComposedMail } from '../lib/mail.mjs';
import { findSentSubjectsMatching, readSentMailbox } from '../lib/sent-mail.mjs';
import { reportFailure } from '../lib/failure.js';

vi.mock('../lib/mail-api-auth.mjs', () => ({
  mailApiAuthorized: vi.fn(async () => false),
}));

vi.mock('../lib/inbox.mjs', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    readInbox: vi.fn(async () => ({ mails: [], more: false, error: '' })),
  };
});

vi.mock('../lib/mail.mjs', () => ({
  sendComposedMail: vi.fn(async () => true),
}));

vi.mock('../lib/sent-mail.mjs', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    readSentMailbox: vi.fn(async () => ({ mails: [], more: false, error: '' })),
    findSentSubjectsMatching: vi.fn(async () => ({ subjects: [], error: '' })),
  };
});

vi.mock('../lib/failure.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    reportFailure: vi.fn(async () => {}),
  };
});

const secret = 'c'.repeat(32);

function request(path, { method = 'GET', authorization, body } = {}) {
  const headers = {};
  if (authorization) headers.authorization = authorization;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return new Request(`https://example.test${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

afterEach(() => {
  mailApiAuthorized.mockReset();
  mailApiAuthorized.mockResolvedValue(false);
  readInbox.mockReset();
  readInbox.mockResolvedValue({ mails: [], more: false, error: '' });
  sendComposedMail.mockReset();
  sendComposedMail.mockResolvedValue(true);
  readSentMailbox.mockReset();
  readSentMailbox.mockResolvedValue({ mails: [], more: false, error: '' });
  findSentSubjectsMatching.mockReset();
  findSentSubjectsMatching.mockResolvedValue({ subjects: [], error: '' });
  reportFailure.mockClear();
});

describe('mail api route', () => {
  it('hides itself without a bearer secret', async () => {
    for (const respond of [HEAD, OPTIONS, PUT, PATCH]) {
      const response = respond();
      expect(response.status).toBe(404);
    }
    expect((await GET(request('/api/mail'))).status).toBe(404);
    expect((await POST(request('/api/mail', { method: 'POST', body: {} }))).status).toBe(404);
    expect((await DELETE(request('/api/mail', { method: 'DELETE', body: {} }))).status).toBe(404);
    mailApiAuthorized.mockResolvedValue(true);
    expect(
      (
        await DELETE(
          request('/api/mail', {
            method: 'DELETE',
            authorization: `Bearer ${secret}`,
            body: { match: 'Weihnach' },
          })
        )
      ).status
    ).toBe(404);
  });

  it('lists inbox and sent mail', async () => {
    mailApiAuthorized.mockResolvedValue(true);
    readInbox.mockResolvedValueOnce({
      mails: [{ subject: 'Eingang' }],
      more: false,
      error: '',
    });
    const inbox = await GET(request('/api/mail?folder=posteingang&limit=10', {
      authorization: `Bearer ${secret}`,
    }));
    expect(inbox.status).toBe(200);
    expect(await inbox.json()).toMatchObject({ ok: true, folder: 'inbox', mails: [{ subject: 'Eingang' }] });

    readSentMailbox.mockResolvedValueOnce({
      mails: [{ subject: 'Gesendet' }],
      more: true,
      error: '',
    });
    const sent = await GET(request('/api/mail?folder=gesendet&limit=20', {
      authorization: `Bearer ${secret}`,
    }));
    expect(await sent.json()).toMatchObject({ ok: true, folder: 'sent', more: true });

    findSentSubjectsMatching.mockResolvedValueOnce({
      subjects: [{ subject: 'Weihnachtsgrüße', count: 2 }],
      error: '',
    });
    const matched = await GET(request('/api/mail?folder=sent&match=Weihnach&limit=200', {
      authorization: `Bearer ${secret}`,
    }));
    expect(await matched.json()).toMatchObject({
      ok: true,
      match: 'Weihnach',
      subjects: [{ subject: 'Weihnachtsgrüße', count: 2 }],
    });

    const badFolder = await GET(request('/api/mail?folder=archiv', {
      authorization: `Bearer ${secret}`,
    }));
    expect(badFolder.status).toBe(400);

    readSentMailbox.mockResolvedValueOnce({ mails: [], more: false, error: '' });
    const defaultFolder = await GET(request('/api/mail', {
      authorization: `Bearer ${secret}`,
    }));
    expect(await defaultFolder.json()).toMatchObject({ ok: true, folder: 'sent' });

    findSentSubjectsMatching.mockResolvedValueOnce({ subjects: [], error: '' });
    const defaultMatchLimit = await GET(request('/api/mail?folder=sent&match=Test', {
      authorization: `Bearer ${secret}`,
    }));
    expect(defaultMatchLimit.status).toBe(200);
    expect(findSentSubjectsMatching).toHaveBeenCalledWith('Test', 200);
  });

  it('sends composed mail', async () => {
    mailApiAuthorized.mockResolvedValue(true);
    const badJson = await POST(
      new Request('https://example.test/api/mail', {
        method: 'POST',
        headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
        body: '{',
      })
    );
    expect(badJson.status).toBe(400);

    const missingFields = await POST(
      request('/api/mail', {
        method: 'POST',
        authorization: `Bearer ${secret}`,
        body: { to: 'ada@example.test' },
      })
    );
    expect(missingFields.status).toBe(400);

    sendComposedMail.mockResolvedValueOnce(false);
    const failed = await POST(
      request('/api/mail', {
        method: 'POST',
        authorization: `Bearer ${secret}`,
        body: { to: 'ada@example.test', subject: 'Hallo', text: 'Text' },
      })
    );
    expect(failed.status).toBe(502);

    sendComposedMail.mockRejectedValueOnce(new Error('smtp'));
    const crashed = await POST(
      request('/api/mail', {
        method: 'POST',
        authorization: `Bearer ${secret}`,
        body: { to: ['ada@example.test'], cc: 'kasse@example.test', subject: 'Hallo', body: 'Text' },
      })
    );
    expect(crashed.status).toBe(500);
    expect(reportFailure).toHaveBeenCalled();

    const ok = await POST(
      request('/api/mail', {
        method: 'POST',
        authorization: `Bearer ${secret}`,
        body: { to: 'ada@example.test', subject: 'Hallo', text: 'Text' },
      })
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true });
    expect(sendComposedMail).toHaveBeenCalledWith(
      expect.objectContaining({ purpose: 'mail-api', subject: 'Hallo' })
    );
  });

  it('reports list failures', async () => {
    mailApiAuthorized.mockResolvedValue(true);
    readSentMailbox.mockRejectedValueOnce(new Error('down'));
    const response = await GET(request('/api/mail?folder=sent', {
      authorization: `Bearer ${secret}`,
    }));
    expect(response.status).toBe(500);
    expect(reportFailure).toHaveBeenCalled();
  });
});
