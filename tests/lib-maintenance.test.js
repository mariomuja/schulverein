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
  countStuckOutboxMails,
  purgeExpiredSessions,
  purgeOldAuditLogs,
  purgeOldErrorLogs,
  purgeOldMailLogs,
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
  it('räumt Sitzungen, Rate-Limits und Protokolle auf', async () => {
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 3 });
    expect(await purgeExpiredSessions()).toBe(3);
    globalThis.__pg.query.mockResolvedValueOnce({});
    expect(await purgeExpiredSessions()).toBe(0);

    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 5 });
    expect(await purgeOldRateLimits()).toBe(5);
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: null });
    expect(await purgeOldRateLimits()).toBe(0);

    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 7 });
    expect(await purgeOldAuditLogs()).toBe(7);
    globalThis.__pg.query.mockResolvedValueOnce({});
    expect(await purgeOldAuditLogs()).toBe(0);
    globalThis.__pg.query.mockResolvedValueOnce({});
    expect(await purgeOldErrorLogs()).toBe(0);
    globalThis.__pg.query.mockResolvedValueOnce({ rowCount: 8 });
    expect(await purgeOldMailLogs()).toBe(8);
    globalThis.__pg.query.mockResolvedValueOnce({});
    expect(await purgeOldMailLogs()).toBe(0);

    globalThis.__pg.query.mockResolvedValueOnce({ rows: [{ n: 3 }] });
    expect(await countStuckOutboxMails()).toBe(3);
    globalThis.__pg.query.mockResolvedValueOnce({ rows: [] });
    expect(await countStuckOutboxMails()).toBe(0);
  });

  it('runs the full maintenance pass', async () => {
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ n: 0 }] })
      .mockResolvedValueOnce({ rowCount: 1 })
      .mockResolvedValueOnce({ rowCount: 4 })
      .mockResolvedValueOnce({ rowCount: 2 })
      .mockResolvedValueOnce({ rowCount: 3 })
      .mockResolvedValueOnce({ rowCount: 5 })
      .mockResolvedValueOnce({ rowCount: 6 })
      .mockResolvedValueOnce({ rowCount: 7 });
    expect(await runMaintenance()).toEqual({
      joinMails: 2,
      stuckMails: 0,
      sessions: 1,
      rateLimits: 4,
      auditLogs: 2,
      errorLogs: 3,
      mailLogs: 5,
      joinUsage: 6,
      chatMessages: 7,
      joinCleanup: true,
    });
    expect(retryPendingJoinMails).toHaveBeenCalled();
    expect(cleanupJoin).toHaveBeenCalled();

    retryPendingJoinMails.mockResolvedValueOnce(null);
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ n: 0 }] })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 });
    expect(await runMaintenance()).toMatchObject({ joinMails: 0 });
  });

  it('meldet steckengebliebene Bestätigungsmails', async () => {
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ n: 2 }] })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 0 });
    const result = await runMaintenance();
    expect(result.stuckMails).toBe(2);
    expect(reportFailure).toHaveBeenCalledWith(
      'wartung outbox steckengeblieben',
      expect.any(Error)
    );
  });

  it('records failures per step without aborting', async () => {
    retryPendingJoinMails.mockRejectedValueOnce(new Error('outbox'));
    cleanupJoin.mockRejectedValueOnce(new Error('join'));
    globalThis.__pg.query
      .mockRejectedValueOnce(new Error('stuck'))
      .mockRejectedValueOnce(new Error('sessions'))
      .mockRejectedValueOnce(new Error('rate'))
      .mockRejectedValueOnce(new Error('audit'))
      .mockRejectedValueOnce(new Error('error'))
      .mockRejectedValueOnce(new Error('mail'))
      .mockRejectedValueOnce(new Error('usage'))
      .mockRejectedValueOnce(new Error('chat'));
    expect(await runMaintenance()).toEqual({
      joinMails: -1,
      stuckMails: -1,
      sessions: -1,
      rateLimits: -1,
      auditLogs: -1,
      errorLogs: -1,
      mailLogs: -1,
      joinUsage: -1,
      chatMessages: -1,
      joinCleanup: false,
    });
    expect(reportFailure).toHaveBeenCalled();
  });
});
