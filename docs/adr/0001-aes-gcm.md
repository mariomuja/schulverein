# ADR 0001: AES-256-GCM for member payloads

## Status

Accepted

## Context

Member records store names, e-mail addresses, IBANs and mandate text. The
application runs on Vercel with Neon PostgreSQL. Operators should not be able
to read those fields from a raw database dump.

## Decision

Encrypt member payloads and IBANs with AES-256-GCM. Each record gets its own
nonce. The 256-bit key lives in `MEMBER_DATA_KEY` (environment only).

## Consequences

Queries cannot filter on plaintext IBAN or e-mail. Lookups use hashes or
application-side decrypt. Key rotation is prepared via a versioned envelope
(`m1.` prefix) and optional `MEMBER_DATA_KEY_PREVIOUS`; see ADR 0004.
