import { describe, expect, it } from 'vitest';
import { escapeHtml, plainTextToHtml } from '../lib/mail-html.mjs';

describe('mail-html', () => {
  it('escapes markup and turns URLs into anchors', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(`a <b> & "c"`)).toBe('a &lt;b&gt; &amp; &quot;c&quot;');
    const html = plainTextToHtml(
      'Bitte öffnen:\r\nhttps://schulverein.example/beitritt/bestaetigen/abc.\nDanke <3'
    );
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<br>\r\n');
    expect(html).toContain(
      '<a href="https://schulverein.example/beitritt/bestaetigen/abc">https://schulverein.example/beitritt/bestaetigen/abc</a>.'
    );
    expect(html).toContain('Danke &lt;3');
    expect(html).not.toContain('<3');
  });

  it('keeps trailing punctuation outside the href', () => {
    expect(plainTextToHtml(undefined)).toContain('<body');
    const html = plainTextToHtml('Siehe https://example.test/path); und https://ok.test/x');
    expect(html).toContain('<a href="https://example.test/path">https://example.test/path</a>);');
    expect(html).toContain('<a href="https://ok.test/x">https://ok.test/x</a>');
  });
});
