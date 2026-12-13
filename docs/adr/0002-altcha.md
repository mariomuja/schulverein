# ADR 0002: ALTCHA on the public join form

## Status

Accepted

## Context

`/beitritt` is public. The form sends confirmation mail and writes pending
join requests. Automated posts would flood mail and the database.

## Decision

Use ALTCHA (proof-of-work / challenge) instead of a third-party CAPTCHA that
loads extra scripts. Join nonces and rate limits remain as additional guards.

## Consequences

The CSP does not need a CAPTCHA frame host. ALTCHA still needs `'unsafe-inline'`
(Next.js hydration of the join form) and `'wasm-unsafe-eval'` (the widget WASM).
Browsers without JS cannot submit. Challenge secrets stay in `JOIN_SEAL_SECRET`.
