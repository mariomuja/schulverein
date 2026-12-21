import { maxReceiptBytes } from './receipts.js';

const a4Ratio = 297 / 210;
const detectMaxSide = 640;
const minImageSide = 32;
const minPaperShare = 0.12;
const maxPaperShare = 0.98;
const minAspect = 1.12;
const maxAspect = 1.9;
const jpegQualities = [0.9, 0.75, 0.6];
const maxOutputSide = 2000;

function grayAt(data, index) {
  return (data[index] * 77 + data[index + 1] * 150 + data[index + 2] * 29) >> 8;
}

function toGray(image) {
  const gray = new Uint8Array(image.width * image.height);
  for (let pixel = 0, offset = 0; pixel < gray.length; pixel += 1, offset += 4) {
    gray[pixel] = grayAt(image.data, offset);
  }
  return gray;
}

function downscaleGray(gray, width, height) {
  const side = Math.max(width, height);
  if (side <= detectMaxSide) return { gray, width, height, scaleX: 1, scaleY: 1 };
  const scale = detectMaxSide / side;
  const nextWidth = Math.max(1, Math.round(width * scale));
  const nextHeight = Math.max(1, Math.round(height * scale));
  const next = new Uint8Array(nextWidth * nextHeight);
  for (let y = 0; y < nextHeight; y += 1) {
    const sourceY = Math.min(height - 1, Math.floor((y + 0.5) / scale));
    for (let x = 0; x < nextWidth; x += 1) {
      const sourceX = Math.min(width - 1, Math.floor((x + 0.5) / scale));
      next[y * nextWidth + x] = gray[sourceY * width + sourceX];
    }
  }
  return {
    gray: next,
    width: nextWidth,
    height: nextHeight,
    scaleX: width / nextWidth,
    scaleY: height / nextHeight,
  };
}

function blurGray(gray, width, height) {
  const next = new Uint8Array(gray.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          sum += gray[yy * width + xx];
          count += 1;
        }
      }
      next[y * width + x] = Math.round(sum / count);
    }
  }
  return next;
}

function borderMedian(gray, width, height) {
  const values = [];
  for (let x = 0; x < width; x += 1) {
    values.push(gray[x], gray[(height - 1) * width + x]);
  }
  for (let y = 1; y < height - 1; y += 1) {
    values.push(gray[y * width], gray[y * width + width - 1]);
  }
  values.sort((left, right) => left - right);
  return values[Math.floor(values.length / 2)];
}

function otsuThreshold(gray) {
  const hist = new Uint32Array(256);
  for (const value of gray) hist[value] += 1;
  const total = gray.length;
  let sum = 0;
  for (let value = 0; value < 256; value += 1) sum += value * hist[value];
  let sumBack = 0;
  let weightBack = 0;
  let best = 0;
  let threshold = 127;
  for (let value = 0; value < 256; value += 1) {
    weightBack += hist[value];
    if (weightBack === 0) continue;
    const weightFore = total - weightBack;
    if (weightFore === 0) break;
    sumBack += value * hist[value];
    const meanBack = sumBack / weightBack;
    const meanFore = (sum - sumBack) / weightFore;
    const between = weightBack * weightFore * (meanBack - meanFore) ** 2;
    if (between > best) {
      best = between;
      threshold = value;
    }
  }
  return threshold;
}

function paperMask(gray, width, height) {
  const border = borderMedian(gray, width, height);
  const center = gray[Math.floor(height / 2) * width + Math.floor(width / 2)];
  const threshold = center >= border + 18 ? Math.round((border + center) / 2) : otsuThreshold(gray);
  const mask = new Uint8Array(gray.length);
  for (let index = 0; index < gray.length; index += 1) {
    mask[index] = gray[index] > threshold ? 1 : 0;
  }
  return { mask };
}

function morph(mask, width, height, radius, grow) {
  const next = new Uint8Array(mask.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let hit = grow ? 0 : 1;
      for (let dy = -radius; dy <= radius; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) {
          if (!grow) hit = 0;
          continue;
        }
        for (let dx = -radius; dx <= radius; dx += 1) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) {
            if (!grow) hit = 0;
            continue;
          }
          const value = mask[yy * width + xx];
          if (grow && value) hit = 1;
          if (!grow && !value) hit = 0;
        }
      }
      next[y * width + x] = hit;
    }
  }
  return next;
}

function closeMask(mask, width, height) {
  return morph(morph(mask, width, height, 2, true), width, height, 2, false);
}

