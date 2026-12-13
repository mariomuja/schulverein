'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import LanguageFlag from './LanguageFlag';

export default function JoinLanguage({ label, languages }) {
  const router = useRouter();
  const params = useSearchParams();
  const listId = useId();
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const optionRefs = useRef({});
  const current = params.get('sprache') || 'de';
  const selected = languages.some((language) => language.id === current) ? current : 'de';
  const selectedLanguage = languages.find((language) => language.id === selected) ?? languages[0];
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(selected);
  const [focusTick, setFocusTick] = useState(0);
  const activeRef = useRef(selected);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    if (!open) return undefined;
    function onPointer(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  }, [open]);

  useEffect(() => {
    if (!open || focusTick === 0) return;
    optionRefs.current[activeRef.current]?.focus();
  }, [open, focusTick]);

  function choose(id) {
    const next = new URLSearchParams(params.toString());
    if (id === 'de') next.delete('sprache');
    else next.set('sprache', id);
    const query = next.toString();
    setOpen(false);
    buttonRef.current?.focus();
    router.replace(query ? `/beitritt?${query}` : '/beitritt');
  }

  function openMenu() {
    setActive(selected);
    setFocusTick((value) => value + 1);
    setOpen(true);
  }

  function move(offset) {
    const index = Math.max(
      0,
      languages.findIndex((language) => language.id === active)
    );
    const next = languages[(index + offset + languages.length) % languages.length];
    setActive(next.id);
    setFocusTick((value) => value + 1);
  }

  function onButtonKeyDown(event) {
    if (
      event.key === 'ArrowDown' ||
      event.key === 'ArrowUp' ||
      event.key === 'Enter' ||
      event.key === ' '
    ) {
      event.preventDefault();
      openMenu();
    }
  }

  function onMenuKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActive(languages[0].id);
      setFocusTick((value) => value + 1);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActive(languages[languages.length - 1].id);
      setFocusTick((value) => value + 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(active);
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      setOpen(false);
      buttonRef.current?.focus();
    }
  }

  return (
    <div className="join-language" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="join-language-button"
        aria-label={`${label}: ${selectedLanguage.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          if (open) setOpen(false);
          else openMenu();
        }}
        onKeyDown={onButtonKeyDown}
      >
        <LanguageFlag id={selectedLanguage.id} />
        <span>{selectedLanguage.label}</span>
      </button>
      {open ? (
        <ul
          id={listId}
          className="join-language-menu"
          role="listbox"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
        >
          {languages.map((language) => (
            <li key={language.id} role="presentation">
              <button
                type="button"
                role="option"
                className={
                  language.id === active ? 'join-language-option is-active' : 'join-language-option'
                }
                aria-selected={language.id === selected}
                ref={(node) => {
                  optionRefs.current[language.id] = node;
                }}
                onMouseEnter={() => setActive(language.id)}
                onClick={() => choose(language.id)}
              >
                <LanguageFlag id={language.id} />
                <span>{language.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
