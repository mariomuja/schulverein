# Changelog

## [Unreleased]

### Changed

- Beitrittsseite: Präsente und Bewirtungskosten fehlen in der Liste der Verwendungszwecke
- Vercel Functions: Seiten laden nur die benötigten Server-Actions; Tests, Skripte und der lokale Backup-Ordner gehören nicht mehr zum Function-Bundle
- Beitrittsformular-PDF: nur noch Kontoinhaber, E-Mail und IBAN; Kinderangaben, Adresse, Telefon, Bankname, BIC und das zweite Kontoinhaber-Feld entfallen
- Beitrittsseite: dunkelblauer Hinweis zwischen den Intro-Absätzen mit Download-Link auf das Beitrittsformular als PDF (`/join/beitrittserklaerung.pdf`) für die Abgabe im Schulsekretariat; Texte in allen 11 Sprachen
- API-Endpunkte können keine Datensätze mehr löschen: `/api/mail` und `/api/chat` ohne Löschfunktion
- `/api/v1/users` bleibt lesend; Anmeldetoken entstehen und wechseln nur in der Benutzerverwaltung
- Chat: Hinweis zu @Vorname unter „Neue Nachricht“; im Kopf steht „Chatte mit anderen Nutzern der App“ vor dem Chat-Symbol
- Förderanträge: kein „Weitere Anträge laden“ mehr; alle Anträge des gewählten Jahres; Standardjahr ist das höchste vorhandene
- Weitere Legacy-Volksbank-Auftragsbestätigungen importiert (u. a. Spotify Technik-AG, Zukunftstag, Law4School, Malta, Website-Hosting, Kroatien, Skifahrt, Surf-AG)
- Legacy-Volksbank-Verwendungszwecke: Abkürzung „FA“, Antragsdatum und Trennzeichen entfernt (Datum steht am Antrag)

### Added

- Dokumente: einmaliger gelber Hinweis über den Tabs für 10 Sekunden, wenn nach dem Einstellen ein neues Dokument vorliegt; der Dateiname öffnet die Vorschau
- Beitrittsseite: unter „Was finanziert der Schulverein?“ eine scrollbare Liste aller Verwendungszwecke, neueste zuerst

- Förderanträge als aufklappbare Karten (Datum, Antragsteller, Zweck in der Zusammenfassung; Details darunter)
- Legacy Volksbank-Auftragsbestätigungen: Import abgeschlossener/genehmigter Förderanträge ohne aktuelle Stimmen (`legacy-external-v1`), Jahr-Filter-Schalter über der Suche, gelbe Hinweisnotiz unter Abstimmung
- Einnahmen&Ausgaben „Bericht herunterladen“: year dialog (only years with imported Kontoauszug bookings) and Freistellung-prep PDF (EÜR, Tätigkeitsbericht from Förderanträge, Vermögen/Kontostände) with legal bases, Gemeinnützigkeit note, and explicit data gaps (Satzung/MV protocols not generated)
- `/api/mail` for authenticated mail send, inbox/sent listing, UID delete and Sent-subject purge (`MAIL_API_TOKEN` / `INBOX_READ_TOKEN` or `settings.mail_api_token_hash`)
- Maintenance endpoint `/api/cron/maintenance` (outbox retries, expired sessions / rate limits, join cleanup; `CRON_SECRET`). No Vercel Cron on Hobby (deploy-safe); GitHub Actions hits the route every 5 minutes when `CRON_SECRET` is set
- Chat poll delta via `?after=` plus `ETag` / `If-None-Match` (304 when unchanged)
- Versioned `MEMBER_DATA_KEY` envelope (`m1.` / `iban:m1.`) with optional `MEMBER_DATA_KEY_PREVIOUS` (ADR 0004)
- Upload size reject before buffering; OCR clip capped to 4 files / 4 MiB each
- Incremental TypeScript (`allowJs`, `tsc --noEmit`) and a CI `typecheck` job (no `next build` in GitHub Actions)
- Numbered SQL migration runner (`npm run migrate`, `scripts/migrations/`); `setup-db` still applies the full schema and then runs pending migrations
- Board toast flash cookie instead of relying on `?hinweis=` for board mutations
- Board language switcher (Deutsch / English) for flash and logs copy
- Chair-only board page `/logs` for `error_log` and `mail_log`
- GitHub Actions CI as three required-style jobs: Vitest with 100% coverage, ESLint/Prettier, and `setup-db` against ephemeral Postgres (plus TypeScript check)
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

### Fixed