export function largestComponent(mask, width, height) {
  const seen = new Uint8Array(mask.length);
  let best = null;
  let bestCount = 0;
  const stack = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || seen[start]) continue;
    let count = 0;
    const pixels = [];
    stack.push(start);
    seen[start] = 1;
    while (stack.length > 0) {
      const index = stack.pop();
      pixels.push(index);
      count += 1;
      const x = index % width;
      const y = (index - x) / width;
      const neighbors = [index - 1, index + 1, index - width, index + width];
      if (x === 0) neighbors[0] = -1;
      if (x === width - 1) neighbors[1] = -1;
      if (y === 0) neighbors[2] = -1;
      if (y === height - 1) neighbors[3] = -1;
      for (const next of neighbors) {
        if (next < 0 || seen[next] || !mask[next]) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    if (count > bestCount) {
      bestCount = count;
      best = pixels;
    }
  }
  return { pixels: best, count: bestCount };
}

function cornersFromPixels(pixels, width) {
  let topLeft = null;
  let topRight = null;
  let bottomLeft = null;
  let bottomRight = null;
  for (const index of pixels) {
    const x = index % width;
    const y = (index - x) / width;
    const sum = x + y;
    const diff = x - y;
    if (!topLeft || sum < topLeft.sum) topLeft = { x, y, sum };
    if (!bottomRight || sum > bottomRight.sum) bottomRight = { x, y, sum };
    if (!topRight || diff > topRight.diff) topRight = { x, y, diff };
    if (!bottomLeft || diff < bottomLeft.diff) bottomLeft = { x, y, diff };
  }
  return [
    { x: topLeft.x, y: topLeft.y },
    { x: topRight.x, y: topRight.y },
    { x: bottomRight.x, y: bottomRight.y },
    { x: bottomLeft.x, y: bottomLeft.y },
  ];
}

function distance(left, right) {
  return Math.hypot(right.x - left.x, right.y - left.y);
}

function quadArea(quad) {
  let area = 0;
  for (let index = 0; index < quad.length; index += 1) {
    const current = quad[index];
    const next = quad[(index + 1) % quad.length];
    area += current.x * next.y - next.x * current.y;
  }
  return Math.abs(area) / 2;
}

function validQuad(quad, width, height) {
  const [topLeft, topRight, bottomRight, bottomLeft] = quad;
  const top = distance(topLeft, topRight);
  const bottom = distance(bottomLeft, bottomRight);
  const left = distance(topLeft, bottomLeft);
  const right = distance(topRight, bottomRight);
  if (Math.min(top, bottom, left, right) < 16) return false;
  const quadWidth = (top + bottom) / 2;
  const quadHeight = (left + right) / 2;
  const aspect = Math.max(quadWidth, quadHeight) / Math.min(quadWidth, quadHeight);
  if (aspect < minAspect || aspect > maxAspect) return false;
  const share = quadArea(quad) / (width * height);
  return share >= minPaperShare && share <= maxPaperShare;
}

function scaleQuad(quad, scaleX, scaleY, width, height) {
  return quad.map((point) => ({
    x: Math.min(width - 1, Math.max(0, point.x * scaleX)),
    y: Math.min(height - 1, Math.max(0, point.y * scaleY)),
  }));
}

export function detectPaperQuad(image) {
  if (!image || image.width < minImageSide || image.height < minImageSide || !image.data) {
    return null;
  }
  const gray = blurGray(toGray(image), image.width, image.height);
  const scaled = downscaleGray(gray, image.width, image.height);
  const prepared = blurGray(scaled.gray, scaled.width, scaled.height);
  const { mask } = paperMask(prepared, scaled.width, scaled.height);
  const closed = closeMask(mask, scaled.width, scaled.height);
  const component = largestComponent(closed, scaled.width, scaled.height);
  if (!component.pixels) return null;
  const quad = cornersFromPixels(component.pixels, scaled.width);
  if (!validQuad(quad, scaled.width, scaled.height)) return null;
  return scaleQuad(quad, scaled.scaleX, scaled.scaleY, image.width, image.height);
}

function solveLinear(matrix, values) {
  const size = values.length;
  const rows = matrix.map((row, index) => [...row, values[index]]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    }
    if (Math.abs(rows[pivot][column]) < 1e-8) return null;
    if (pivot !== column) {
      const swap = rows[column];
      rows[column] = rows[pivot];
      rows[pivot] = swap;
    }
    const lead = rows[column][column];
    for (let columnIndex = column; columnIndex <= size; columnIndex += 1) {
      rows[column][columnIndex] /= lead;
    }
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = rows[row][column];
      for (let columnIndex = column; columnIndex <= size; columnIndex += 1) {
        rows[row][columnIndex] -= factor * rows[column][columnIndex];
      }
    }
  }
  return rows.map((row) => row[size]);
}

function homography(from, to) {
  const matrix = [];
  const values = [];
  for (let index = 0; index < 4; index += 1) {
    const { x, y } = from[index];
    const u = to[index].x;
    const v = to[index].y;
    matrix.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    values.push(u);
    matrix.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    values.push(v);
  }
  const solved = solveLinear(matrix, values);
  if (!solved) return null;
  return [...solved, 1];
}

