'use client';

import { useEffect } from 'react';
import { appVersion } from '../lib/app-version.mjs';

const waitMs = 30_000;

export default function AppUpdate() {
  useEffect(() => {
    const current = appVersion();
    if (current === 'local') return undefined;
    let stopped = false;

    async function check() {
      if (document.visibilityState === 'hidden') return;
      try {
        const response = await fetch('/api/version', { cache: 'no-store' });
        if (stopped || !response.ok) return;
        const body = await response.json();
        const next = typeof body?.version === 'string' ? body.version.trim() : '';
        if (!next || next === 'local' || next === current) return;
        if (sessionStorage.getItem('sv-app-version') === next) return;
        sessionStorage.setItem('sv-app-version', next);
        stopped = true;
        window.location.reload();
      } catch {
        // Die offene Seite bleibt, bis die neue Version erreichbar ist.
      }
    }

    check();
    const timer = window.setInterval(check, waitMs);
    document.addEventListener('visibilitychange', check);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  return null;
}
