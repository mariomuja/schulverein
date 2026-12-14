// Local generator using vendored fonts in assets/fonts. Not part of the running app.
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { PDFDocument } from 'pdf-lib';
import QRCode from 'qrcode';
import { joinCopy, joinFont, joinLanguages } from '../lib/join-i18n.mjs';
import { renderJoinPoster } from '../lib/join-poster.js';
import { joinFormUrl } from '../lib/join-form-url.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'join');
const previewDir = join(root, 'scripts', '_preview');
const clubEmail = 'schulverein@gymnasium-heidberg.de';
const scale = 2;
const fontsDir = join(root, 'assets', 'fonts');

GlobalFonts.registerFromPath(join(fontsDir, 'NotoSans-Regular.ttf'), 'Noto Sans');
GlobalFonts.registerFromPath(join(fontsDir, 'NotoSans-Bold.ttf'), 'Noto Sans Bold');
GlobalFonts.registerFromPath(join(fontsDir, 'NotoSansArabic-Regular.ttf'), 'Noto Sans Arabic');
GlobalFonts.registerFromPath(join(fontsDir, 'NotoSansArabic-Bold.ttf'), 'Noto Sans Arabic Bold');
GlobalFonts.registerFromPath(join(fontsDir, 'NotoSansBengali-Regular.ttf'), 'Noto Sans Bengali');
GlobalFonts.registerFromPath(join(fontsDir, 'NotoSansBengali-Bold.ttf'), 'Noto Sans Bengali Bold');
GlobalFonts.registerFromPath(
  join(fontsDir, 'NotoSansDevanagari-Regular.ttf'),
  'Noto Sans Devanagari'
);
GlobalFonts.registerFromPath(
  join(fontsDir, 'NotoSansDevanagari-Bold.ttf'),
  'Noto Sans Devanagari Bold'
);
GlobalFonts.registerFromPath(join(fontsDir, 'NotoSansThai-Regular.ttf'), 'Noto Sans Thai');
GlobalFonts.registerFromPath(join(fontsDir, 'NotoSansThai-Bold.ttf'), 'Noto Sans Thai Bold');
GlobalFonts.registerFromPath(join(fontsDir, 'wqy-microhei.ttc'), 'WenQuanYi Micro Hei');

function shape(text, rtl) {
  if (!rtl) return text;
  return String(text).replace(
    /(?:[A-Za-z0-9@][A-Za-z0-9@.+_-]*)(?:\s+[A-Za-z0-9@][A-Za-z0-9@.+_-]*)*/g,
    (run) => `\u2068${run.replace(/ /g, '\u00A0')}\u2069`
  );
}

