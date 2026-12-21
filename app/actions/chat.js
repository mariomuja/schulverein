'use server';

import { boardUser } from '../../lib/auth';
import { chatSnapshot } from '../../lib/chat';
import { reportFailure } from '../../lib/failure';

/** @returns {Promise<{ ok: boolean, snapshot?: Record<string, unknown> }>} */
export async function deleteChatMessage(id) {
  const user = await boardUser();
  if (!user) return { ok: false };
  const messageId = Number(id);
  if (!Number.isInteger(messageId) || messageId <= 0) return { ok: false };
  try {
    return { ok: true, snapshot: await chatSnapshot(user, null, messageId) };
  } catch (error) {
    await reportFailure('chat', error);
    return { ok: false };
  }
}
