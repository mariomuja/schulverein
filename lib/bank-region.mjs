import { cleanIban } from './iban.mjs';
import { paymentFromInvoiceText, providerFromText } from './invoice-payment.mjs';

export function pdfItemBox(item) {
  const x = Number(item?.transform?.[4]);
  const y = Number(item?.transform?.[5]);
  const width = Number(item?.width);
  const height = Number(item?.height) || Math.abs(Number(item?.transform?.[3] ?? 0));
  if (!Number.isFinite(x) || !Number.isFinite(y) || !(width > 0) || !(height > 0)) return null;
  return { x0: x, y0: y, x1: x + width, y1: y + height };
}

export function unionBox(boxes) {
  const list = (boxes ?? []).filter(Boolean);
  if (!list.length) return null;
  return list.reduce((sum, box) => ({
    x0: Math.min(sum.x0, box.x0),
    y0: Math.min(sum.y0, box.y0),
    x1: Math.max(sum.x1, box.x1),
    y1: Math.max(sum.y1, box.y1),
  }));
}

export function expandBox(box, pad) {
  if (!box) return null;
  return {
    x0: box.x0 - pad,
    y0: box.y0 - pad,
    x1: box.x1 + pad,
    y1: box.y1 + pad,
  };
}

function lineText(entries) {
  return cleanIban(entries.map((entry) => entry.text).join(''));
}

function groupLines(entries, tolerance, maxGap = 80) {
  const lines = [];
  const ordered = [...entries].sort((a, b) => b.box.y0 - a.box.y0 || a.box.x0 - b.box.x0);
  for (const entry of ordered) {
    const line = lines.find((group) => {
      if (Math.abs(group.y - entry.box.y0) >= tolerance) return false;
      return entry.box.x0 - group.box.x1 < maxGap;
    });
    if (line) {
      line.entries.push(entry);
      line.box = unionBox([line.box, entry.box]);
    } else {
      lines.push({ y: entry.box.y0, entries: [entry], box: entry.box });
    }
  }
  return lines;
}

function matchingLine(lines, iban) {
  const target = cleanIban(iban);
  if (target.length < 8) return -1;
  return lines.findIndex((line) => lineText(line.entries).includes(target));
}

export function paymentSpot(box, page, origin) {
  if (!page?.width || !page?.height || !box) return 'body';
  const y = (box.y0 + box.y1) / 2;
  const x = (box.x0 + box.x1) / 2;
  const footer = origin === 'pixel' ? y > page.height * 0.68 : y < page.height * 0.32;
  if (footer) return 'footer';
  if (x > page.width * 0.58) return 'right';
  return 'body';
}

function lineString(line) {
  return [...line.entries]
    .sort((a, b) => a.box.x0 - b.box.x0)
    .map((entry) => entry.text)
    .join(' ');
}

export function paymentFromItems(items, page, origin = 'pdf', options = {}) {
  const entries = [];
  for (const item of items ?? []) {
    const box =
      origin === 'pixel'
        ? item.box?.x1 > item.box?.x0 && item.box?.y1 > item.box?.y0
          ? item.box
          : null
        : pdfItemBox(item);
    if (!box) continue;
    entries.push({ text: String(origin === 'pixel' ? item.text : (item.str ?? '')), box });
  }
  const lines = groupLines(entries, origin === 'pixel' ? 16 : 3, origin === 'pixel' ? 120 : 80);
  const ranked = ['footer', 'right', 'body'];
  for (const spot of ranked) {
    const group = lines
      .filter((line) => paymentSpot(line.box, page, origin) === spot)
      .sort((a, b) => b.y - a.y || a.box.x0 - b.box.x0);
    if (!group.length) continue;
    const found = paymentFromInvoiceText(group.map(lineString).join('\n'), options);
    if (found?.iban) {
      if (!found.holder && options.seekProvider)
        found.holder = providerNameFromLines(lines, page, origin);
      return found;
    }
  }
  const flowing = paymentFromInvoiceText(
    [...lines]
      .sort((a, b) => b.y - a.y || a.box.x0 - b.box.x0)
      .map(lineString)
      .join('\n'),
    options
  );
  if (flowing?.iban) {
    if (!flowing.holder && options.seekProvider)
      flowing.holder = providerNameFromLines(lines, page, origin);
    return flowing;
  }
  return null;
}

function providerZone(box, page, origin) {
  if (!page?.width || !page?.height || !box) return 'body';
  const y = (box.y0 + box.y1) / 2;
  const x = (box.x0 + box.x1) / 2;
  const top = origin === 'pixel' ? y < page.height * 0.3 : y > page.height * 0.7;
  if (top) return 'top';
  const footer = origin === 'pixel' ? y > page.height * 0.68 : y < page.height * 0.32;
  if (footer) return 'footer';
  if (x > page.width * 0.55) return 'right';
  return 'body';
}

