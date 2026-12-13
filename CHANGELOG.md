# Changelog

## [Unreleased]

### Added
- GitHub Actions CI workflow (`npm test`, `npm run lint`, `npm run format:check`, `next build`)
- ESLint (Next.js flat config) and Prettier configuration
- `npm run lint` and `npm run format:check`/`format:write` scripts
- `/api/health` health-check endpoint (database connectivity)
- `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`
- Removed dead `ensureAccess()` helper and its call sites
- Hardened Content Security Policy (removed `unsafe-inline` from `script-src`)

### Changed
- `lib/auth.js` no longer calls the removed `ensureAccess()`

### Fixed
- None yet

## [Previous releases]

See the git history at https://github.com/mariomuja/schulverein/commits/main
for prior changes (512+ commits on `main`).