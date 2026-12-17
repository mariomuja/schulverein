import { afterEach, describe, expect, it, vi } from 'vitest';
import { boardUserFromBearer, readBearerToken } from '../lib/api-auth.mjs';
import { hashSecret } from '../lib/secret.js';
import { resetBackupAccessColumnCache, resetEmailColumnCache } from '../lib/user-columns.mjs';

vi.mock('../lib/db.js', () => ({
  query: vi.fn(async () => ({ rows: [] })),
}));

vi.mock('../lib/user-columns.mjs', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    usersHaveBackupAccessColumn: vi.fn(async () => false),
    usersHaveEmailColumn: vi.fn(async () => false),
  };
});

import { query } from '../lib/db.js';
import { usersHaveBackupAccessColumn, usersHaveEmailColumn } from '../lib/user-columns.mjs';

const token = 'a'.repeat(24);

afterEach(() => {
  query.mockReset();
  query.mockResolvedValue({ rows: [] });
  usersHaveBackupAccessColumn.mockReset();
  usersHaveBackupAccessColumn.mockResolvedValue(false);
  usersHaveEmailColumn.mockReset();
  usersHaveEmailColumn.mockResolvedValue(false);
  resetBackupAccessColumnCache();
  resetEmailColumnCache();
});

describe('api-auth', () => {
  it('reads bearer tokens', () => {
    expect(readBearerToken('Bearer secret')).toBe('secret');
    expect(readBearerToken(null)).toBe('');
  });

  it('rejects short or missing tokens', async () => {
    expect(await boardUserFromBearer(undefined)).toBeNull();
    expect(await boardUserFromBearer('Bearer kurz')).toBeNull();
    expect(query).not.toHaveBeenCalled();
  });

  it('resolves board users and rejects join links', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    expect(await boardUserFromBearer(`Bearer ${token}`)).toBeNull();

    query.mockResolvedValueOnce({
      rows: [{ id: 1, name: 'Ada', role_label: 'Vorsitzende(r)', join_link: false }],
    });
    const user = await boardUserFromBearer(`Bearer ${token}`);
    expect(user?.id).toBe(1);
    expect(query.mock.calls.at(-1)?.[1]).toEqual([hashSecret(token)]);

    query.mockResolvedValueOnce({
      rows: [{ id: 9, name: 'Join', join_link: true }],
    });
    expect(await boardUserFromBearer(`Bearer ${token}`)).toBeNull();
  });

  it('loads optional email and backup columns', async () => {
    usersHaveBackupAccessColumn.mockResolvedValue(true);
    usersHaveEmailColumn.mockResolvedValue(true);
    query.mockResolvedValueOnce({
      rows: [
        {
          id: 2,
          name: 'Bo',
          email: 'bo@example.test',
          backup_access: 'write',
          join_link: false,
        },
      ],
    });
    const user = await boardUserFromBearer(`Bearer ${token}`);
    expect(user?.email).toBe('bo@example.test');
    expect(String(query.mock.calls[0][0])).toContain('email');
    expect(String(query.mock.calls[0][0])).toContain('backup_access');
  });
});
