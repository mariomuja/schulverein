'use client';

import { useRouter } from 'next/navigation';

export default function SectionTabLink({ href, className, current, children }) {
  const router = useRouter();
  return (
    <a
      className={className}
      href={href}
      aria-current={current ? 'page' : undefined}
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }
        event.preventDefault();
        router.push(href);
      }}
    >
      {children}
    </a>
  );
}
