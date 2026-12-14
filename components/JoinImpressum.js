'use client';

import { useId, useRef, useState } from 'react';
import Dialog from './Dialog';
import { createPortal } from 'react-dom';

export default function JoinImpressum({ copy, lang }) {
  const titleId = useId();
  const impressumRef = useRef(null);
  const privacyRef = useRef(null);
  const [open, setOpen] = useState(null);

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
              <Dialog
                onClose={() => setOpen(false)}
                titleId={titleId}
                className="modal-dialog modal-dialog-centered modal-dialog-scrollable"
                backdropClassName="join-impressum-backdrop"
                modalClassName="join-impressum-modal"
                dir={copy.dir}
                lang={lang}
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
              </Dialog>
            </>,
            document.body
          )
        : null}
    </>
  );
}
