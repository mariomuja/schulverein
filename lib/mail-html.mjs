/** Escape text for safe inclusion in HTML email bodies. */
export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Build a simple HTML body from plain text: escape, preserve line breaks,
 * and turn http(s) URLs into clickable anchors.
 */
export function plainTextToHtml(text) {
  const escaped = escapeHtml(text);
  const linked = escaped.replace(/https?:\/\/[^\s<&]+/g, (raw) => {
    let href = raw;
    let trail = '';
    while (href.length > 8 && /[.,);:]$/.test(href)) {
      trail = `${href.slice(-1)}${trail}`;
      href = href.slice(0, -1);
    }
    return `<a href="${href}">${href}</a>${trail}`;
  });
  const body = linked.replace(/\r\n/g, '\n').split('\n').join('<br>\r\n');
  return [
    '<!DOCTYPE html>',
    '<html><body style="font-family:sans-serif;font-size:14px;line-height:1.5;color:#222">',
    body,
    '</body></html>',
  ].join('');
}
