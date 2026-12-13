# Changelog

## [Unreleased]

### Added
- GitHub Actions CI as three required-style jobs: Vitest with 100% coverage, ESLint/Prettier, and `setup-db` against ephemeral Postgres
- Database apply workflow on push to `main` (`npm run setup-db`), with a clear failure when Neon secrets are missing
- ESLint (Next.js flat config) and Prettier
- `/api/health` health-check endpoint
- `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`
- ADRs in `docs/adr/` (AES-GCM, ALTCHA, Neon/Vercel)
- Request correlation id (`x-request-id`) from Edge-safe Web Crypto
- Rate limits for join form, join store, join feedback, `/api/chat` and `/api/fehler`
- Same-origin check on mutating chat and error API routes
- Subresource Integrity on Bootstrap, Bootstrap Icons and Patrick Hand CDN styles
- Print CSS for member and application tables
- Chat pagination (last 50, cap 100)
- `setup-db` accepts `DATABASE_SSL=disable` so CI can use local Postgres
- `setup-db` creates `members` before indexing it (fresh databases)
- Indexes for members, votes, applications, presence, logs and rate limits
- `npm run backup-db` / `npm run restore-db` for local Neon dumps (`backups/` gitignored)
- Migrate workflow supports `workflow_dispatch`; `setup-db` skips `CREATE DATABASE` on Neon `neondb`

### Changed
- Removed dead `ensureAccess()` helper and remaining call sites
- CSP `script-src` keeps `'unsafe-inline'` for Next.js hydration on every client page (join, eMails, board) and `'wasm-unsafe-eval'` for ALTCHA and pdf.js
- Database pool: `max` 5, connection and idle timeouts
- Login updates `token_used_at`
- Persistence failures in `error_log` are logged with prefix `fehler persistenz`

### Fixed
- Middleware no longer imports Node `crypto` (Edge `MIDDLEWARE_INVOCATION_FAILED`)
- `loadAccounts` / user access updates no longer call the removed `ensureAccess`
- `ensureMemberNumber` decrypts payloads again (SQL regex cannot read AES-GCM ciphertext)
- CI uses Node 22 so Vitest 5 can report failures (`Map.groupBy`)
- Coverage stays at 100% for files not on the legacy-gap list in `vitest.config.mjs`

## Remaining (larger follow-ups)

- Incremental TypeScript (`tsc --noEmit` in CI)
- Split `app/actions.js` into domain modules
- Board UI language switcher and toast instead of `?hinweis=`
- Board page for `error_log` / `mail_log`
- Numbered SQL migration runner (setup-db remains the current apply path)

## [Previous releases]

See the git history at https://github.com/mariomuja/schulverein/commits/main
for prior changes.
