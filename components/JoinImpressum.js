'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export default function JoinImpressum({ copy, lang }) {
  const titleId = useId();
  const impressumRef = useRef(null);
  const privacyRef = useRef(null);
  const dialogRef = useRef(null);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    dialogRef.current?.focus();
    document.body.classList.add('modal-open');
    function onKeyDown(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('modal-open');
      document.removeEventListener('keydown', onKeyDown);
      const returnFocus = open === 'privacy' ? privacyRef : impressumRef;
      returnFocus.current?.focus();
    };
  }, [open]);

  const bar = (
    <div className="join-impressum-bar" dir={copy.dir} lang={lang}>
      <button
        ref={impressumRef}
        type="button"
        className="join-impressum-link"
        onClick={() => setOpen('impressum')}
      >
        {copy.impressum}
      </button>
      <span className="join-impressum-dot" aria-hidden="true">
        •
      </span>
      <button
        ref={privacyRef}
        type="button"
        className="join-impressum-link"
        onClick={() => setOpen('privacy')}
      >
        {copy.privacy}
      </button>
    </div>
  );

  return (
    <>
      {bar}
      {open
        ? createPortal(
            <>
              <div
                className="modal-backdrop fade show join-impressum-backdrop"
                onClick={() => setOpen(false)}
              />
              <div
                className="modal fade show d-block join-impressum-modal"
                role="presentation"
                onClick={() => setOpen(false)}
              >
                <div
                  ref={dialogRef}
                  className="modal-dialog modal-dialog-centered modal-dialog-scrollable"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={titleId}
                  tabIndex={-1}
                  dir={copy.dir}
                  lang={lang}
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="modal-content">
                    <div className="modal-header">
                      <h2 className="modal-title h5" id={titleId}>
                        {open === 'privacy' ? copy.privacy : copy.impressum}
                      </h2>
                      <button
                        className="btn-close"
                        type="button"
                        aria-label={copy.impressumClose}
                        onClick={() => setOpen(false)}
                      />
                    </div>
                    <div className="modal-body">
                      {open === 'privacy' ? (
                        <>
                          <p>{copy.privacy1}</p>
                          <p>{copy.privacy2}</p>
                          <p>{copy.privacy3}</p>
                          <p className="mb-0">{copy.privacy4}</p>
                        </>
                      ) : (
                        <>
                          <p className="small text-secondary">{copy.impressumLaw}</p>
                          <p className="mb-2">
                            {copy.impressumName}
                            <br />
                            {copy.impressumStreet}
                            <br />
                            {copy.impressumCity}
                          </p>
                          <p className="mb-2">
                            {copy.impressumEmailLabel}:{' '}
                            <a href={`mailto:${copy.impressumEmail}`}>{copy.impressumEmail}</a>
                          </p>
                          <p className="mb-2">{copy.impressumRegister}</p>
                          <p className="mb-2">{copy.impressumRepresentative}</p>
                          <p className="mb-0">{copy.impressumResponsible}</p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>,
            document.body
          )
        : null}
    </>
  );
}
