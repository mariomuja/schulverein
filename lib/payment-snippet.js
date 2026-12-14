import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'node:url';
import { bankRegionFromItems, paymentFromItems, pixelRegionFromLines } from './bank-region.mjs';
import { paymentFromInvoiceText, providerFromText } from './invoice-payment.mjs';
import { jpegStreams } from './read-invoice.js';

function fontUrl() {
  const folder = path.join(process.cwd(), 'node_modules', 'pdfjs-dist', 'standard_fonts');
  if (!fs.existsSync(folder)) return undefined;
  return `${pathToFileURL(folder).href}/`;
}

function crop(source, box) {
  const x = Math.max(0, Math.floor(Math.min(box.x0, box.x1)));
  const y = Math.max(0, Math.floor(Math.min(box.y0, box.y1)));
  const width = Math.min(source.width - x, Math.ceil(Math.abs(box.x1 - box.x0)));
  const height = Math.min(source.height - y, Math.ceil(Math.abs(box.y1 - box.y0)));
  if (width < 8 || height < 8) return null;
  const { createCanvas } = source.__canvas;
  const out = createCanvas(width, height);
  out.getContext('2d').drawImage(source, x, y, width, height, 0, 0, width, height);
  return out.toBuffer('image/png');
}

async function canvasApi() {
  return import('@napi-rs/canvas');
}

async function renderPageCrop(page, region) {
  const { createCanvas } = await canvasApi();
  const viewport = page.getViewport({ scale: 2 });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  canvas.__canvas = { createCanvas };
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  const scale = viewport.scale;
  return crop(canvas, {
    x0: region.x0 * scale,
    y0: viewport.height - region.y1 * scale,
    x1: region.x1 * scale,
    y1: viewport.height - region.y0 * scale,
  });
}

async function renderedPage(page) {
  const { createCanvas } = await canvasApi();
  const viewport = page.getViewport({ scale: 2 });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  canvas.__canvas = { createCanvas };
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  return canvas;
}

async function withProvider(found, image, recognize) {
  if (!found?.iban || found.holder || !image || !recognize) return found;
  const holder = await providerFromImage(image, recognize);
  return holder ? { ...found, holder } : found;
}

async function ocrStrips(canvas, recognize, seekProvider) {
  const strips = [
    { x0: canvas.width * 0.42, y0: canvas.height * 0.62, x1: canvas.width, y1: canvas.height },
    { x0: 0, y0: canvas.height * 0.68, x1: canvas.width, y1: canvas.height },
    { x0: canvas.width * 0.55, y0: 0, x1: canvas.width, y1: canvas.height },
    { x0: 0, y0: canvas.height * 0.45, x1: canvas.width, y1: canvas.height },
  ];
  for (const strip of strips) {
    const png = crop(canvas, strip);
    if (!png) continue;
    const found = await imageClip(png, recognize, seekProvider);
    if (found?.iban) return found;
  }
  return null;
}

async function pdfClip(content, recognize, seekProvider) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const options = {
    data: Uint8Array.from(Buffer.from(content)),
    isEvalSupported: false,
    useSystemFonts: true,
  };
  const standardFontDataUrl = fontUrl();
  if (standardFontDataUrl) options.standardFontDataUrl = standardFontDataUrl;
  const task = pdfjs.getDocument(options);
  const doc = await task.promise;
  try {
    const pages = Math.min(doc.numPages, 4);
    for (let number = 1; number <= pages; number += 1) {
      const page = await doc.getPage(number);
      const viewport = page.getViewport({ scale: 1 });
      const pageSize = { width: viewport.width, height: viewport.height };
      const text = await page.getTextContent();
      let found = paymentFromItems(text.items, pageSize, 'pdf', { seekProvider });
      if (found?.iban) {
        let png = null;
        try {
          const region = bankRegionFromItems(text.items, found.iban, pageSize);
          if (region) png = await renderPageCrop(page, region);
        } catch {
          png = null;
        }
        if (seekProvider && !found.holder && recognize) {
          try {
            const image = await renderedPage(page);
            found = await withProvider(found, image, recognize);
          } catch {
            // Der Kontoinhaber bleibt leer, die IBAN bleibt.
          }
        }
        return { ...found, png };
      }
      if (recognize) {
        try {
          const image = await renderedPage(page);
          const fromStrips = await ocrStrips(image, recognize, seekProvider);
          if (fromStrips?.iban)
            return seekProvider ? withProvider(fromStrips, image, recognize) : fromStrips;
        } catch {
          // Danach bleibt die eingebettete Bildstrecke.
        }
      }
    }
  } finally {
    try {
      if (typeof doc.destroy === 'function') await doc.destroy();
    } catch {
      // Der Ausschnitt ist schon erzeugt.
    }
  }
  return null;
}