function applyHomography(matrix, x, y) {
  const weight = matrix[6] * x + matrix[7] * y + matrix[8];
  return {
    x: (matrix[0] * x + matrix[1] * y + matrix[2]) / weight,
    y: (matrix[3] * x + matrix[4] * y + matrix[5]) / weight,
  };
}

function sample(image, x, y) {
  const clampedX = Math.min(image.width - 1, Math.max(0, x));
  const clampedY = Math.min(image.height - 1, Math.max(0, y));
  const x0 = Math.floor(clampedX);
  const y0 = Math.floor(clampedY);
  const x1 = Math.min(image.width - 1, x0 + 1);
  const y1 = Math.min(image.height - 1, y0 + 1);
  const dx = clampedX - x0;
  const dy = clampedY - y0;
  const offset = (px, py) => (py * image.width + px) * 4;
  const mix = (channel) => {
    const top =
      image.data[offset(x0, y0) + channel] * (1 - dx) + image.data[offset(x1, y0) + channel] * dx;
    const bottom =
      image.data[offset(x0, y1) + channel] * (1 - dx) + image.data[offset(x1, y1) + channel] * dx;
    return Math.round(top * (1 - dy) + bottom * dy);
  };
  return [mix(0), mix(1), mix(2), 255];
}

function outputSize(quad) {
  const width = Math.max(distance(quad[0], quad[1]), distance(quad[3], quad[2]));
  const height = Math.max(distance(quad[0], quad[3]), distance(quad[1], quad[2]));
  const portrait = height >= width;
  const longSide = Math.min(maxOutputSide, Math.round(Math.max(width, height)));
  const shortSide = Math.max(1, Math.round(longSide / a4Ratio));
  return portrait ? { width: shortSide, height: longSide } : { width: longSide, height: shortSide };
}

function warpQuad(image, quad) {
  const size = outputSize(quad);
  if (size.width < minImageSide || size.height < minImageSide) return null;
  const destination = [
    { x: 0, y: 0 },
    { x: size.width - 1, y: 0 },
    { x: size.width - 1, y: size.height - 1 },
    { x: 0, y: size.height - 1 },
  ];
  const matrix = homography(destination, quad);
  if (!matrix) return null;
  const data = new Uint8ClampedArray(size.width * size.height * 4);
  for (let y = 0; y < size.height; y += 1) {
    for (let x = 0; x < size.width; x += 1) {
      const source = applyHomography(matrix, x, y);
      const pixel = sample(image, source.x, source.y);
      data.set(pixel, (y * size.width + x) * 4);
    }
  }
  return { width: size.width, height: size.height, data };
}

export function cropPaperImage(image) {
  const quad = detectPaperQuad(image);
  if (!quad) return null;
  return warpQuad(image, quad);
}

export function warpPaperQuad(image, quad) {
  return warpQuad(image, quad);
}

function jpegName(name) {
  const base = String(name ?? 'beitrittserklaerung')
    .split(/[/\\]/)
    .pop()
    .replace(/\.[^.]+$/, '');
  return `${base || 'beitrittserklaerung'}.jpg`;
}

function canvasImage(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(image.width, image.height);
  pixels.data.set(image.data);
  context.putImageData(pixels, 0, 0);
  return canvas;
}

function blobFromCanvas(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

async function encodeJpeg(image, name) {
  const canvas = canvasImage(image);
  for (const quality of jpegQualities) {
    const blob = await blobFromCanvas(canvas, quality);
    if (blob && blob.size > 0 && blob.size <= maxReceiptBytes) {
      return new File([blob], jpegName(name), { type: 'image/jpeg' });
    }
  }
  return null;
}

function readCanvas(source, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.drawImage(source, 0, 0);
  return context.getImageData(0, 0, width, height);
}

async function decodeWithBitmap(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    bitmap = await createImageBitmap(file);
  }
  const image = readCanvas(bitmap, bitmap.width, bitmap.height);
  if (typeof bitmap.close === 'function') bitmap.close();
  return image;
}

function decodeWithImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(readCanvas(image, image.naturalWidth, image.naturalHeight));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('decode'));
    };
    image.src = url;
  });
}

async function decodePhoto(file) {
  if (typeof createImageBitmap === 'function') return decodeWithBitmap(file);
  return decodeWithImage(file);
}

export async function cropMandatePhotoFile(file) {
  if (!file || typeof file.arrayBuffer !== 'function' || file.size <= 0) return file;
  try {
    const decoded = await decodePhoto(file);
    if (decoded.width < minImageSide || decoded.height < minImageSide) return file;
    const cropped = cropPaperImage(decoded);
    if (!cropped) return file;
    return (await encodeJpeg(cropped, file.name)) ?? file;
  } catch {
    return file;
  }
}
