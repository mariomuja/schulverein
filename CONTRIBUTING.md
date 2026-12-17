# Contributing

Thank you for wanting to contribute to the Schulverein web app.

## Prerequisites

- Node.js 22+
- A PostgreSQL database (Neon is used in production)
- Environment variables in `.env.local` (see README.md)

## Getting started

```bash
npm install
npm run setup-db
npm run dev
```

The app runs at `http://localhost:3000`.

## Quality gates

Before pushing, run:

```bash
npm test        # Vitest + 100% coverage gate
npm run lint    # ESLint
npm run format:check  # Prettier
npm run build   # Next.js build
```

GitHub Actions runs these gates on every push and pull request to `main`, as
separate jobs so a lint failure does not hide a test failure:

| Job | Command | What it blocks |
| --- | --- | --- |
| Vitest (100% coverage) | `npm test` | Broken logic, missing tests, coverage below 100% on files not listed as legacy gaps |
| ESLint and Prettier | `npm run lint` then `npm run format:check` | Inconsistent or buggy style |
| Database schema check | `npm run setup-db` against ephemeral Postgres | Invalid or non-idempotent schema changes |

Mark the three checks required for `main` under **Settings → Branches → Branch
protection** so a red pipeline cannot be merged. Vercel deploys from `main`;
required checks are what keep a failed `npm test` from reaching production.

## Code style

- Prettier formatting (2 spaces, single quotes, semicolons)
- ESLint with the Next.js flat-config preset
- Plain JavaScript. Use `.mjs` for ESM scripts and modules that run outside Next
  (for example `lib/mail.mjs`, `scripts/*.mjs`). Use `.js` for App Router files
  and React components.
- TypeScript is not enabled yet; convert `lib/` first when that work starts.
- Server actions currently live in `app/actions.js`. Prefer extracting a domain
  module in `lib/` rather than growing that file.
- Put pure business logic in `lib/` and UI components in `components/`
- Architecture decisions: `docs/adr/`

## Database changes

Schema changes are managed in `scripts/setup-db.mjs`. Add `CREATE TABLE IF NOT EXISTS`
and `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements so the script is idempotent
and can be re-run safely. Do not modify existing columns or drop tables without a
migration plan.

Pull requests run `scripts/setup-db.mjs` twice against a throwaway Postgres 16
service (`DATABASE_SSL=disable`). That validates syntax and idempotence without
touching Neon.

Schema changes are applied to the production Neon database by a GitHub Actions
workflow on every push to `main`. The workflow runs `npm run setup-db` using
repository secrets (`DIRECT_URL`, `DATABASE_URL`, `DATABASE_URL_OWNER`). Because the
script is idempotent, it is safe to run on every merge. The apply job fails
loudly if those secrets are missing; the PR schema check still runs without them.

Merges from the **Auto-merge** workflow use the default `GITHUB_TOKEN`, which does
**not** trigger other `on.push` workflows. To keep Deploy & migrate (and any other
push workflows) running after automerge:

1. Prefer repository secret `AUTO_MERGE_TOKEN`: a fine-grained PAT (or classic PAT /
   GitHub App installation token) that can merge PRs into `main`. Merges with that
   token are normal pushes, so Deploy & migrate starts automatically.
   - Token owner must be able to merge to `main` (repo owner or collaborator with write).
   - Fine-grained PAT: repository access only this repo; permissions **Contents**
     Read and write **and** **Pull requests** Read and write (both required —
     Contents alone yields `Resource not accessible by personal access token
     (mergePullRequest)`).
   - Classic PAT: `repo` scope.
   - Add under Settings → Secrets and variables → Actions as `AUTO_MERGE_TOKEN`.
2. Without `AUTO_MERGE_TOKEN`, or if the PAT cannot merge, Auto-merge falls back to
   `GITHUB_TOKEN` and then starts **Deploy & migrate database** via
   `workflow_dispatch` so schema columns are still applied.

### Required GitHub repository secrets

Add these in your repository settings (Settings → Secrets and variables → Actions):

| Secret | Source |
|--------|--------|
| `DIRECT_URL` | Neon owner connection string, pooled off (same as local `.env.local`) |
| `DATABASE_URL` | App pooled connection string (`schulverein_app`, host with `-pooler`) |
| `DATABASE_URL_OWNER` | Owner connection against `neondb` for schema/indexes/triggers |
| `AUTO_MERGE_TOKEN` (optional) | PAT so automerge pushes fire `on.push` workflows |

`DATABASE_URL` must stay the app role. Using the owner URI for all three secrets
fails least-privilege separation; using only the app role for migrate fails with
`permission denied for schema public`.

## Backup

Prefer a Neon Console snapshot (**Backup & restore → Create snapshot**). Locally,
`npm run backup-db` writes `backups/*.dump` (gitignored). Restore with
`npm run restore-db -- backups/<file>.dump`. Do not commit dumps or upload them
as public Actions artifacts.

## Deployment

Changes merged to `main` are deployed to Vercel automatically (Vercel builds from
`main`). Database schema changes are applied by the GitHub Actions migrate workflow
on the same push, or via **Actions → Deploy & migrate database → Run workflow**.
Do not push `.env.local` or `tokens.local.txt` — they contain secrets and access links.

## License

Internal use by Schulverein des Gymnasiums Heidberg e.V.