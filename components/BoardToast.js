'use client';

import { useEffect, useState } from 'react';

export default function BoardToast({ message }) {
  const text = String(message || '').trim();
  const [visible, setVisible] = useState(Boolean(text));

  useEffect(() => {
    if (!text) return undefined;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- show on new flash
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 5000);
    return () => window.clearTimeout(timer);
  }, [text]);

  if (!visible || !text) return null;

  return (
    <div
      className="toast show position-fixed bottom-0 end-0 m-3 align-items-center text-bg-dark border-0"
      role="status"
      aria-live="polite"
      style={{ zIndex: 1080, maxWidth: '22rem' }}
    >
      <div className="d-flex">
        <div className="toast-body">{text}</div>
        <button
          type="button"
          className="btn-close btn-close-white me-2 m-auto"
          aria-label="Schließen"
          onClick={() => setVisible(false)}
        />
      </div>
    </div>
  );
}
