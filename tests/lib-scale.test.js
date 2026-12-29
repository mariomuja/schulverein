// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { blindDigest, lookupDigest, memberLookupKeys } from '../lib/blind-index.js';
import { watchChat } from '../lib/chat-poll.js';
import {
  confirmationJob,
  enqueueMail,
  markMailAttempt,
  markMailSent,
  pendingMails,
} from '../lib/mail-outbox.js';
import { decryptMember, encryptMember } from '../lib/member-secret.js';
import { claimMemberNumber, ensureMemberNumber } from '../lib/members.js';
import { schedulePoll } from '../lib/schedule-poll.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('blind index', () => {
  it('hashes the same holder forms and ignores empty values', () => {
    const keys = memberLookupKeys({
      email: 'Ada@Example.de, nein',
      iban: 'de89 3704 0044 0532 0130 00',
      accountHolder: 'Ada Zed',
      givenName: 'Ada',
      familyName: 'Zed',
    });
    const kinds = keys.map((key) => key.kind);
    expect(kinds).toContain('email');
    expect(kinds).toContain('iban');
    expect(kinds).toContain('holder');
    expect(kinds).toContain('name');
    expect(lookupDigest('holder', 'Zed Ada')).toBe(blindDigest('holder', 'zed ada'));
    expect(lookupDigest('holder', 'Zed, Ada')).toBe(
      keys.find((key) => key.digest === blindDigest('holder', 'zed, ada')).digest
    );
    expect(lookupDigest('email', 'ada@example.de')).toBe(
      keys.find((key) => key.kind === 'email').digest
    );
    expect(lookupDigest('iban', 'DE89370400440532013000')).toBe(
      keys.find((key) => key.kind === 'iban').digest
    );
    expect(lookupDigest('name', { givenName: 'Ada', familyName: 'Zed' })).toBe(
      keys.find((key) => key.kind === 'name').digest
    );
    expect(lookupDigest('email', 'ohne')).toBe('');
    expect(lookupDigest('iban', '')).toBe('');
    expect(lookupDigest('holder', '  ')).toBe('');
    expect(lookupDigest('name', { givenName: 'Ada' })).toBe('');
    expect(lookupDigest('anders', 'Ada')).toBe('');
    expect(blindDigest('email', '')).toBe('');
    expect(blindDigest('email', undefined)).toBe('');
    expect(blindDigest('email', null)).toBe('');
    const savedKey = process.env.MEMBER_DATA_KEY;
    delete process.env.MEMBER_DATA_KEY;
    expect(() => blindDigest('email', 'a@b.de')).toThrow('MEMBER_DATA_KEY');
    process.env.MEMBER_DATA_KEY = 'aa';
    expect(() => blindDigest('email', 'a@b.de')).toThrow('MEMBER_DATA_KEY');
    process.env.MEMBER_DATA_KEY = savedKey;
    expect(memberLookupKeys({})).toEqual([]);
  });
});

