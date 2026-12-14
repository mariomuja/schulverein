# ADR 0004: Versioned MEMBER_DATA_KEY envelope

## Status

Accepted

## Context

AES-256-GCM payloads used a bare base64 blob with a single `MEMBER_DATA_KEY`.
Rotation required rewriting every ciphertext before swapping the env var.

## Decision

New ciphertext is prefixed with `m1.` (envelope version 1). Decrypt accepts
both versioned and legacy unversioned payloads. During rotation, set
`MEMBER_DATA_KEY` to the new key and `MEMBER_DATA_KEY_PREVIOUS` to the old key
so both decrypt until a re-encrypt migration has finished. IBANs use
`iban:m1.…` the same way.

Object-store / streaming uploads remain a later step; uploads already reject
oversized files before buffering and OCR is capped per request.

## Consequences

Fresh writes are versioned. Operators can stage a new key without downtime.
A follow-up migration can rewrite legacy rows to `m1.` and drop
`MEMBER_DATA_KEY_PREVIOUS`.
