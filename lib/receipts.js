const typesByExtension = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
};

const heifBrands = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'hevm',
  'hevs',
  'mif1',
  'msf1',
]);

export const maxReceiptBytes = 4 * 1024 * 1024;
export const maxUploadFiles = 12;
/** Multipart headers and boundaries sit on top of the file bytes. */
export const uploadBodyReserveBytes = 256 * 1024;
export const maxUploadBytes = maxUploadFiles * maxReceiptBytes + uploadBodyReserveBytes;
export const maxReceipts = maxUploadFiles;
export const maxProtocols = 200;
export const maxStatementFiles = 200;

function asBytes(bytes) {
  if (Buffer.isBuffer(bytes)) return bytes;
  if (bytes instanceof Uint8Array)
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return null;
}

function ascii(bytes, start, end) {
  return bytes.subarray(start, end).toString('latin1');
}

function hasPrefix(bytes, prefix) {
  if (bytes.length < prefix.length) return false;
  return prefix.every((value, index) => bytes[index] === value);
}

function isHeif(bytes) {
  if (bytes.length < 12) return false;
  if (ascii(bytes, 4, 8) !== 'ftyp') return false;
  return heifBrands.has(ascii(bytes, 8, 12));
}

export function fileMatchesSignature(type, bytes) {
  const buffer = asBytes(bytes);
  if (!buffer) return false;
  if (type === 'image/jpeg') return hasPrefix(buffer, [0xff, 0xd8, 0xff]);
  if (type === 'image/png')
    return hasPrefix(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (type === 'image/gif') {
    const mark = ascii(buffer, 0, 6);
    return mark === 'GIF87a' || mark === 'GIF89a';
  }
  if (type === 'image/webp')
    return ascii(buffer, 0, 4) === 'RIFF' && ascii(buffer, 8, 12) === 'WEBP';
  if (type === 'image/heic' || type === 'image/heif') return isHeif(buffer);
  if (type === 'application/pdf') return ascii(buffer, 0, 5) === '%PDF-';
  return false;
}

export function safeReceiptName(name) {
  const base = String(name ?? 'beleg')
    .split(/[/\\]/)
    .pop()
    .replace(/[\r\n"]/g, '');
  const cleaned = base.replace(/[^\w.\- ()äöüÄÖÜß]/g, '_').slice(0, 120);
  return cleaned || 'beleg';
}

export function acceptReceipt(file, bytes) {
  const name = safeReceiptName(file?.name);
  const extension = name.toLowerCase().split('.').pop();
  const type = typesByExtension[extension];
  const buffer = asBytes(bytes);
  if (!type || !file || file.size <= 0 || file.size > maxReceiptBytes) return null;
  if (!buffer || buffer.length !== file.size) return null;
  if (!fileMatchesSignature(type, buffer)) return null;
  return { name, type };
}

export function receiptDisposition(name) {
  const safe = safeReceiptName(name);
  const asciiName = safe.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}
