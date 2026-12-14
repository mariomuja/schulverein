import { schedulePoll } from './schedule-poll.js';

const subscribers = new Set();
let stop = null;

function plan() {
  let ms = 0;
  let hint = false;
  for (const subscriber of subscribers) {
    if (ms === 0 || subscriber.ms < ms) ms = subscriber.ms;
    if (subscriber.hint) hint = true;
  }
  return { ms, hint };
}

function restart() {
  if (stop) {
    stop();
    stop = null;
  }
  if (subscribers.size === 0) return;
  const { ms, hint } = plan();
  const url = hint ? '/api/chat?hinweis=1' : '/api/chat';
  stop = schedulePoll(async () => {
    const current = [...subscribers];
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      for (const subscriber of current) {
        if (subscribers.has(subscriber)) subscriber.onData(data);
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
