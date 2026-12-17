'use client';

import { useComposeMail } from './ComposeMailProvider';
import { validEmail } from '../lib/patterns.mjs';

export default function MailAddressLink({ address, className = '' }) {
  const text = String(address ?? '').trim();
  const compose = useComposeMail();
  if (!text) return null;
  if (!validEmail(text)) return <span className={className}>{text}</span>;
  if (!compose?.enabled) return <span className={`${className} text-break`}>{text}</span>;
  return (
    <button
      type="button"
      className={`btn btn-link p-0 text-start align-baseline text-break text-decoration-none ${className}`.trim()}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        compose.ask(text);
      }}
    >
      {text}
    </button>
  );
}
