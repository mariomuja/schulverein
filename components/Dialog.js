'use client';

import { useEffect, useRef } from 'react';

const openDialogs = [];

function tabbables(root) {
  return [
    ...root.querySelectorAll(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ),
  ];
}

export function trapDialogTab(event, root) {
  const items = tabbables(root);
  const active = document.activeElement;
  if (items.length === 0) {
    event.preventDefault();
    root.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey) {
    if (active === first || !root.contains(active)) {
      event.preventDefault();
      last.focus();
    }
    return;
  }
  if (active === last || !root.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

export function restoreDialogFocus(node) {
  if (!(node instanceof HTMLElement)) return;
  if (!document.contains(node)) return;
  node.focus();
}

export default function Dialog({
  onClose,
  titleId,
  className,
  modalClassName = '',
  backdropClassName = '',
  closeOnEscape = true,
  dismissable = true,
  focusRef,
  dir,
  lang,
  role = 'dialog',
  describedBy,
  children,
}) {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const focusRefProp = useRef(focusRef);
  const flagsRef = useRef({ closeOnEscape, dismissable });

  useEffect(() => {
    onCloseRef.current = onClose;
    focusRefProp.current = focusRef;
    flagsRef.current = { closeOnEscape, dismissable };
  });

  useEffect(() => {
    const panel = panelRef.current;
    const entry = { panel };
    openDialogs.push(entry);
    document.body.classList.add('modal-open');
    const previous = document.activeElement;
    const preferred = focusRefProp.current ? focusRefProp.current.current : null;
    (preferred || panel)?.focus();

    function onKeyDown(event) {
      if (openDialogs[openDialogs.length - 1] !== entry) return;
      if (event.key === 'Escape') {
        if (!flagsRef.current.closeOnEscape) return;
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      trapDialogTab(event, panel);
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const remaining = openDialogs.filter((item) => item !== entry);
      openDialogs.length = 0;
      openDialogs.push(...remaining);
      if (openDialogs.length === 0) document.body.classList.remove('modal-open');
      restoreDialogFocus(previous);
    };
  }, []);

  function dismiss() {
    if (!flagsRef.current.dismissable) return;
    onCloseRef.current();
  }

  return (
    <>
      <div
        className={`modal-backdrop fade show${backdropClassName ? ` ${backdropClassName}` : ''}`}
        onClick={dismiss}
      />
      <div
        className={`modal fade show d-block${modalClassName ? ` ${modalClassName}` : ''}`}
        role="presentation"
        onClick={dismiss}
      >
        <div
          ref={panelRef}
          className={className}
          role={role}
          aria-modal="true"
          aria-labelledby={titleId || undefined}
          aria-describedby={describedBy}
          tabIndex={-1}
          dir={dir}
          lang={lang}
          onClick={(event) => event.stopPropagation()}
        >
          {children}
        </div>
      </div>
    </>
  );
}
