'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import DocumentSort from './DocumentSort';
import { isNavigationError } from '../lib/failure';
import { formatGermanDate } from '../lib/money';
import ReceiptPdf from './ReceiptPdf';

function isPdf(name) {
  return String(name).toLowerCase().endsWith('.pdf');
}

const LOUPE_SIZE = 240;
const LOUPE_ZOOM = 3;

function moveLoupe(event, url, lens) {
  if (!lens) return;
  const rect = event.currentTarget.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
    lens.hidden = true;
    return;
  }
  lens.hidden = false;
  lens.style.left = `${event.clientX}px`;
  lens.style.top = `${event.clientY}px`;
  lens.style.backgroundImage = `url("${url}")`;
  lens.style.backgroundSize = `${rect.width * LOUPE_ZOOM}px ${rect.height * LOUPE_ZOOM}px`;
  lens.style.backgroundPosition = `${LOUPE_SIZE / 2 - x * LOUPE_ZOOM}px ${LOUPE_SIZE / 2 - y * LOUPE_ZOOM}px`;
}

export function FilePreview({ file, href, loupeHint, onClose }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const lensRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const [url, setUrl] = useState(null);
  const [pdfBytes, setPdfBytes] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const pdf = isPdf(file.name);

  useEffect(() => {
    dialogRef.current?.focus();
    document.body.classList.add('modal-open');

    function onKeyDown(event) {
      if (event.key === 'Escape') onCloseRef.current();
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('modal-open');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = '';

    setFailed(false);
    setUrl(null);
    setPdfBytes(null);

    async function load() {
      try {
        const response = await fetch(href, { signal: controller.signal });
        const type = (response.headers.get('content-type') ?? '').split(';')[0].trim();
        if (!response.ok || type.includes('text/html')) throw new Error('vorschau');
        const bytes = await response.arrayBuffer();
        if (pdf || type === 'application/pdf') {
          setPdfBytes(bytes);
          return;
        }
        objectUrl = URL.createObjectURL(
          new Blob([bytes], { type: type || 'application/octet-stream' })
        );
        setUrl(objectUrl);
      } catch (error) {
        if (error?.name === 'AbortError') return;
        setFailed(true);
      }
    }

    load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [href, pdf]);

  return createPortal(
    <>
      <div className="modal-backdrop fade show" onClick={() => onCloseRef.current()} />
      <div
        className="modal fade show d-block"
        role="presentation"
        onClick={() => onCloseRef.current()}
      >
        <div
          ref={dialogRef}
          className="modal-dialog modal-xl modal-dialog-scrollable"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title h5 text-break" id={titleId}>
                {file.name}
              </h2>
              <button
                className="btn-close"
                type="button"
                aria-label="Schließen"
                onClick={() => onCloseRef.current()}
              />
            </div>
            <div className="modal-body">
              {failed ? <p className="mb-0">Die Vorschau konnte nicht geladen werden.</p> : null}
              {!failed && !url && !pdfBytes ? <p className="mb-0">Vorschau wird geladen.</p> : null}
              {pdfBytes ? <ReceiptPdf data={pdfBytes} /> : null}
              {url && !pdf && !failed ? (
                <div className="receipt-preview-stage">
                  <img
                    className="receipt-preview-image"
                    src={url}
                    alt={file.name}
                    onError={() => setFailed(true)}
                    onPointerMove={(event) => {
                      if (event.pointerType === 'touch') return;
                      moveLoupe(event, url, lensRef.current);
                    }}
                    onPointerLeave={() => {
                      if (lensRef.current) lensRef.current.hidden = true;
                    }}
                  />
                  <p className="receipt-loupe-hint text-secondary small text-center mt-2 mb-0">
                    {loupeHint}
                  </p>
                </div>
              ) : null}
            </div>
            <div className="modal-footer">
              <a className="btn btn-primary" href={href}>
                Herunterladen
              </a>
            </div>
          </div>
        </div>
      </div>
      {url && !pdf && !failed ? <div ref={lensRef} className="receipt-loupe" hidden /> : null}
    </>,
    document.body
  );
}

function DocumentDate({ file, fields, action }) {
  const formRef = useRef(null);
  const fieldId = `document-date-${file.id}`;
  return (
    <form action={action} ref={formRef}>
      {fields.map((field) => (
        <input key={field.name} type="hidden" name={field.name} value={field.value} />
      ))}
      <input type="hidden" name="fileId" value={file.id} />
      <label className="visually-hidden" htmlFor={fieldId}>
        Datum für {file.name}
      </label>
      <input
        id={fieldId}
        className="document-date"
        type="date"
        name="documentDate"
        defaultValue={file.date || ''}
        onChange={() => formRef.current?.requestSubmit()}
      />
    </form>
  );
}

function rememberFailure(error) {
  const message = String(error?.message ?? '').slice(0, 180) || 'unbekannt';
  const stack = String(error?.stack ?? '').slice(0, 1200);
  void fetch('/api/fehler', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ scope: 'datei auswahl', message, stack }),
    keepalive: true,
  }).catch(() => {});
}

