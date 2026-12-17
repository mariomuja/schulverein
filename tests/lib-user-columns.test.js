import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resetBackupAccessColumnCache,
  resetEmailColumnCache,
  usersHaveBackupAccessColumn,
  usersHaveEmailColumn,
} from '../lib/user-columns.mjs';

beforeEach(() => {
  resetBackupAccessColumnCache();
  resetEmailColumnCache();
  globalThis.__pg.query.mockReset();
  globalThis.__pg.query.mockImplementation(async () => ({ rows: [], rowCount: 0 }));
});

describe('usersHaveBackupAccessColumn', () => {
  it('caches a positive lookup', async () => {
    const run = vi.fn(async () => ({ rows: [{ '?column?': 1 }], rowCount: 1 }));
    expect(await usersHaveBackupAccessColumn(run)).toBe(true);
    expect(await usersHaveBackupAccessColumn(run)).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('caches a missing column as false', async () => {
    const run = vi.fn(async () => ({ rows: [], rowCount: 0 }));
    expect(await usersHaveBackupAccessColumn(run)).toBe(false);
    expect(await usersHaveBackupAccessColumn(run)).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('fails open when the probe throws', async () => {
    const run = vi.fn(async () => {
      throw new Error('db down');
    });
    expect(await usersHaveBackupAccessColumn(run)).toBe(false);
  });
});

describe('usersHaveEmailColumn', () => {
  it('caches a positive lookup', async () => {
    const run = vi.fn(async () => ({ rows: [{ '?column?': 1 }], rowCount: 1 }));
    expect(await usersHaveEmailColumn(run)).toBe(true);
    expect(await usersHaveEmailColumn(run)).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('caches a missing column as false', async () => {
    const run = vi.fn(async () => ({ rows: [], rowCount: 0 }));
    expect(await usersHaveEmailColumn(run)).toBe(false);
    expect(await usersHaveEmailColumn(run)).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('fails open when the probe throws', async () => {
    const run = vi.fn(async () => {
      throw new Error('db down');
    });
    expect(await usersHaveEmailColumn(run)).toBe(false);
  });
});
