'use client';

import { useEffect, useId, useState } from 'react';
import Dialog from './Dialog';
import { createPortal } from 'react-dom';

export default function PdfExportButton({
  className,
  label = 'PDF',
  title = 'Förderanträge als PDF',
  action = '/export/pdf',
  submitLabel = 'PDF herunterladen',
  sort = '',
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const titleId = useId();
  const dateId = useId();

  useEffect(() => setMounted(true), []);

  return (
    <>
      <button className={className} type="button" onClick={() => setOpen(true)}>
        <i className="bi bi-download" aria-hidden="true" />
        {label}
      </button>
      {open && mounted
        ? createPortal(
            <>
              <Dialog onClose={() => setOpen(false)} titleId={titleId} className="modal-dialog">
                <form className="modal-content" action={action} method="get">
                  {sort ? <input type="hidden" name="sort" value={sort} /> : null}
                  <div className="modal-header">
                    <h2 className="modal-title h5" id={titleId}>
                      {title}
                    </h2>
                    <button
                      className="btn-close"
                      type="button"
                      aria-label="Schließen"
                      onClick={() => setOpen(false)}
                    />
                  </div>
                  <div className="modal-body">
                    <label className="form-label pdf-export-label" htmlFor={dateId}>
                      Alle Anträge nach dem
                    </label>
                    <input id={dateId} className="form-control" type="date" name="ab" />
                  </div>
                  <div className="modal-footer">
                    <button className="btn btn-primary" type="submit">
                      {submitLabel}
                    </button>
                  </div>
                </form>
              </Dialog>
            </>,
            document.body
          )
        : null}
    </>
  );
}
