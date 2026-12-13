# Contributing

Thank you for wanting to contribute to the Schulverein web app.

## Prerequisites

- Node.js 20+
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

CI runs all of the above on every push and pull request.

## Code style

- Prettier formatting (2 spaces, single quotes, semicolons)
- ESLint with the Next.js flat-config preset
- Plain JavaScript (`.js` / `.mjs`); no TypeScript yet
- Keep server actions in `app/actions.js` (or domain-specific action files)
- Put pure business logic in `lib/` and UI components in `components/`

## Database changes

Schema changes are managed in `scripts/setup-db.mjs`. Add `CREATE TABLE IF NOT EXISTS`
and `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements so the script is idempotent
and can be re-run safely. Do not modify existing columns or drop tables without a
migration plan.

## Deployment

Changes merged to `main` are deployed to Vercel automatically. Do not push
`.env.local` or `tokens.local.txt` — they contain secrets and access links.

## License

Internal use by Schulverein des Gymnasiums Heidberg e.V.