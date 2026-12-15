import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import QRCode from 'qrcode';
import { joinCopy, joinFont, joinLanguage } from './join-i18n.mjs';
import { joinFormPublicUrl, joinFormUrl } from './join-form-url.js';

const pageWidth = 595.28;
const pageHeight = 841.89;
const scale = 2;
const darkRed = '#6b1018';
const muted = '#6c757d';
const line = '#dee2e6';
const linkBlue = '#084298';
const linkBlueRgb = rgb(8 / 255, 66 / 255, 152 / 255);
const clubEmail = 'schulverein@gymnasium-heidberg.de';
const footerAddress = 'Schulverein des Gymnasiums Heidberg e.V.';
const posterUrlSize = 20;
const posterUrlQrGap = 18;

const fontFiles = [
  ['PatrickHand-Regular.ttf', 'Patrick Hand'],
  ['NotoSans-Regular.ttf', 'Noto Sans'],
  ['NotoSans-Bold.ttf', 'Noto Sans Bold'],
  ['NotoSansArabic-Regular.ttf', 'Noto Sans Arabic'],
  ['NotoSansArabic-Bold.ttf', 'Noto Sans Arabic Bold'],
  ['NotoSansBengali-Regular.ttf', 'Noto Sans Bengali'],
  ['NotoSansBengali-Bold.ttf', 'Noto Sans Bengali Bold'],
  ['NotoSansDevanagari-Regular.ttf', 'Noto Sans Devanagari'],
  ['NotoSansDevanagari-Bold.ttf', 'Noto Sans Devanagari Bold'],
  ['NotoSansThai-Regular.ttf', 'Noto Sans Thai'],
  ['NotoSansThai-Bold.ttf', 'Noto Sans Thai Bold'],
  ['wqy-microhei.ttc', 'WenQuanYi Micro Hei'],
  // Optional/local-only face — skipped when absent so CI stays portable.
  ['MissingOptional.ttf', 'Optional Poster Face'],
];
let fontsReady = false;
let fontsDirOverride = null;

export function resetJoinPosterFonts() {
  fontsReady = false;
}

export function setPosterFontsDirsForTests(dirs) {
  fontsDirOverride = dirs;
}

const gapBeforeUrl = 36;

export function computePosterQrSize(blockBottom) {
  const footerClearance = 92;
  return Math.min(
    250,
    pageHeight - footerClearance - (blockBottom + gapBeforeUrl + posterUrlSize + posterUrlQrGap)
  );
}

function fontsDirectories() {
  if (fontsDirOverride) return fontsDirOverride;
  return [
    path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'fonts'),
    path.join(process.cwd(), 'assets', 'fonts'),
  ];
}

function registerFonts() {
  if (fontsReady) return;
  let registeredCore = false;
  for (const fontsDir of fontsDirectories()) {
    for (const [file, family] of fontFiles) {
      const full = path.join(fontsDir, file);
      if (!existsSync(full)) continue;
      GlobalFonts.registerFromPath(full, family);
      if (family === 'Patrick Hand' || family === 'Noto Sans') registeredCore = true;
    }
  }
  if (!registeredCore) {
    throw new Error('Poster fonts missing under assets/fonts (blank canvas text on Vercel).');
  }
  fontsReady = true;
}

