# Security Policy

## Supported versions

Only the latest `main` branch is actively maintained. Older deployments are not
supported.

## Reporting a vulnerability

Please disclose security issues responsibly. Contact the maintainer directly
rather than opening a public issue.

## Security measures in place

- **Authentication:** Single-use personal access links; sessions stored as
  SHA-256 hashes in `httpOnly`, `Secure` (production), `SameSite=Lax` cookies.
  Creating or renewing a login token is limited to the board user administration.
  `/api/v1/users` can list accounts for the chair and rejects token writes.
- **Authorization:** Role-based access control per board area (documents, mails,
  statistics, ledger, applications, members). Join accounts (`sv_join`) cannot
  access board functions.
- **Data protection:** Member payloads and IBANs are encrypted with AES-256-GCM
  (`MEMBER_DATA_KEY`; optional `MEMBER_DATA_KEY_PREVIOUS` during rotation;
  versioned envelope `m1.`). Emails and IBANs are stored
  only as SHA-256 hashes in the join protocol.
- **Transport:** Production enforces HTTPS (HSTS). CSP is one policy for every
  route (`/:path*`). `script-src` must keep `'unsafe-inline'` so Next.js can
  hydrate and run server actions on all `'use client'` pages (join form, eMails,
  board, chat, receipts). `'wasm-unsafe-eval'` is required for ALTCHA and pdf.js.
  Do not drop those tokens without a nonce-based Next CSP. CDN stylesheets carry
  Subresource Integrity hashes. Pages cannot be embedded in frames
  (`frame-ancestors 'none'`).
- **Request tracing:** Middleware sets `x-request-id` with Web Crypto (Edge-safe).
- **Revision protection:** Completed votes are protected by PostgreSQL triggers
  that reject changes to applications, votes, ballots, and records.
- **Error logging:** Errors and mail delivery results are logged to `error_log`
  and `mail_log` tables with PII masked.
- **Rate limiting:** The join form is protected by ALTCHA (human verification).
  Join loads, pending joins, feedback, chat posts and `/api/fehler` use
  `rate_limits`. Mutating chat and error API calls also require same origin.
- **Cron:** `/api/cron/maintenance` requires `Authorization: Bearer $CRON_SECRET`
  in production. Set the same value in Vercel env and GitHub Actions secrets.
- **Mail API:** `/api/mail` (send, list inbox/sent) and `/api/posteingang`
  require `Authorization: Bearer` matching `MAIL_API_TOKEN` or `INBOX_READ_TOKEN`
  (min. 32 characters), or the SHA-256 hash stored in `settings.mail_api_token_hash`
  (`node scripts/mint-mail-api-token.mjs`). Unauthorized callers receive 404.

## Dependencies

Dependencies are kept up to date via Renovator / manual review. `package-lock.json`
is committed for reproducible installs.