function wrap(ctx, text, maxWidth) {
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
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function blank(widthPt, heightPt) {
  const canvas = createCanvas(Math.round(widthPt * scale), Math.round(heightPt * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#111111';
  ctx.textBaseline = 'top';
  return { canvas, ctx };
}

function loadFont(ctx, family, sizePt) {
  ctx.font = `${Math.round(sizePt * scale)}px "${family}"`;
}

function drawLines(ctx, lines, x, y, width, leadingPt, rtl) {
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  const origin = rtl ? x + width : x;
  let cursor = y;
  for (const line of lines) {
    ctx.fillText(line, origin * scale, cursor * scale);
    cursor += leadingPt;
  }
  return cursor;
}

function drawParagraph(ctx, text, x, y, width, sizePt, leadingPt, family, rtl) {
  loadFont(ctx, family, sizePt);
  return drawLines(ctx, wrap(ctx, shape(text, rtl), width * scale), x, y, width, leadingPt, rtl);
}

async function pdfFromCanvases(canvases, size) {
  const pdf = await PDFDocument.create();
  for (const canvas of canvases) {
    const page = pdf.addPage(size);
    const image = await pdf.embedPng(canvas.toBuffer('image/png'));
    page.drawImage(image, { x: 0, y: 0, width: size[0], height: size[1] });
  }
  return Buffer.from(await pdf.save());
}

function columnFrame(pageWidth) {
  const margin = 28;
  const gutter = 16;
  const width = (pageWidth - margin * 2 - gutter * 2) / 3;
  return [0, 1, 2].map((index) => margin + index * (width + gutter));
}

async function flyerPages(lang, qr, logo) {
  const copy = joinCopy(lang);
  const font = joinFont(lang);
  const rtl = copy.dir === 'rtl';
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const xs = columnFrame(pageWidth);
  const columnWidth = xs[1] - xs[0] - 16;
  const pages = [];

  {
    const { canvas, ctx } = blank(pageWidth, pageHeight);
    const logoHeight = 34;
    const logoWidth = Math.min(columnWidth, (logo.width / logo.height) * logoHeight);
    xs.forEach((x, index) => {
      if (index > 0) {
        ctx.strokeStyle = '#d7dde3';
        ctx.lineWidth = scale;
        ctx.beginPath();
        ctx.moveTo((x - 8) * scale, 24 * scale);
        ctx.lineTo((x - 8) * scale, (pageHeight - 24) * scale);
        ctx.stroke();
      }
      const logoX = x + (columnWidth - logoWidth) / 2;
      ctx.drawImage(logo, logoX * scale, 22 * scale, logoWidth * scale, logoHeight * scale);
    });
    const top = 22 + logoHeight + 16;
    const blocks = [
      [copy.flyerContribTitle, [copy.flyerContrib1, copy.flyerContrib2]],
      [copy.flyerContactTitle, [copy.flyerContact, clubEmail]],
      [
        copy.flyerWelcomeTitle,
        [
          copy.flyerDear,
          copy.flyerWelcome1,
          copy.flyerWelcome2,
          copy.flyerWelcome3,
          copy.flyerSign,
        ],
      ],
    ];
    blocks.forEach(([title, paragraphs], index) => {
      let y = drawParagraph(ctx, title, xs[index], top, columnWidth, 16, 20, font.bold, rtl);
      y += 6;
      for (const paragraph of paragraphs) {
        y = drawParagraph(ctx, paragraph, xs[index], y, columnWidth, 11, 15, font.text, rtl);
        y += 8;
      }
    });
    pages.push(canvas);
  }

  {
    const { canvas, ctx } = blank(pageWidth, pageHeight);
    let y = drawParagraph(
      ctx,
      copy.flyerServicesTitle,
      xs[0],
      28,
      columnWidth,
      16,
      20,
      font.bold,
      rtl
    );
    y += 6;
    y = drawParagraph(ctx, copy.flyerServicesIntro, xs[0], y, columnWidth, 11, 15, font.text, rtl);
    y += 6;
    for (const item of copy.flyerServices) {
      y = drawParagraph(ctx, `• ${item}`, xs[0], y, columnWidth, 11, 15, font.text, rtl);
      y += 4;
    }
    y = drawParagraph(ctx, copy.flyerParentsTitle, xs[1], 28, columnWidth, 16, 20, font.bold, rtl);
    y += 6;
    for (const paragraph of [
      copy.flyerParents1,
      copy.flyerParents2,
      copy.flyerParents3,
      copy.flyerParents4,
      copy.flyerParents5,
      copy.flyerParents6,
    ]) {
      y = drawParagraph(ctx, paragraph, xs[1], y, columnWidth, 11, 15, font.text, rtl);
      y += 8;
    }
    y = drawParagraph(ctx, copy.flyerJoinTitle, xs[2], 28, columnWidth, 16, 20, font.bold, rtl);
    y += 6;
    y = drawParagraph(ctx, copy.flyerJoin, xs[2], y, columnWidth, 11, 15, font.text, rtl);
    y += 8;
    y = drawParagraph(ctx, copy.flyerScan, xs[2], y, columnWidth, 11, 15, font.text, rtl);
    y += 8;
    const qrSize = 108;
    const qrX = xs[2] + (columnWidth - qrSize) / 2;
    ctx.drawImage(qr, qrX * scale, y * scale, qrSize * scale, qrSize * scale);
    y += qrSize + 10;
    y = drawParagraph(ctx, copy.flyerNotice, xs[2], y, columnWidth, 10, 13, font.text, rtl);
    y += 8;
    drawParagraph(ctx, copy.flyerBye, xs[2], y, columnWidth, 11, 15, font.text, rtl);
    pages.push(canvas);
  }

  return { pdf: await pdfFromCanvases(pages, [pageWidth, pageHeight]), pages };
}

mkdirSync(outDir, { recursive: true });
mkdirSync(previewDir, { recursive: true });
const qrBuffer = await QRCode.toBuffer(joinFormUrl, {
  type: 'png',
  margin: 1,
  width: 900,
  errorCorrectionLevel: 'M',
});
const qr = await loadImage(qrBuffer);
const logo = await loadImage(join(root, 'public', 'logo.png'));
const preview = new Set(['ar', 'hi', 'zh', 'de']);

for (const language of joinLanguages) {
  const madePoster = await renderJoinPoster(language.id);
  writeFileSync(join(outDir, `poster-${language.id}.pdf`), madePoster.pdf);
  const madeFlyer = await flyerPages(language.id, qr, logo);
  if (language.id !== 'de') writeFileSync(join(outDir, `flyer-${language.id}.pdf`), madeFlyer.pdf);
  if (preview.has(language.id)) {
    writeFileSync(join(previewDir, `poster-${language.id}.png`), madePoster.png);
    writeFileSync(
      join(previewDir, `flyer-${language.id}-1.png`),
      madeFlyer.pages[0].toBuffer('image/png')
    );
    writeFileSync(
      join(previewDir, `flyer-${language.id}-2.png`),
      madeFlyer.pages[1].toBuffer('image/png')
    );
  }
  console.log(language.id, madePoster.pdf.length, madeFlyer.pdf.length);
}