describe('member numbers', () => {
  it('keeps an owned number and allocates the next free one from the claim table', async () => {
    const calls = [];
    const query = vi.fn(async (sql, params) => {
      calls.push(String(sql));
      if (String(sql).includes('FROM member_numbers') && String(sql).includes('SELECT number')) {
        return {
          rows: [
            { number: 2, member_id: 4, request_id: null },
            { number: 5, member_id: null, request_id: 9 },
          ],
        };
      }
      if (String(sql).includes('INSERT INTO member_numbers')) {
        return { rows: [{ number: 1 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1, params };
    });
    expect((await ensureMemberNumber({ memberNumber: '2' }, query, 4)).memberNumber).toBe('2');
    expect((await ensureMemberNumber({ memberNumber: '2' }, query)).memberNumber).toBe('6');
    expect((await ensureMemberNumber({ memberNumber: '5' }, query, null, 9)).memberNumber).toBe(
      '5'
    );
    expect(calls.some((sql) => sql.includes('pg_advisory_xact_lock'))).toBe(true);
    expect(calls.some((sql) => sql.includes('INSERT INTO member_numbers'))).toBe(true);
    await claimMemberNumber(query, '0');
    await claimMemberNumber(query, '4', { requestId: 3 });
    expect(calls.some((sql) => sql.includes('request_id'))).toBe(true);
  });

  it('lehnt eine Nummer ab, die jemand anderem gehoert', async () => {
    const query = vi.fn(async (sql) => {
      const text = String(sql);
      if (text.includes('INSERT INTO member_numbers')) return { rows: [], rowCount: 0 };
      if (text.includes('WHERE number')) return { rows: [{ member_id: 4, request_id: null }] };
      return { rows: [] };
    });
    await expect(claimMemberNumber(query, '2', { memberId: 8 })).rejects.toMatchObject({
      code: 'nummer',
    });
    query.mockImplementation(async (sql) => {
      const text = String(sql);
      if (text.includes('INSERT INTO member_numbers')) return { rows: [], rowCount: 0 };
      if (text.includes('WHERE number')) return { rows: [{ member_id: 8, request_id: null }] };
      return { rows: [] };
    });
    await expect(claimMemberNumber(query, '2', { memberId: 8 })).resolves.toBe(true);
    query.mockImplementation(async (sql) => {
      const text = String(sql);
      if (text.includes('INSERT INTO member_numbers')) return { rows: [], rowCount: 0 };
      if (text.includes('WHERE number')) return { rows: [{ member_id: null, request_id: 3 }] };
      return { rows: [] };
    });
    await expect(claimMemberNumber(query, '2', { requestId: 3 })).resolves.toBe(true);
  });
});

describe('schedulePoll', () => {
  it('waits for the previous run, pauses while hidden, and resumes', async () => {
    vi.useFakeTimers();
    let stop = () => {};
    const run = vi.fn(async () => {
      if (run.mock.calls.length === 3) stop();
    });
    let hidden = false;
    stop = schedulePoll(run, 1000, () => hidden);
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(2);
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(2);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(3);
    stop();
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(run).toHaveBeenCalledTimes(3);
    let release = () => {};
    const overlapping = vi.fn(
      () =>
        new Promise((resolve) => {
          release = resolve;
        })
    );
    const stopOverlap = schedulePoll(overlapping, 1000, () => false);
    document.dispatchEvent(new Event('visibilitychange'));
    stopOverlap();
    document.dispatchEvent(new Event('visibilitychange'));
    release();
    await vi.advanceTimersByTimeAsync(5000);
    expect(overlapping).toHaveBeenCalledTimes(1);
  });

  it('uses the document visibility flag', async () => {
    vi.useFakeTimers();
    const run = vi.fn(async () => {});
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    const stop = schedulePoll(run, 1000);
    await vi.advanceTimersByTimeAsync(0);
    expect(run).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe('chat poll', () => {
  it('shares one request and ignores a failed response', async () => {
    vi.useFakeTimers();
    const seen = [];
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        headers: { get: () => null },
        json: async () => ({}),
      })
      .mockRejectedValueOnce(new Error('netz'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({ online: ['Ada'], messages: 'nein', revision: 'r1' }),
      })
      .mockResolvedValue({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({ online: ['Ada'], messages: [] }),
      });
    const stopHint = watchChat({
      ms: 5000,
      hint: true,
      onData(data) {
        seen.push(data);
      },
    });
    const stopPlain = watchChat({
      ms: 30000,
      hint: false,
      onData(data) {
        seen.push(data);
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(String(globalThis.fetch.mock.calls[0][0])).toContain('/api/chat?hinweis=1');
    await vi.advanceTimersByTimeAsync(5000);
    await vi.advanceTimersByTimeAsync(5000);
    await vi.advanceTimersByTimeAsync(5000);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.at(-1)).toMatchObject({ online: ['Ada'] });
    stopHint();
    stopPlain();
  });

  it('sends after/ETag and merges delta payloads', async () => {
    vi.useFakeTimers();
    const seen = [];
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: (name) => (name === 'etag' ? '"1-1"' : null) },
        json: async () => ({
          online: ['Ada'],
          messages: [{ id: 1, text: 'Hallo' }, { text: 'ohne-id' }],
          revision: '1-1',
          delta: false,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 304,
        headers: { get: () => '"1-1"' },
        json: async () => ({}),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: (name) => (name === 'etag' ? '"2-2"' : null) },
        json: async () => ({
          online: ['Ada'],
          messages: [{ id: 2, text: 'Neu' }],
          revision: '2-2',
          delta: true,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          online: ['Ada'],
          revision: '3-3',
          delta: true,
        }),
      });
    const stop = watchChat({
      ms: 1000,
      hint: false,
      onData(data) {
        seen.push(data);
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(seen[0].messages.map((item) => item.id)).toEqual([1, undefined]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(globalThis.fetch.mock.calls[1][1].headers['If-None-Match']).toBe('"1-1"');
    await vi.advanceTimersByTimeAsync(1000);
    expect(String(globalThis.fetch.mock.calls[2][0])).toContain('after=1');
    expect(
      seen
        .at(-1)
        .messages.map((item) => item.id)
        .filter(Boolean)
        .sort()
    ).toEqual([1, 2]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(globalThis.fetch.mock.calls[3][1].headers['If-None-Match']).toBe('"2-2"');
    expect(seen.at(-1).revision).toBe('3-3');
    expect(seen.at(-1).messages).toHaveLength(3);
    stop();
  });

  it('drops chat messages after five minutes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-29T12:00:00Z'));
    const seen = [];
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        online: ['Ada'],
        messages: [
          { id: 1, text: 'Alt', createdAt: '2026-12-29T11:54:00Z' },
          { id: 2, text: 'Neu', createdAt: '2026-12-29T11:56:00Z' },
        ],
        revision: '2-2-1',
      }),
    });
    const stop = watchChat({
      ms: 1000,
      hint: false,
      onData(data) {
        seen.push(data);
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(seen.at(-1).messages.map((item) => item.id)).toEqual([2]);
    stop();
  });
});

describe('mail outbox', () => {
  it('stores a confirmation job and reads pending rows', async () => {
    const job = confirmationJob({
      token: 'fake-token',
      addresses: ['ada@example.test'],
      confirmHash: 'hash',
    });
    expect(job.payload.accountHolder).toBe('');
    job.payload.accountHolder = 'Ada';
    expect(job.idempotencyKey).toBe('beitritt:hash');
    const insert = vi.fn(async () => ({ rows: [] }));
    await enqueueMail(insert, job);
    const stored = insert.mock.calls[0][1][2];
    expect(stored).not.toContain('fake-token');
    expect(stored).not.toContain('ada@example.test');
    expect(decryptMember(stored)).toEqual(job.payload);
    const query = vi.fn(async () => ({
      rows: [
        { id: 1, idempotency_key: job.idempotencyKey, purpose: 'beitritt', payload: job.payload },
        { id: 2, idempotency_key: 'sealed', purpose: 'beitritt', payload: stored },
        { id: 3, idempotency_key: 'x', purpose: 'beitritt', payload: '{"token":"a"}' },
        { id: 4, idempotency_key: 'y', purpose: 'beitritt', payload: 'null' },
        { id: 5, idempotency_key: 'z', purpose: 'beitritt', payload: '{' },
        { id: 6, idempotency_key: 'n', purpose: 'beitritt', payload: null },
        { id: 7, idempotency_key: 'q', purpose: 'beitritt', payload: '1' },
        { id: 8, idempotency_key: 'empty', purpose: 'beitritt', payload: encryptMember(null) },
        { id: 9, idempotency_key: 'number', purpose: 'beitritt', payload: encryptMember(1) },
      ],
    }));
    await markMailSent(query, job.idempotencyKey);
    await markMailAttempt(query, job.idempotencyKey);
    const pending = await pendingMails(query, 0);
    expect(pending[0].payload).toEqual(job.payload);
    expect(pending[1].payload).toEqual(job.payload);
    expect(pending[2].payload).toEqual({ token: 'a' });
    expect(pending[3].payload).toEqual({});
    expect(pending[4].payload).toEqual({});
    expect(pending[5].payload).toEqual({});
    expect(pending[6].payload).toEqual({});
    expect(pending[7].payload).toEqual({});
    expect(pending[8].payload).toEqual({});
    expect(String(query.mock.calls.at(-1)[0])).toContain('LIMIT');
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [] });
    expect(await pendingMails()).toEqual([]);
  });
});