function providerNameFromLines(lines, page, origin) {
  for (const zone of ['top', 'right', 'footer']) {
    const text = lines
      .filter((line) => providerZone(line.box, page, origin) === zone)
      .sort((a, b) => (origin === 'pixel' ? a.y - b.y : b.y - a.y) || a.box.x0 - b.box.x0)
      .map(lineString)
      .join('\n');
    const name = providerFromText(text);
    if (name) return name;
  }
  return '';
}

function sliceEntry(entry, iban) {
  const text = entry.text;
  const label = text.toLowerCase().search(/iban/);
  if (label < 0) return entry.box;
  const length = Math.max(text.length, 1);
  const width = entry.box.x1 - entry.box.x0;
  const target = cleanIban(iban);
  const tail = text.slice(label);
  let built = '';
  let end = length;
  for (let index = 0; index < tail.length; index += 1) {
    if (/[A-Za-z0-9]/.test(tail[index])) built = cleanIban(`${built}${tail[index]}`);
    if (target && built.includes(target)) {
      end = label + index + 1;
      break;
    }
  }
  const average = width / length;
  return {
    x0: Math.max(entry.box.x0, entry.box.x0 + width * (label / length) - average),
    x1: entry.box.x0 + width * (end / length),
    y0: entry.box.y0,
    y1: entry.box.y1,
  };
}

function anchorFromLine(line, iban) {
  const ordered = [...line.entries].sort((a, b) => a.box.x0 - b.box.x0);
  const target = cleanIban(iban);
  let start = ordered.findIndex((entry) => /iban/i.test(entry.text));
  if (start < 0)
    start = ordered.findIndex((entry) => cleanIban(entry.text).includes(target.slice(0, 6)));
  if (start < 0) return line.box;
  const sliced = sliceEntry(ordered[start], iban);
  let built = '';
  let edge = sliced;
  for (let index = start; index < ordered.length; index += 1) {
    built = cleanIban(`${built}${ordered[index].text}`);
    edge = {
      x0: sliced.x0,
      x1: index === start ? sliced.x1 : ordered[index].box.x1,
      y0: Math.min(edge.y0, ordered[index].box.y0),
      y1: Math.max(edge.y1, ordered[index].box.y1),
    };
    if (built.includes(target)) break;
  }
  return edge;
}

function gapAbove(box, anchor, origin) {
  return origin === 'pixel' ? anchor.y0 - box.y1 : box.y0 - anchor.y1;
}

function gapBelow(box, anchor, origin) {
  return origin === 'pixel' ? box.y0 - anchor.y1 : anchor.y0 - box.y1;
}

function closestLine(lines, anchor, origin, direction) {
  const room = Math.max(8, anchor.y1 - anchor.y0) * 1.8;
  let best = null;
  let bestGap = room;
  for (const line of lines) {
    const gap =
      direction === 'above'
        ? gapAbove(line.box, anchor, origin)
        : gapBelow(line.box, anchor, origin);
    const overlaps = line.box.x1 > anchor.x0 && line.box.x0 < anchor.x1;
    if (!overlaps || gap < 0 || gap > bestGap) continue;
    best = line;
    bestGap = gap;
  }
  return best;
}

function ibanColumn(lines, hit, iban, origin) {
  const anchor = anchorFromLine(lines[hit], iban);
  const above = closestLine(lines, anchor, origin, 'above');
  const below = closestLine(lines, anchor, origin, 'below');
  const vertical = unionBox([anchor, above?.box, below?.box]);
  const pad = Math.min(6, Math.max(2, (anchor.y1 - anchor.y0) * 0.25));
  return expandBox(
    {
      x0: anchor.x0,
      x1: anchor.x1,
      y0: vertical.y0,
      y1: vertical.y1,
    },
    pad
  );
}

export function bankRegionFromItems(items, iban) {
  const entries = [];
  for (const item of items ?? []) {
    const box = pdfItemBox(item);
    if (!box) continue;
    entries.push({ text: String(item?.str ?? ''), box });
  }
  const lines = groupLines(entries, 3);
  const hit = matchingLine(lines, iban);
  if (hit < 0) return null;
  return ibanColumn(lines, hit, iban, 'pdf');
}

export function pixelRegionFromLines(lines, iban, width, height) {
  const entries = [];
  for (const line of lines ?? []) {
    const box = line?.bbox;
    const x0 = Number(box?.x0);
    const y0 = Number(box?.y0);
    const x1 = Number(box?.x1);
    const y1 = Number(box?.y1);
    if (!Number.isFinite(x0) || !Number.isFinite(y0) || !(x1 > x0) || !(y1 > y0)) continue;
    entries.push({ text: String(line.text ?? ''), box: { x0, y0, x1, y1 } });
  }
  const grouped = groupLines(entries, 16, 120);
  const hit = matchingLine(grouped, iban);
  if (hit < 0) return null;
  const expanded = ibanColumn(grouped, hit, iban, 'pixel');
  if (!expanded || !(width > 0) || !(height > 0)) return expanded;
  return {
    x0: Math.max(0, expanded.x0),
    y0: Math.max(0, expanded.y0),
    x1: Math.min(width, expanded.x1),
    y1: Math.min(height, expanded.y1),
  };
}
