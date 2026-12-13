/**
 * Site-wide Content-Security-Policy (`/:path*` in next.config.mjs).
 *
 * Next.js App Router emits inline scripts for hydration and server actions.
 * Every `'use client'` page depends on that: join (`/beitritt`), eMails,
 * board tabs, chat, member forms, receipts. Removing `'unsafe-inline'` from
 * script-src without a nonce-based Next CSP disables the whole client app.
 *
 * `'wasm-unsafe-eval'` is required for ALTCHA on the join form and for pdf.js
 * receipt previews. It is not `'unsafe-eval'` (that stays development-only).
 */
export function scriptSrc({ production = true } = {}) {
  const tokens = ["'self'", "'unsafe-inline'"];
  if (!production) tokens.push("'unsafe-eval'");
  tokens.push("'wasm-unsafe-eval'", 'https://cdn.jsdelivr.net');
  return `script-src ${tokens.join(' ')}`;
}

export function scriptSrcAllowsEval(directive) {
  return String(directive)
    .split(/\s+/)
    .includes("'unsafe-eval'");
}

export function contentSecurityPolicy({ production = true } = {}) {
  return [
    "default-src 'self'",
    scriptSrc({ production }),
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
    "font-src 'self' blob: data: https://cdn.jsdelivr.net",
    "img-src 'self' data: blob:",
    "connect-src 'self' https://cdn.jsdelivr.net",
    "frame-src 'self' blob:",
    "object-src 'self' blob:",
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
