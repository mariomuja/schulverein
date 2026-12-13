# ADR 0003: Vercel and Neon in Frankfurt

## Status

Accepted

## Context

The association is in Hamburg. Member data should stay in Germany. The board
needs a managed HTTPS app without operating servers.

## Decision

Host the Next.js app on Vercel (Frankfurt) and PostgreSQL on Neon in
eu-central-1 (Frankfurt). Deploy production as schulverein.vercel.app.

## Consequences

Serverless concurrency is limited; the pg pool stays small. Schema changes run
from `scripts/setup-db.mjs` (idempotent) on merge to `main`.
