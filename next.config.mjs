import { contentSecurityPolicy } from './lib/csp.mjs';
import { maxUploadBytes } from './lib/receipts.js';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  {
    key: 'Content-Security-Policy',
    value: contentSecurityPolicy({ production: process.env.NODE_ENV === 'production' }),
  },
];

if (process.env.NODE_ENV === 'production') {
  securityHeaders.push({
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains',
  });
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA || '',
  },
  serverExternalPackages: ['tesseract.js', '@napi-rs/canvas'],
  // Keep poster fonts available if a route regenerates PDFs with @napi-rs/canvas.
  outputFileTracingIncludes: {
    '/beitritt/plakat': ['./assets/fonts/**/*'],
  },
  // Tests, scripts and local tooling must not ride along in every Function bundle.
  outputFileTracingExcludes: {
    '/*': [
      './tests/**/*',
      './scripts/**/*',
      './coverage/**/*',
      './coverage-out/**/*',
      './docs/**/*',
      './.cursor/**/*',
      './.github/**/*',
      './backups/**/*',
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: maxUploadBytes,
    },
  },
  async headers() {
    const privatePage = { key: 'Cache-Control', value: 'private, no-store' };
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/:token', headers: [privatePage] },
      { source: '/beitritt/:path*', headers: [privatePage] },
    ];
  },
};

export default nextConfig;
