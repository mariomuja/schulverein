import os from 'os';
import path from 'path';
import { paymentFromInvoiceText } from './invoice-payment.mjs';

const imageTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

function asBytes(content) {
  if (content instanceof Uint8Array) return Buffer.from(content);
  return Buffer.from(content ?? []);
}

export function jpegStreams(content) {
  const bytes = asBytes(content);
  const images = [];
  let from = 0;
  while (images.length < 2 && from < bytes.length) {
    const at = bytes.indexOf(Buffer.from([0xff, 0xd8, 0xff]), from);
    if (at < 0) break;
    const stop = bytes.indexOf(Buffer.from([0xff, 0xd9]), at + 3);
    if (stop < 0) break;
    const image = bytes.subarray(at, stop + 2);
    if (image.length >= 8000 && image.length <= 4 * 1024 * 1024) images.push(image);
    from = stop + 2;
  }
  return images;
}

async function pdfText(content) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({
    data: Uint8Array.from(asBytes(content)),
    isEvalSupported: false,
    useSystemFonts: true,
  });
  const doc = await task.promise;
  try {
    const parts = [];
    const pages = Math.min(doc.numPages, 4);
    for (let number = 1; number <= pages; number += 1) {
      const page = await doc.getPage(number);
      const text = await page.getTextContent();
      parts.push(text.items.map((item) => `${item.str ?? ''}${item.hasEOL ? '\n' : ' '}`).join(''));
    }
    return parts.join('\n');
  } finally {
    try {
      if (typeof doc.destroy === 'function') await doc.destroy();
    } catch {
      // Der Text ist schon gelesen.
    }
  }
}

async function recognizeWithTesseract(chunks) {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('deu', 1, {
    cachePath: path.join(os.tmpdir(), 'schulverein-tess'),
    logger: () => {},
    errorHandler: () => {},
  });
  try {
    const parts = [];
    for (const chunk of chunks) {
      const result = await worker.recognize(chunk);
      parts.push(String(result?.data?.text ?? ''));
      if (paymentFromInvoiceText(parts.join('\n'))?.iban) break;
    }
    return parts.join('\n');
  } finally {
    await worker.terminate();
  }
}

function isPdf(file) {
  return (
    file.type === 'application/pdf' ||
    String(file.name ?? '')
      .toLowerCase()
      .endsWith('.pdf')
  );
}

function isImage(file) {
  if (imageTypes.has(file.type)) return true;
  return /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(String(file.name ?? ''));
}

export async function readInvoiceFiles(files, recognize = recognizeWithTesseract) {
  const parts = [];
  let failed = false;
  for (const file of (files ?? []).slice(0, 8)) {
    try {
      if (isPdf(file)) {
        let text = '';
        try {
          text = await pdfText(file.content);
        } catch {
          text = '';
        }
        parts.push(text);
        if (!paymentFromInvoiceText(parts.join('\n'))?.iban) {
          const images = jpegStreams(file.content);
          if (images.length) parts.push(await recognize(images));
        }
      } else if (isImage(file)) {
        parts.push(await recognize([asBytes(file.content)]));
      }
    } catch {
      failed = true;
    }
    if (paymentFromInvoiceText(parts.join('\n'))?.iban) break;
  }
  const found = paymentFromInvoiceText(parts.join('\n'));
  if (found?.iban) return found;
  if (failed && !parts.some((part) => String(part ?? '').trim())) {
    throw new Error('ocr');
  }
  return null;
}
