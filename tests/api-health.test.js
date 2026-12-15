import { describe, expect, it } from 'vitest';
import { GET } from '../app/api/health/route.js';

describe('api health', () => {
  it('meldet verbunden ohne steckengebliebene Mails', async () => {
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rows: [{ n: 0 }] });
    const ok = await GET();
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Cache-Control')).toBe('no-store');
    await expect(ok.json()).resolves.toMatchObject({
      status: 'ok',
      database: 'connected',
      mailOutboxStuck: 0,
    });
  });

  it('meldet degraded bei steckengebliebenen Mails', async () => {
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rows: [{ n: 2 }] });
    const degraded = await GET();
    expect(degraded.status).toBe(200);
    await expect(degraded.json()).resolves.toMatchObject({
      status: 'degraded',
      database: 'connected',
      mailOutboxStuck: 2,
    });
  });

  it('ignoriert einen Fehler bei der Outbox-Auswertung', async () => {
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
      .mockRejectedValueOnce(new Error('outbox'));
    const ok = await GET();
    expect(ok.status).toBe(200);
    await expect(ok.json()).resolves.toMatchObject({
      status: 'ok',
      database: 'connected',
      mailOutboxStuck: 0,
    });
  });

  it('behandelt eine leere Outbox-Antwort', async () => {
    globalThis.__pg.query
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rows: [] });
    const ok = await GET();
    expect(ok.status).toBe(200);
    await expect(ok.json()).resolves.toMatchObject({
      status: 'ok',
      database: 'connected',
      mailOutboxStuck: 0,
    });
  });

  it('meldet die datenbank als getrennt', async () => {
    globalThis.__pg.query.mockRejectedValueOnce(new Error('down'));
    const down = await GET();
    expect(down.status).toBe(503);
    await expect(down.json()).resolves.toMatchObject({
      status: 'degraded',
      database: 'disconnected',
      mailOutboxStuck: 0,
    });
  });
});
