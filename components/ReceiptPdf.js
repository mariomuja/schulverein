'use client';

import { useEffect, useRef, useState } from 'react';

const PAGE_LIMIT = 40;

export default function ReceiptPdf({ data }) {
  const hostRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(true);
  const [morePages, setMorePages] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    let cancelled = false;
    let documentTask = null;
    let pdf = null;
    const renders = [];

    async function draw() {
      const pdfjs = await import('pdfjs-dist');
      if (cancelled) return;
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      documentTask = pdfjs.getDocument({
        data: data.slice(0),
        wasmUrl: '/pdfjs/wasm/',
        standardFontDataUrl: '/pdfjs/standard_fonts/',
      });
      pdf = await documentTask.promise;
      if (cancelled) return;

      const width = Math.max(host.clientWidth, 280);
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const pageCount = Math.min(pdf.numPages, PAGE_LIMIT);
      host.replaceChildren();
      setMorePages(pdf.numPages > PAGE_LIMIT);

      for (let number = 1; number <= pageCount; number += 1) {
        if (cancelled) return;
        const page = await pdf.getPage(number);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: (width / base.width) * pixelRatio,
        });
        const canvas = document.createElement('canvas');
        canvas.className = 'receipt-pdf-page';
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `Seite ${number} von ${pdf.numPages}`);
        host.appendChild(canvas);
        const render = page.render({ canvas, viewport });
        renders.push(render);
        await render.promise;
        if (!cancelled) setPending(false);
      }
    }

    draw().catch(() => {
      if (!cancelled) setFailed(true);
    });

    return () => {
      cancelled = true;
      for (const render of renders) {
        try {
          render.cancel();
        } catch {
          // Eine fertige Seite lässt sich nicht mehr abbrechen.
        }
      }
      documentTask?.destroy().catch(() => {});
    };
  }, [data]);

  return (
    <>
      {failed ? <p className="mb-0">Die Vorschau konnte nicht geladen werden.</p> : null}
      {!failed && pending ? <p className="mb-2">Vorschau wird geladen.</p> : null}
      <div ref={hostRef} className="receipt-pdf-pages" />
      {morePages ? (
        <p className="text-secondary small mt-2 mb-0">
          Weitere Seiten stehen über Herunterladen bereit.
        </p>
      ) : null}
    </>
  );
}
