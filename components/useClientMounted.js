'use client';

import { useEffect, useState } from 'react';

/** True after hydration; stays false when effects are skipped (SSR / tests). */
export function useClientMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // Intentional hydration gate for portals / client-only UI.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount gate
    setMounted(true);
  }, []);
  return mounted;
}
