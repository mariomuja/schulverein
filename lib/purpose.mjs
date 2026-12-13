const transferWord =
  /(?:^|[^\p{L}\p{N}_])(?:Überweisungsauftrag|Echtzeitüberweisung)(?=$|[^\p{L}\p{N}_])/gu;

export function cleanPurpose(text) {
  return String(text ?? '')
    .replace(/IBAN:?/gi, ' ')
    .replace(/\b[A-Z]{2}\d{2}[A-Z0-9]{8,}\b/g, ' ')
    .replace(/\b[A-Z]{2}\d(?:[\d ]{10,})\b/g, ' ')
    .replace(/\bDE\d{6,}\b/g, ' ')
    .replace(/\b(?:MREF|CRED):?/gi, ' ')
    .replace(/\bBIC:?/gi, ' ')
    .replace(/\b[A-Z]{4}DE[A-Z0-9]{2}(?:[A-Z0-9]{3})?\b/g, ' ')
    .replace(/SecureGo\s*plus/gi, ' ')
    .replace(/TAN:\s*Auftrag\s*nicht\s*TAN-pflichtig,\s*da\s*Kleinbetragszahlung/gi, ' ')
    .replace(/\d{6,}/g, ' ')
    .replace(transferWord, (match) =>
      match.slice(0, match.search(/Überweisungsauftrag|Echtzeitüberweisung/u))
    )
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.:;])/g, '$1')
    .replace(/^[\s,.:;]+/u, '')
    .trim();
}
