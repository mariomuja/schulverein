import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/auth.js', () => ({
  boardUser: vi.fn(async () => ({ id: 1, name: 'Ada' })),
}));

vi.mock('../lib/chat.js', () => ({
  chatSnapshot: vi.fn(async () => ({ messages: [] })),
}));

vi.mock('../lib/failure.js', () => ({
  reportFailure: vi.fn(async () => {}),
}));

import { deleteChatMessage } from '../app/actions/chat.js';
import { boardUser } from '../lib/auth.js';
import { chatSnapshot } from '../lib/chat.js';
import { reportFailure } from '../lib/failure.js';

beforeEach(() => {
  boardUser.mockReset();
  boardUser.mockResolvedValue({ id: 1, name: 'Ada' });
  chatSnapshot.mockReset();
  chatSnapshot.mockResolvedValue({ messages: [] });
  reportFailure.mockClear();
});

describe('chat actions', () => {
  it('deletes a chat message for the signed-in board user', async () => {
    await expect(deleteChatMessage(4)).resolves.toEqual({
      ok: true,
      snapshot: { messages: [] },
    });
    expect(chatSnapshot).toHaveBeenCalledWith({ id: 1, name: 'Ada' }, null, 4);
  });

  it('rejects missing users, invalid ids and snapshot failures', async () => {
    boardUser.mockResolvedValueOnce(null);
    await expect(deleteChatMessage(4)).resolves.toEqual({ ok: false });

    await expect(deleteChatMessage(0)).resolves.toEqual({ ok: false });
    await expect(deleteChatMessage('x')).resolves.toEqual({ ok: false });
    await expect(deleteChatMessage(1.5)).resolves.toEqual({ ok: false });

    chatSnapshot.mockRejectedValueOnce(new Error('kaputt'));
    await expect(deleteChatMessage(4)).resolves.toEqual({ ok: false });
    expect(reportFailure).toHaveBeenCalled();
  });
});