export default function StoredFiles({
  files,
  canChange,
  addAction,
  removeAction,
  fields,
  removeField,
  previewPath,
  addLabel,
  loupeHint,
  icon = 'bi-camera',
  dates = null,
}) {
  const [preview, setPreview] = useState(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <div className="d-flex flex-column align-items-start gap-1">
      {canChange ? (
        <>
          <label
            className={`btn btn-sm btn-outline-secondary receipt-add${pending ? ' disabled' : ''}`}
          >
            <i className={`bi ${icon}`} aria-hidden="true" />
            <span className="visually-hidden">{addLabel}</span>
            <input
              className="visually-hidden"
              type="file"
              name="files"
              accept="image/*,.pdf,.heic,.heif"
              multiple
              disabled={pending}
              onChange={(event) => {
                const input = event.currentTarget;
                const selected = Array.from(input.files ?? []);
                if (selected.length === 0) return;
                const data = new FormData();
                for (const field of fields) data.append(field.name, String(field.value));
                for (const file of selected) data.append('files', file);
                input.value = '';
                setFailed(false);
                startTransition(async () => {
                  try {
                    await addAction(data);
                  } catch (error) {
                    if (isNavigationError(error)) return;
                    setFailed(true);
                    rememberFailure(error);
                  }
                });
              }}
            />
          </label>
          {pending ? <p className="small text-secondary mb-0">Wird gespeichert.</p> : null}
          {failed ? (
            <div className="alert alert-warning mb-0 py-1 px-2" role="alert">
              Die Datei konnte nicht hinzugefügt werden.
            </div>
          ) : null}
        </>
      ) : null}
      {dates ? (
        <div className="table-responsive w-100">
          <table className="table table-sm bg-white mb-0 align-middle">
            <thead>
              <tr>
                <th className="document-date-col">
                  <DocumentSort sort={dates.sort} column="datum" active={dates.column} />
                </th>
                <th>
                  <DocumentSort sort={dates.sort} column="name" active={dates.column} />
                </th>
                {canChange ? (
                  <th className="member-delete-col">
                    <span className="visually-hidden">Entfernen</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {files.map((file) => (
                <tr key={file.id}>
                  <td className="small document-date-col">
                    {canChange ? (
                      <DocumentDate file={file} fields={fields} action={dates.action} />
                    ) : (
                      formatGermanDate(file.date) || '—'
                    )}
                  </td>
                  <td>
                    <button
                      className="btn btn-link btn-sm receipt-name p-0 text-start"
                      type="button"
                      onClick={() => setPreview(file)}
                    >
                      {file.name}
                    </button>
                  </td>
                  {canChange ? (
                    <td className="member-delete-col text-end">
                      <form action={removeAction}>
                        {fields.map((field) => (
                          <input
                            key={field.name}
                            type="hidden"
                            name={field.name}
                            value={field.value}
                          />
                        ))}
                        <input type="hidden" name={removeField} value={file.id} />
                        <button
                          className="btn btn-link btn-sm receipt-remove p-0"
                          type="submit"
                          aria-label={`${file.name} entfernen`}
                        >
                          <i className="bi bi-x-lg" aria-hidden="true" />
                        </button>
                      </form>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        files.map((file) => (
          <div className="d-flex align-items-start gap-1" key={file.id}>
            <button
              className="btn btn-link btn-sm receipt-name p-0 text-start"
              type="button"
              onClick={() => setPreview(file)}
            >
              {file.name}
            </button>
            {canChange ? (
              <form action={removeAction}>
                {fields.map((field) => (
                  <input key={field.name} type="hidden" name={field.name} value={field.value} />
                ))}
                <input type="hidden" name={removeField} value={file.id} />
                <button
                  className="btn btn-link btn-sm receipt-remove p-0"
                  type="submit"
                  aria-label={`${file.name} entfernen`}
                >
                  <i className="bi bi-x-lg" aria-hidden="true" />
                </button>
              </form>
            ) : null}
          </div>
        ))
      )}
      {preview ? (
        <FilePreview
          file={preview}
          href={`${previewPath}/${preview.id}`}
          loupeHint={loupeHint}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </div>
  );
}