- Vorlagen „Speichern“: Board-Flash-Cookie wird im Proxy gelöscht statt während des RSC-Renders (`cookies().delete` stürzte die Seite nach dem Redirect ab)

### Changed

- Finanzamt-Bericht: Fakten nur einmal (kein WGB nur unter § 64 AO; Förderliste nur unter Mittelverwendung; Nachweiszahlen nur unter § 63 AO)
- Finanzamt-Bericht: kleiner Abstand vor „Einnahmen gesamt“ je Kalenderjahr
- Finanzamt-Bericht: EÜR trennt Ideellen Bereich und Vermögensverwaltung, wenn Zinsbuchungen (Verwendungszweck) vorliegen; gelber Dialog-Hinweis zur fehlenden Sphärentrennung entfällt
- Finanzamt-Bericht: Fließtext (inkl. Anforderung/Einhaltung) einheitlich in Schriftgröße und Zeilenabstand
- Finanzamt-Bericht: PDF nur FA-relevant (keine App-/Satzung-/Protokoll-/Rücklagenbeschluss-Meta-Sätze, keine Gesamthinweise); Vereinskonten Hauptkonto + Termingeld 6/3 Monate; gelbe Datenlage-Hinweise nur im Jahr-Dialog
- Finanzamt-Bericht: kleiner Abstand vor allen Überschriften; Seitenwechsel vor jedem Kalenderjahr; Datenlücken-Hinweise nur intern (nicht im FA-PDF)
- Hinweismail „neues Mitglied“: `{Anzahl}` ist die bestätigte Mitgliederzahl inkl. neuem Mitglied; Empfänger nur Vorsitz/Stellvertretung/Beisitz, dedupliziert, alle in An ohne CC; Vorlagen-Hinweis dokumentiert den Platzhalter
- Finanzamt-Bericht-Download: Jahr-Dialog lädt das PDF per fetch/Blob (statt GET-Navigation), zeigt Ladezustand/Fehler und schließt nach erfolgreichem Download
- Finanzamt-Bericht: stellt klar, dass kein wirtschaftlicher Geschäftsbetrieb besteht; Tätigkeitsbericht und Mittelverwendung nutzen genehmigte/abgeschlossene Förderanträge mit Belegen ohne weitere Inhaltsfilter; neue absatzweise Rechtsgrundlagen-Kapitel (AO/KStG/GewStG) mit Einhaltungserläuterung; PDF in dunklem Kontrastschema auf weißem Papier (Rechtsprosa dunkelblau, Zahlen schwarz, Kaminrot-Akzente)
- Board/outbound recipients resolve by named roles at runtime (`lib/board-mail.mjs`): neues-mitglied and Beitrittsfehler go to board roles; antrag mails stay on Vorsitz / Stellvertretung / Beisitz — no hard-coded user addresses
- All automated outbound mails send the current Vorlagen-tab template (DB), including `neues-mitglied` and new `beitritt-fehler`; Vorlagen edits are no longer overwritten by code defaults (except empty body / subject migrations)
- `neues-mitglied` default body has a single `:-)`; stored double smiles are normalized on load
- `neuer-antrag` goes To/CC the voting board users (Vorsitz, Stellvertretung, Beisitz), not `schulverein@`
- `antrag-genehmigt` CCs those same voting users instead of `schulverein@`
- Auto-merge prefers optional `AUTO_MERGE_TOKEN` so merges trigger `on.push` workflows; without it (or if the PAT cannot merge), Deploy & migrate is dispatched after a `GITHUB_TOKEN` merge
- Auto-merge falls back to `GITHUB_TOKEN` when `AUTO_MERGE_TOKEN` lacks merge rights
- Auto-merge: do not abort the job when falling back from a PAT that lacks `mergePullRequest`
- Beitritt poster download serves committed `public/join/poster-*.pdf` again (Vercel serverless had dropped canvas fonts → blank text, QR+URL only)
- Split `app/actions.js` into domain modules under `app/actions/` with a thin re-export barrel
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
- Join failure mails are rate-limited in `recordJoinFailure` and skip pure validation codes
- `package.json` declares `"type": "module"`; `.gitattributes` enforces LF; `next-env.d.ts` is stabilized via `ensure-next-env`
- ESLint noise reduced (`next/link`, `next/image`, `loadFont`, shared client-mount helper)

## Remaining (larger follow-ups)

- _(none — previous Remaining items shipped in this release)_

## [Previous releases]

See the git history at https://github.com/mariomuja/schulverein/commits/main
for prior changes.