async function ocrImage(bytes) {
  const { createWorker } = await import('tesseract.js');
  const os = await import('os');
  const worker = await createWorker('deu', 1, {
    cachePath: path.join(os.tmpdir(), 'schulverein-tess'),
    logger: () => {},
    errorHandler: () => {},
  });
  try {
    const result = await worker.recognize(Buffer.from(bytes), {}, { text: true, blocks: true });
    const lines = [];
    for (const block of result?.data?.blocks ?? []) {
      for (const paragraph of block.paragraphs ?? []) {
        for (const line of paragraph.lines ?? []) {
          const words = (line.words ?? []).filter((word) => word?.bbox);
          if (words.length) {
            for (const word of words) lines.push({ text: word.text ?? '', bbox: word.bbox });
          } else {
            lines.push({ text: line.text ?? '', bbox: line.bbox });
          }
        }
      }
    }
    return { text: String(result?.data?.text ?? ''), lines };
  } finally {
    await worker.terminate();
  }
}

async function imageClip(bytes, recognize, seekProvider = false) {
  const read = await recognize(bytes);
  const options = { seekProvider };
  let found = paymentFromInvoiceText(read?.text, options);
  if (!found?.iban && !(read?.lines ?? []).length) return null;
  try {
    const { createCanvas, loadImage } = await canvasApi();
    const image = await loadImage(Buffer.from(bytes));
    const placed = paymentFromItems(
      (read?.lines ?? []).map((line) => ({ text: line.text, box: line.bbox })),
      { width: image.width, height: image.height },
      'pixel',
      options
    );
    if (placed?.iban) found = placed;
    if (!found?.iban) return null;
    const region = pixelRegionFromLines(read.lines, found.iban, image.width, image.height);
    if (!region) return { ...found, png: null };
    const canvas = createCanvas(image.width, image.height);
    canvas.__canvas = { createCanvas };
    canvas.getContext('2d').drawImage(image, 0, 0);
    return { ...found, png: crop(canvas, region) };
  } catch {
    return { ...found, png: null };
  }
}

async function zonePng(image, box) {
  const { createCanvas } = await canvasApi();
  const x = Math.max(0, Math.floor(box.x0));
  const y = Math.max(0, Math.floor(box.y0));
  const width = Math.min(image.width - x, Math.ceil(box.x1 - box.x0));
  const height = Math.min(image.height - y, Math.ceil(box.y1 - box.y0));
  if (width < 8 || height < 8) return null;
  const canvas = createCanvas(width, height);
  canvas.getContext('2d').drawImage(image, x, y, width, height, 0, 0, width, height);
  return canvas.toBuffer('image/png');
}

async function providerFromImage(image, recognize) {
  const bands = [
    { x0: 0, y0: 0, x1: image.width, y1: image.height * 0.28 },
    { x0: image.width * 0.55, y0: 0, x1: image.width, y1: image.height },
    { x0: 0, y0: image.height * 0.7, x1: image.width, y1: image.height },
  ];
  for (const band of bands) {
    const png = await zonePng(image, band);
    if (!png) continue;
    const read = await recognize(png);
    const name = providerFromText(read?.text);
    if (name) return name;
  }
  return '';
}

async function clipPhoto(content, recognize, seekProvider) {
  let image = null;
  let found = null;
  try {
    const { loadImage } = await canvasApi();
    image = await loadImage(Buffer.from(content));
    const zones = [
      { x0: image.width * 0.42, y0: image.height * 0.62, x1: image.width, y1: image.height },
      { x0: 0, y0: image.height * 0.7, x1: image.width, y1: image.height },
      { x0: image.width * 0.55, y0: 0, x1: image.width, y1: image.height },
    ];
    for (const zone of zones) {
      const png = await zonePng(image, zone);
      if (!png) continue;
      found = await imageClip(png, recognize, seekProvider);
      if (found?.iban) break;
    }
  } catch {
    image = null;
  }
  if (!found?.iban) found = await imageClip(content, recognize, seekProvider);
  if (seekProvider && found?.iban && !found.holder && image) {
    const holder = await providerFromImage(image, recognize);
    if (holder) found = { ...found, holder };
  }
  return found;
}

async function clipOne(file, recognize, seekProvider) {
  const name = String(file?.name ?? '');
  const type = String(file?.type ?? '');
  const content = file?.content;
  const pdf = type === 'application/pdf' || name.toLowerCase().endsWith('.pdf');
  if (pdf) {
    try {
      const fromText = await pdfClip(content, recognize, seekProvider);
      if (fromText?.iban) return fromText;
    } catch {
      // Danach bleibt die eingebettete Bildstrecke.
    }
    for (const image of jpegStreams(content)) {
      const found = await clipPhoto(image, recognize, seekProvider);
      if (found?.iban) return found;
    }
    return null;
  }
  if (type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(name)) {
    return clipPhoto(content, recognize, seekProvider);
  }
  return null;
}

/** Cap OCR/PDF work per request; larger batches belong in an async job later. */
export const maxInvoiceClipFiles = 4;

export async function clipInvoiceFiles(files, recognize = ocrImage, options = {}) {
  const seekProvider = options.seekProvider === true;
  for (const file of (files ?? []).slice(0, maxInvoiceClipFiles)) {
    const content = file?.content;
    if (Buffer.isBuffer(content) && content.length > 4 * 1024 * 1024) continue;
    const found = await clipOne(file, recognize, seekProvider);
    if (found?.iban) return found;
  }
  return null;
}
