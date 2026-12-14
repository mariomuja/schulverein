import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAppState } from './helpers.js';

vi.mock('../lib/maintenance.js', () => ({
  runMaintenance: vi.fn(async () => ({
    joinMails: 1,
    sessions: 2,
    rateLimits: 0,
    joinCleanup: true,
  })),
}));

vi.mock('../lib/failure.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    reportFailure: vi.fn(async () => {}),
  };
});

import { runMaintenance } from '../lib/maintenance.js';
import { reportFailure } from '../lib/failure.js';
import { GET, POST } from '../app/api/cron/maintenance/route.js';

beforeEach(() => {
  resetAppState();
  runMaintenance.mockClear();
  runMaintenance.mockResolvedValue({
    joinMails: 1,
    sessions: 2,
    rateLimits: 0,
    joinCleanup: true,
  });
  reportFailure.mockClear();
  delete process.env.CRON_SECRET;
  process.env.NODE_ENV = 'test';
});

describe('cron maintenance route', () => {
  it('allows local runs without CRON_SECRET', async () => {
    const response = await GET(new Request('http://localhost/api/cron/maintenance'));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, joinMails: 1, sessions: 2 });
  });

  it('requires the bearer secret in production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.CRON_SECRET = 'geheim';
    const denied = await GET(new Request('http://localhost/api/cron/maintenance'));
    expect(denied.status).toBe(401);
    const allowed = await POST(
      new Request('http://localhost/api/cron/maintenance', {
        method: 'POST',
        headers: { authorization: 'Bearer geheim' },
      })
    );
    expect(allowed.status).toBe(200);
  });

  it('reports failures as 500', async () => {
    runMaintenance.mockRejectedValueOnce(new Error('kaputt'));
    const response = await GET(new Request('http://localhost/api/cron/maintenance'));
    expect(response.status).toBe(500);
    expect(reportFailure).toHaveBeenCalled();
  });
});
