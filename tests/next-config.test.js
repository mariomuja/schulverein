import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  maxReceiptBytes,
  maxUploadBytes,
  maxUploadFiles,
  uploadBodyReserveBytes,
} from '../lib/receipts.js';

const originalNodeEnv = process.env.NODE_ENV;

afterEach(() => {
  process.env.NODE_ENV = originalNodeEnv;
  delete process.env.VERCEL_GIT_COMMIT_SHA;
  vi.resetModules();
});

async function loadConfig(nodeEnv) {
  process.env.NODE_ENV = nodeEnv;
  vi.resetModules();
  return import('../next.config.mjs');
}

function headerMap(rules) {
  const page = rules.find((rule) => rule.source === '/:path*');
  return Object.fromEntries(page.headers.map((header) => [header.key, header.value]));
}

describe('next.config', () => {
  it('sends HSTS and a production script policy', async () => {
    const loaded = await loadConfig('production');
    expect(loaded.default.poweredByHeader).toBe(false);
    expect(loaded.default.reactStrictMode).toBe(true);
    const rules = await loaded.default.headers();
    const headers = headerMap(rules);
    expect(headers['Strict-Transport-Security']).toBe('max-age=63072000; includeSubDomains');
    expect(headers['Content-Security-Policy']).toContain(
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'"
    );
    expect(headers['Content-Security-Policy'].split(/\s+/).includes("'unsafe-eval'")).toBe(false);
    expect(headers['Content-Security-Policy']).not.toContain('cdn.jsdelivr.net');
    expect(maxUploadFiles).toBe(12);
    expect(maxReceiptBytes).toBe(4 * 1024 * 1024);
    expect(uploadBodyReserveBytes).toBe(256 * 1024);
    expect(maxUploadBytes).toBe(maxUploadFiles * maxReceiptBytes + uploadBodyReserveBytes);
    expect(loaded.default.experimental.serverActions.bodySizeLimit).toBe(maxUploadBytes);
    expect(loaded.default.outputFileTracingExcludes['/*']).toEqual(
      expect.arrayContaining(['./tests/**/*', './scripts/**/*', './backups/**/*'])
    );
    expect(loaded.default.outputFileTracingIncludes['/beitritt/plakat']).toEqual([
      './assets/fonts/**/*',
    ]);
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Referrer-Policy']).toBe('no-referrer');
    expect(headers['Permissions-Policy']).toContain('camera=()');
    expect(rules.find((rule) => rule.source === '/:token').headers).toEqual([
      { key: 'Cache-Control', value: 'private, no-store' },
    ]);
    expect(rules.find((rule) => rule.source === '/beitritt/:path*').headers).toEqual([
      { key: 'Cache-Control', value: 'private, no-store' },
    ]);
  });

  it('allows unsafe-eval in development and omits HSTS', async () => {
    delete process.env.VERCEL_GIT_COMMIT_SHA;
    const loaded = await loadConfig('development');
    const rules = await loaded.default.headers();
    const headers = headerMap(rules);
    expect(headers['Strict-Transport-Security']).toBeUndefined();
    expect(headers['Content-Security-Policy']).toContain(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'"
    );
    expect(loaded.default.env.NEXT_PUBLIC_APP_VERSION).toBe('');
    expect(headers['Cache-Control']).toBeUndefined();
    expect(rules.find((rule) => rule.source === '/:token').headers[0]).toEqual({
      key: 'Cache-Control',
      value: 'private, no-store',
    });
    expect(rules.find((rule) => rule.source === '/beitritt/:path*').headers[0].value).toBe(
      'private, no-store'
    );
  });

  it('publishes the git commit as the app version', async () => {
    process.env.VERCEL_GIT_COMMIT_SHA = 'abc123';
    const loaded = await loadConfig('production');
    expect(loaded.default.env.NEXT_PUBLIC_APP_VERSION).toBe('abc123');
  });
});
