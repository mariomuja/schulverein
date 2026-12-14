import { acceptReceipt, maxReceiptBytes, safeReceiptName } from './receipts.js';
import { validEmail } from './patterns.mjs';

export const maxComposeAttachments = 5;

export function composeTextGap(subject, body) {
  const subjectMissing = !String(subject ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  const bodyMissing = !String(body ?? '').trim();
  if (!subjectMissing && !bodyMissing) return null;
  return { subject: subjectMissing, body: bodyMissing };
}

export function parseMailAddresses(text) {
  const seen = new Set();
  const found = [];
  for (const part of String(text ?? '').split(/[,;]+/)) {
    const address = part.replace(/[\r\n]+/g, ' ').trim();
    if (!address || !validEmail(address)) continue;
    const key = address.toLocaleLowerCase('de');
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(address);
  }
  return found;
}

export function joinMailAddresses(list) {
  return (list ?? []).join(', ');
}

export async function readComposeAttachments(formData) {
  const entries = formData?.getAll?.('attachments') ?? [];
  const attachments = [];
  for (const entry of entries) {
    if (!entry || typeof entry.arrayBuffer !== 'function') continue;
    if (Number(entry.size) <= 0 || Number(entry.size) > maxReceiptBytes) return { error: 'anhang' };
    const content = Buffer.from(await entry.arrayBuffer());
    if (
      content.length <= 0 ||
      content.length > maxReceiptBytes ||
      content.length !== Number(entry.size)
    ) {
      return { error: 'anhang' };
    }
    const accepted = acceptReceipt({ name: entry.name, size: content.length }, content);
    if (!accepted) return { error: 'anhang' };
    attachments.push({
      filename: safeReceiptName(accepted.name),
      content,
      contentType: accepted.type,
    });
    if (attachments.length > maxComposeAttachments) return { error: 'anhang' };
  }
  return { attachments };
}
