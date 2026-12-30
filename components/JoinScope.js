'use client';

import { useEffect, useRef } from 'react';
import { lockJoinSession } from '../app/actions/session';

export default function JoinScope() {
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    lockJoinSession()
      .then((result) => {
        if (result?.moved) window.location.reload();
      })
      .catch(() => {});
  }, []);

  return null;
}
