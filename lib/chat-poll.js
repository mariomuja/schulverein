import { freshChatMessages } from './chat-text.js';
import { schedulePoll } from './schedule-poll.js';

const subscribers = new Set();
let stop = null;
let cache = { revision: '', snapshot: null, maxId: 0 };

function plan() {
  let ms = 0;
  let hint = false;
  for (const subscriber of subscribers) {
    if (ms === 0 || subscriber.ms < ms) ms = subscriber.ms;
    if (subscriber.hint) hint = true;
  }
  return { ms, hint };
}

function mergeDelta(previous, next) {
  if (!previous?.messages || !next?.delta) return next;
  const byId = new Map(previous.messages.map((message) => [message.id, message]));
  for (const message of next.messages ?? []) byId.set(message.id, message);
  const messages = freshChatMessages(
    [...byId.values()].sort((left, right) => left.id - right.id)
  ).slice(-100);
  return { ...next, messages, delta: false };
}

function restart() {
  if (stop) {
    stop();
    stop = null;
  }
  if (subscribers.size === 0) {
    cache = { revision: '', snapshot: null, maxId: 0 };
    return;
  }
  const { ms, hint } = plan();
  stop = schedulePoll(async () => {
    const current = [...subscribers];
    try {
      const params = new URLSearchParams();
      if (hint) params.set('hinweis', '1');
      if (cache.maxId > 0) params.set('after', String(cache.maxId));
      const headers = {};
      if (cache.revision) headers['If-None-Match'] = cache.revision;
      const query = params.toString();
      const url = query ? `/api/chat?${query}` : '/api/chat';
      const response = await fetch(url, { cache: 'no-store', headers });
      if (response.status === 304) return;
      if (!response.ok) return;
      const data = await response.json();
      const etag = response.headers?.get?.('etag') || (data.revision ? `"${data.revision}"` : '');
      const merged = mergeDelta(cache.snapshot, data);
      const list = freshChatMessages(Array.isArray(merged.messages) ? merged.messages : []);
      const ids = list.map((message) => Number(message.id) || 0);
      if (etag) cache.revision = etag;
      cache.snapshot = { ...merged, messages: list };
      cache.maxId = ids.length ? Math.max(...ids) : cache.maxId;
      for (const subscriber of current) {
        if (subscribers.has(subscriber)) subscriber.onData(cache.snapshot);
      }
    } catch {
      // Der nächste Abruf versucht es erneut.
    }
  }, ms);
}

export function watchChat(subscriber) {
  subscribers.add(subscriber);
  restart();
  return function unwatch() {
    subscribers.delete(subscriber);
    restart();
  };
}
