'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { setBoardLanguage } from '../app/actions';
import { boardLanguages } from '../lib/board-i18n';

export default function BoardLanguageSwitcher({ language, label }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <label className="d-inline-flex align-items-center gap-2 small text-secondary mb-0">
      <span className="visually-hidden">{label}</span>
      <select
        className="form-select form-select-sm"
        style={{ width: 'auto' }}
        value={language}
        disabled={pending}
        aria-label={label}
        onChange={(event) => {
          const next = event.target.value;
          startTransition(async () => {
            await setBoardLanguage(next);
            router.refresh();
          });
        }}
      >
        {boardLanguages.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.label}
          </option>
        ))}
      </select>
    </label>
  );
}
