import QRCode from 'qrcode';
import { joinFormUrl } from './join-form-url';

export async function joinFormQrSvg() {
  const svg = await QRCode.toString(joinFormUrl, {
    type: 'svg',
    margin: 1,
    width: 180,
    errorCorrectionLevel: 'M',
  });
  const cleaned = String(svg)
    .replace(/<\?xml[^>]*>/, '')
    .trim();
  if (!cleaned.startsWith('<svg') || cleaned.includes('<script')) return '';
  return cleaned;
}
