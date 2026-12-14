import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAppState } from './helpers.js';

vi.mock('../lib/join.js', () => ({
  cleanupJoin: vi.fn(async () => {}),
  retryPendingJoinMails: vi.fn(async () => ({ retried: 2 })),
}));

vi.mock('../lib/failure.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    reportFailure: vi.fn(async () => {}),
  };
});

import { cleanupJoin, retryPendingJoinMails } from '../lib/join.js';
import { reportFailure } from '../lib/failure.js';
import {
  purgeExpiredSessions,
  purgeOldRateLimits,
  runMaintenance,
} from '../lib/maintenance.js';

beforeEach(() => {
  resetAppState();
  cleanupJoin.mockClear();
  cleanupJoin.mockResolvedValue(undefined);
  retryPendingJoinMails.mockClear();
  retryPendingJoinMails.mockResolvedValue({ retried: 2 });
  reportFailure.mockClear();
});

describe('maintenance', () => {
  it('purges sessions and rate limits', async () => {
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 3 });
    expect(await purgeExpiredSessions()).toBe(3);
    globalThis.__pg.query.mockResolvedValueOnce({});
    expect(await purgeExpiredSessions()).toBe(0);
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 5 });
    expect(await purgeOldRateLimits()).toBe(5);
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: null });
    expect(await purgeOldRateLimits()).toBe(0);
  });

  it('runs the full maintenance pass', async () => {
    globalThis.__pg.query
      .mockResolvedValueOnce({ rowCount: 1 })
      .mockResolvedValueOnce({ rowCount: 4 });
    expect(await runMaintenance()).toEqual({
      joinMails: 2,
      sessions: 1,
      rateLimits: 4,
      joinCleanup: true,
    });
    expect(retryPendingJoinMails).toHaveBeenCalled();
    expect(cleanupJoin).toHaveBeenCalled();
    retryPendingJoinMails.mockResolvedValueOnce(null);
    globalThis.__pg.query
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 });
    expect(await runMaintenance()).toMatchObject({ joinMails: 0 });
    retryPendingJoinMails.mockResolvedValueOnce({});
    globalThis.__pg.query
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 });
    expect(await runMaintenance()).toMatchObject({ joinMails: 0 });
  });

  it('records failures per step without aborting', async () => {
    retryPendingJoinMails.mockRejectedValueOnce(new Error('outbox'));
    cleanupJoin.mockRejectedValueOnce(new Error('join'));
    globalThis.__pg.query
      .mockRejectedValueOnce(new Error('sessions'))
      .mockRejectedValueOnce(new Error('rate'));
    expect(await runMaintenance()).toEqual({
      joinMails: -1,
      sessions: -1,
      rateLimits: -1,
      joinCleanup: false,
    });
    expect(reportFailure).toHaveBeenCalled();
  });
});