/** Kept for unit tests that pass a pdf-lib font. */
export function wrap(text, font, size, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function shape(text, rtl) {
  if (!rtl) return text;
  return String(text).replace(
    /(?:[A-Za-z0-9@][A-Za-z0-9@.+_-]*)(?:\s+[A-Za-z0-9@][A-Za-z0-9@.+_-]*)*/g,
    (run) => `\u2068${run.replace(/ /g, '\u00A0')}\u2069`
  );
}

export function wrapCanvas(ctx, text, maxWidth) {
  const lines = [];
  let current = '';
  const words = String(text).split(/\s+/).filter(Boolean);
  for (const word of words) {
    if (ctx.measureText(word).width > maxWidth) {
      if (current) lines.push(current);
      current = '';
      let chunk = '';
      for (const char of word) {
        const next = chunk + char;
        if (ctx.measureText(next).width <= maxWidth) chunk = next;
        else {
          if (chunk) lines.push(chunk);
          chunk = char;
        }
      }
      current = chunk;
      continue;
    }
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) current = next;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function loadFont(ctx, family, sizePt, weight) {
  const bold = weight === 'bold' ? 'bold ' : '';
  ctx.font = `${bold}${Math.round(sizePt * scale)}px "${family}"`;
}

function drawLines(ctx, lines, x, y, width, leadingPt, rtl) {
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  const origin = rtl ? x + width : x;
  let cursor = y;
  for (const lineText of lines) {
    ctx.fillText(lineText, origin * scale, cursor * scale);
    cursor += leadingPt;
  }
  return cursor;
}

function drawParagraph(ctx, text, x, y, width, sizePt, leadingPt, family, rtl, weight) {
  loadFont(ctx, family, sizePt, weight);
  return drawLines(
    ctx,
    wrapCanvas(ctx, shape(text, rtl), width * scale),
    x,
    y,
    width,
    leadingPt,
    rtl
  );
}

export function drawCentered(ctx, text, centerX, y, width, sizePt, leadingPt, family, rtl, weight) {
  loadFont(ctx, family, sizePt, weight);
  const lines = wrapCanvas(ctx, shape(text, rtl), width * scale);
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  let cursor = y;
  for (const lineText of lines) {
    ctx.fillText(lineText, centerX * scale, cursor * scale);
    cursor += leadingPt;
  }
  return cursor;
}

const titleEmphasis = 'Schulverein';

/** Centered title with a heavier “Schulverein” than the surrounding words. */
export function drawCenteredTitleEmphasis(
  ctx,
  text,
  centerX,
  y,
  width,
  sizePt,
  leadingPt,
  family,
  rtl
) {
  loadFont(ctx, family, sizePt);
  const lines = wrapCanvas(ctx, shape(text, rtl), width * scale);
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  let cursor = y;
  for (const lineText of lines) {
    const parts = String(lineText).split(/(Schulverein)/g);
    const widths = parts.map((part) => {
      if (!part) return 0;
      loadFont(ctx, family, sizePt, part === titleEmphasis ? 'bold' : undefined);
      return ctx.measureText(part).width;
    });
    const total = widths.reduce((sum, value) => sum + value, 0);
    let x = centerX * scale - total / 2;
    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index];
      if (!part) continue;
      const heavy = part === titleEmphasis;
      loadFont(ctx, family, sizePt, heavy ? 'bold' : undefined);
      ctx.fillStyle = darkRed;
      if (heavy) {
        // Faux-bold in the same dark red as the guarantee line.
        const offset = Math.max(1, Math.round(sizePt * scale * 0.02));
        ctx.fillText(part, x + offset, cursor * scale);
        ctx.fillText(part, x, cursor * scale + offset);
      }
      ctx.fillText(part, x, cursor * scale);
      x += widths[index];
    }
    cursor += leadingPt;
  }
  return cursor;
}

function titleEdges(ctx, text, centerX, width, sizePt, family, rtl) {
  loadFont(ctx, family, sizePt);
  const lines = wrapCanvas(ctx, shape(text, rtl), width * scale);
  let widest = 0;
  for (const lineText of lines) {
    const parts = String(lineText).split(/(Schulverein)/g);
    let lineWidth = 0;
    for (const part of parts) {
      if (!part) continue;
      loadFont(ctx, family, sizePt, part === titleEmphasis ? 'bold' : undefined);
      lineWidth += ctx.measureText(part).width;
    }
    widest = Math.max(widest, lineWidth);
  }
  const left = centerX - widest / (2 * scale);
  return { left, right: left + widest / scale };
}

