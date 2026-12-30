'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Dialog from './Dialog';
import { createPortal } from 'react-dom';
import { addApplication } from '../app/actions/applications';

function todayInBerlin() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export default function NewApplication({ sort, filter, openOnError = false, className = '' }) {
  const titleId = useId();
  const dateId = useId();
  const applicantId = useId();
  const purposeId = useId();
  const amountId = useId();
  const formRef = useRef(null);
  const [open, setOpen] = useState(openOnError);

  useEffect(() => {
    // Fehlerzustand wird nur beim Wechsel des openOnError-Flags gesetzt.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (openOnError) setOpen(true);
  }, [openOnError]);

  return (
    <>
      <button
        className={`btn btn-sm btn-primary ${className}`.trim()}
        type="button"
        onClick={() => setOpen(true)}
      >
        Neuer Förderantrag
      </button>
      {open
        ? createPortal(
            <>
              <Dialog
                onClose={() => setOpen(false)}
                titleId={titleId}
                className="modal-dialog modal-dialog-scrollable"
              >
                <form
                  ref={formRef}
                  className="modal-content"
                  action={async (formData) => {
                    await addApplication(formData);
                    formRef.current?.reset();
                    setOpen(false);
                  }}
                >
                  <div className="modal-header">
                    <h2 className="modal-title h5" id={titleId}>
                      Neuer Förderantrag
                    </h2>
                    <button
                      className="btn-close"
                      type="button"
                      aria-label="Schließen"
                      onClick={() => setOpen(false)}
                    />
                  </div>
                  <div className="modal-body">
                    <input type="hidden" name="sort" value={sort} />
                    <input type="hidden" name="filter" value={filter} />
                    <div className="row g-3">
                      <div className="col-12 col-md-5">
                        <label className="form-label" htmlFor={dateId}>
                          Datum
                        </label>
                        <input
                          id={dateId}
                          className="form-control"
                          type="date"
                          name="applicationDate"
                          required
                          defaultValue={todayInBerlin()}
                        />
                      </div>
                      <div className="col-12 col-md-7">
                        <label className="form-label" htmlFor={applicantId}>
                          Antragsteller
                        </label>
                        <input
                          id={applicantId}
                          className="form-control"
                          type="email"
                          name="applicant"
                          maxLength={120}
                          required
                          placeholder="name@example.de"
                          autoComplete="email"
                          inputMode="email"
                        />
                        <div className="form-text">Es muss eine gültige E-Mail-Adresse sein.</div>
                      </div>
                      <div className="col-12">
                        <label className="form-label" htmlFor={purposeId}>
                          Zweck
                        </label>
                        <textarea
                          id={purposeId}
                          className="form-control"
                          name="purpose"
                          rows={3}
                          maxLength={500}
                          required
                        />
                      </div>
                      <div className="col-12 col-md-6">
                        <label className="form-label" htmlFor={amountId}>
                          Höchstbetrag in EUR
                        </label>
                        <input
                          id={amountId}
                          className="form-control"
                          name="amount"
                          inputMode="decimal"
                          placeholder="0,00"
                          required
                        />
                      </div>
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button className="btn btn-primary save-btn" type="submit">
                      Antrag hinzufügen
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
