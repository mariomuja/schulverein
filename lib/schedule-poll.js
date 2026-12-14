function tabHidden() {
  return document.visibilityState === 'hidden';
}

export function schedulePoll(run, intervalMs, hidden = tabHidden) {
  let stopped = false;
  let running = false;
  let timer = 0;

  async function tick() {
    if (stopped || running) return;
    if (hidden()) return;
    running = true;
    try {
      await run();
    } finally {
      running = false;
    }
    if (!stopped) timer = window.setTimeout(tick, intervalMs);
  }

  function onVisible() {
    if (hidden()) return;
    window.clearTimeout(timer);
    tick();
  }

  document.addEventListener('visibilitychange', onVisible);
  tick();

  return function stop() {
    stopped = true;
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