export async function renderJoinPoster(lang, options = {}) {
  registerFonts();
  const language = joinLanguage(lang);
  const copy = joinCopy(language);
  const font = joinFont(language);
  const rtl = copy.dir === 'rtl';
  const canvas = createCanvas(Math.round(pageWidth * scale), Math.round(pageHeight * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#111111';

  const side = 24;
  const top = 48;
  const maxWidth = pageWidth - side * 2;
  const titleSize = 50;
  const edges = titleEdges(
    ctx,
    copy.posterTitle,
    pageWidth / 2,
    maxWidth,
    titleSize,
    font.title,
    rtl
  );
  let y = drawCenteredTitleEmphasis(
    ctx,
    copy.posterTitle,
    pageWidth / 2,
    top,
    maxWidth,
    titleSize,
    58,
    font.title,
    rtl
  );
  y += 22;
  ctx.fillStyle = '#111111';
  const gutter = 40;
  const columnWidth = (edges.right - edges.left - gutter) / 2;
  // A few points to the right of the title edge. The guarantee column stays put.
  const headingNudge = 6;
  const leftX = edges.left + headingNudge;
  const rightX = edges.left + columnWidth + gutter;
  const headingBottom = drawParagraph(
    ctx,
    copy.posterHeading,
    leftX,
    y,
    columnWidth,
    18,
    23,
    font.bold,
    rtl,
    'bold'
  );
  const paragraphTop = headingBottom + 6;
  const leftBottom = drawParagraph(
    ctx,
    copy.posterBody,
    leftX,
    paragraphTop,
    columnWidth,
    16,
    18,
    font.text,
    rtl
  );
  ctx.fillStyle = darkRed;
  const rightBottom = drawParagraph(
    ctx,
    copy.posterGuarantee,
    rightX,
    paragraphTop,
    columnWidth,
    18,
    23,
    font.bold,
    rtl,
    'bold'
  );

  const blockBottom = Math.max(leftBottom, rightBottom);
  const urlSize = posterUrlSize;
  const gapUrlToQr = posterUrlQrGap;
  const qrSize =
    typeof options.qrSize === 'number' ? options.qrSize : computePosterQrSize(blockBottom);
  const urlTop = blockBottom + gapBeforeUrl;
  const qrTop = urlTop + urlSize + gapUrlToQr;
  if (qrSize > 48) {
    const png = await QRCode.toBuffer(joinFormUrl, {
      type: 'png',
      margin: 1,
      width: 960,
      errorCorrectionLevel: 'M',
    });
    const qr = await loadImage(png);
    ctx.drawImage(
      qr,
      ((pageWidth - qrSize) / 2) * scale,
      qrTop * scale,
      qrSize * scale,
      qrSize * scale
    );
  }

  ctx.strokeStyle = line;
  ctx.lineWidth = scale;
  ctx.beginPath();
  ctx.moveTo(side * scale, (pageHeight - 64) * scale);
  ctx.lineTo((pageWidth - side) * scale, (pageHeight - 64) * scale);
  ctx.stroke();

  ctx.fillStyle = muted;
  drawCentered(
    ctx,
    footerAddress,
    pageWidth / 2,
    pageHeight - 56,
    maxWidth,
    12,
    15,
    font.text,
    false
  );
  ctx.fillStyle = '#111111';
  drawCentered(
    ctx,
    clubEmail,
    pageWidth / 2,
    pageHeight - 40,
    maxWidth,
    14,
    17,
    font.bold,
    false,
    'bold'
  );

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([pageWidth, pageHeight]);
  const image = await pdf.embedPng(canvas.toBuffer('image/png'));
  page.drawImage(image, { x: 0, y: 0, width: pageWidth, height: pageHeight });
  // Bold blue URL as real PDF text (above QR; searchable / covered by tests).
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const urlWidth = bold.widthOfTextAtSize(joinFormPublicUrl, urlSize);
  page.drawText(joinFormPublicUrl, {
    x: (pageWidth - urlWidth) / 2,
    y: pageHeight - urlTop - urlSize,
    size: urlSize,
    font: bold,
    color: linkBlueRgb,
  });

  // Preview PNG includes the URL visually as well.
  ctx.fillStyle = linkBlue;
  loadFont(ctx, font.bold, urlSize, 'bold');
  ctx.textAlign = 'center';
  ctx.direction = 'ltr';
  ctx.fillText(joinFormPublicUrl, (pageWidth / 2) * scale, urlTop * scale);

  return {
    pdf: Buffer.from(await pdf.save()),
    png: canvas.toBuffer('image/png'),
  };
}

export async function joinPosterPdf(lang, options) {
  return (await renderJoinPoster(lang, options)).pdf;
}
