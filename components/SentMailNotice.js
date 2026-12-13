'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

export function sentMailNoticeText(count) {
  if (count === 1) return 'Es ist eine neue eMail eingegangen.';
  return `Es sind ${count} neue eMails eingegangen.`;
}

export default function SentMailNotice({ count }) {
  const [visible, setVisible] = useState(count > 0);

  useEffect(() => {
    if (!visible) return undefined;
    const timer = window.setTimeout(() => setVisible(false), 5000);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!visible) return null;

  return (
    <Link
      href="/emails"
      className="alert alert-warning new-application-notice sent-mail-notice d-block text-decoration-none"
      data-notice="email"
    >
      {sentMailNoticeText(count)}
    </Link>
  );
}
