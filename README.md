# Schulverein des Gymnasiums Heidberg e.V.

![Übersicht der Anwendung](docs/architektur.png)

Web-App für Förderanträge, Mitgliedsdaten, neue Mitgliedschaften und Statistik.

Produktion: [schulverein.vercel.app](https://schulverein.vercel.app)

Die Seiten sind nicht für Suchmaschinen bestimmt. Ohne persönlichen Zugangslink zeigt die Startseite nur den Hinweis, den zugesendeten Link zu nutzen. Die Beitrittsseite ist öffentlich unter [/beitritt](https://schulverein.vercel.app/beitritt) erreichbar. QR-Code und Plakat verwenden weiter den bisherigen Beitrittslink. Ein Aufruf dieses Links führt auf /beitritt.

## Funktionen

### Förderanträge

- Anträge mit Datum, Antragsteller, Zweck und Höchstbetrag anlegen, ändern und entfernen, solange die Abstimmung offen ist.
- Beim Anlegen geht „Hinweis: neuer Förderantrag“ an die stimmberechtigten Benutzer (Vorsitz, Stellvertretung, Beisitz): erste Adresse als An, weitere in CC — nicht an schulverein@gymnasium-heidberg.de.
- Bei Genehmigung geht „Förderantrag genehmigt“ an den Antragsteller; dieselben Stimmberechtigten stehen in CC (ebenfalls nicht schulverein@).
- Mit Ja oder Nein abstimmen. Genehmigt ist ein Antrag, wenn mehr als die Hälfte der Stimmberechtigten mit Ja stimmt.
- Belege an offenen Anträgen hinterlegen (JPEG, PNG, WebP, GIF, HEIC, HEIF, PDF; höchstens 12 Dateien je Antrag und je Upload, jede bis 4 MB). Die Datei muss zur Endung passen, nicht nur den Namen tragen. In der Vorschau gibt es eine Lupe.
- Die Abstimmung abschließen, sobald ein Beleg hinterlegt ist. Das kann nur der Schatzmeister. Danach sind Antrag, Stimmen und Belege festgeschrieben. Der Höchstbetrag darf über dem Betrag auf dem Beleg liegen.
- Alle Anträge als CSV und als PDF exportieren. Kontodaten stehen dort nicht.
- Auf dem Notebook (ab 1200 px Breite) stehen die Anträge in einer Tabelle. Darunter erscheinen sie als Karten.
- Auf der Beitrittsseite stehen bis zu zehn genehmigte Förderungen mit Datum und Zweck. Bewirtung und Präsente erscheinen dort nicht. Namen der Abstimmenden werden nicht geladen.

### Mitgliedsdaten

- Mitglieder mit Kontoinhaber, E-Mail, Mitgliedsnummer, Eintrittsdatum und Beitrag erfassen, ändern und nach dem Namen filtern. Der Kontoinhaber ist eine Zeile, so wie die Bank sie führt.
- Neue Mitglieder haben einen Beitrag von 25 bis 1000 Euro je Schuljahr. Bei einem bestehenden Mitglied ist jeder positive Betrag bis 1000 Euro möglich.
- Gespeichert werden dazu IBAN, Bankname und BIC. Außerhalb des EWR ist der BIC erforderlich.
- Austritte bleiben in der Liste. Liegt eine E-Mail-Adresse vor, geht die Vorlage „Austritt“ an das Mitglied. Sie bedankt sich für das Vertrauen, bestätigt den Austritt und dass keine weiteren Abbuchungen stattfinden.
- E-Mail-Adressen exportieren und die Einladung zur Mitgliederversammlung aus einer Vorlage versenden.
- Betreff und Text der ausgehenden Mails stehen unter E-Mail-Vorlagen und werden beim Versand aus der Datenbank gelesen (nicht aus fest verdrahteten Texten). Platzhalter sind `{Vorname}`, `{Name}`, `{Link}`, `{Verein}`, `{Kontoinhaber}`, `{Anzahl}`, `{Datum}`, `{Antragsteller}`, `{Zweck}`, `{Betrag}` und `{Protokoll}`.

### Neue Mitgliedschaft

- Die Beitrittsseite ist öffentlich. Dieselben Inhalte gibt es auf Deutsch, Englisch, Hindi, Spanisch, Französisch, Bengalisch, Arabisch, Türkisch, Chinesisch, Vietnamesisch und Thai. Die Überschrift nennt den Verein in Hamburg, damit er von einem gleichnamigen Schulverein in einem anderen Bundesland zu unterscheiden ist.
- Neben dem Formular stehen ein QR-Code und ein A4-Plakat als PDF. Beide führen auf den bestehenden Beitrittslink. Das deutsche Plakat wird beim Abruf erzeugt. Die übrigen Sprachen liegen als PDF bereit. Der Flyer liegt daneben.
- Die Mitgliedschaft gilt erst, wenn die E-Mail-Adresse über den Link bestätigt ist. Dafür wird die Vorlage „Mitgliedschaft bestätigen“ verwendet. Der Link gilt 48 Stunden.
- Nach der Bestätigung geht die Vorlage „Willkommen als Mitglied“ an das neue Mitglied. Die Vorlage „Hinweis: neues Mitglied“ geht einmal an Vorsitz, Stellvertretung und Beisitz (alle Adressen in An, ohne CC; doppelte Rollen nur einmal), mit `{Anzahl}` = Mitgliederzahl einschließlich des neuen Mitglieds — nicht an das neue Mitglied und nicht an schulverein@gymnasium-heidberg.de. Betreff und Text kommen aus dem Tab Vorlagen.
- Solange die Prüfung in der Mitgliederverwaltung eingeschaltet ist, sperrt ein bereits gespeicherter Kontoinhaber, eine bereits gespeicherte E-Mail-Adresse oder eine bereits gespeicherte IBAN den Beitritt. Die Antwort nennt den Grund nicht.
- Der Beitrag pro Schuljahr liegt zwischen 25 und 1000 Euro. Die IBAN muss zu einem SEPA-Land gehören, das die VR Bank in Holstein eG, Filiale Norderstedt, per Lastschrift belastet. Im EWR genügt die IBAN. Außerhalb des EWR ist ein BIC nötig. Bei einer deutschen IBAN erscheint der Bankname unter dem Feld, sobald die IBAN gültig ist. Das Format wird schon bei der Eingabe geprüft.
- Vor dem Absenden prüft ALTCHA in der Anwendung, ob ein Mensch das Formular sendet.
- Unter den Rechtshinweisen kann ein Hinweis zum Formular gesendet werden. Der Hinweis wird nur im Änderungsprotokoll gespeichert (keine Mail an schulverein@gymnasium-heidberg.de).
- Impressum und Datenschutz stehen unter der Fußzeile und öffnen sich im Dialog. Der Dialog schließt über das Kreuz. Die Fußzeile der Beitrittsseite nennt keine Straße.
- Das Lastschriftmandat wird beim Beitritt bestätigt und mit den Kontodaten verschlüsselt aufbewahrt. Die Mandatsreferenz in der SEPA-Datei setzt sich aus der Mitgliedsnummer und dem Wort Schulverein zusammen.
- Die SEPA-Liste lädt nur, wer die Vorankündigung an die Mitglieder zur Kenntnis genommen hat. Entwürfe und ausgetretene Mitglieder sind darin nicht enthalten.
- Eine Beitrittssitzung sieht keine Mitgliederliste, keine Anträge, keine SEPA-Datei und keine Benutzerverwaltung. Eine Vorstandssitzung bleibt beim Öffnen von /beitritt erhalten.

### Einnahmen & Ausgaben

- Kontoauszüge als PDF importieren; Buchungen und Kontostände je Konto einsehen.
- „Bericht herunterladen“ öffnet eine Jahresauswahl (nur Jahre mit importierten Buchungen) und erzeugt ein PDF zur Vorbereitung der Freistellung (Finanzamt Hamburg-Nord): absatzweise Rechtsgrundlagen (einschlägige §§ AO / KStG / GewStG mit kurzer Einhaltungserläuterung), Einnahmen-Überschuss-Rechnung, Tätigkeitsbericht und Mittelverwendung aus genehmigten bzw. abgeschlossenen Förderanträgen mit Belegen, Vermögen/Kontostände und Hinweise zu Datenlücken. Der Bericht stellt klar, dass kein wirtschaftlicher Geschäftsbetrieb besteht (keine Warenverkäufe auf Festen; Spenden nur auf das Vereinskonto). Satzung und MV-Protokolle werden nicht erzeugt — die bitte selbst beifügen.

### Statistik

- Eintritte und Austritte für das laufende Jahr, die letzten fünf Jahre, die letzten zehn Jahre und seit Beginn.
- Mitgliederentwicklung je Jahr mit neuen Mitgliedern, Austritten und Bestand zum Jahresende.
- Diagramme für die Eintritte je Jahr und für den Bestand.

## Rechte

Personen mit Schreibrecht legen Anträge an, stimmen ab, pflegen Belege und Benutzer. Personen mit Leserecht sehen die Anträge und können CSV und PDF herunterladen. Abschließen bleibt dem Schatzmeister vorbehalten.

Neue Konten entstehen in der Benutzerverwaltung. Der Schatzmeister wird dort nicht neu vergeben. Das Konto des Beitrittslinks erscheint dort nicht und erhält kein neues Token.

## Anmeldung

Jede Person des Vorstands hat einen dauerhaften persönlichen Link. Der Link wird nur als SHA-256-Hash gespeichert. Ein Aufruf legt eine Sitzung von 30 Tagen im Cookie `sv_session` an; auch die Sitzung liegt nur gehasht in der Datenbank. Der Beitrittslink legt stattdessen das Cookie `sv_join` an. Der Link selbst bleibt gültig und wird nicht in Referrer-Headern weitergegeben.

## Sicherheit

Mitgliedsdaten, Konten und Beitritte sind vertraulich. Die Anwendung hält sie mit den heute üblichen Mitteln geschlossen.

- **Ort.** Die Anwendung läuft bei Vercel in Frankfurt. Die Datenbank liegt bei Neon in der AWS-Region eu-central-1, ebenfalls Frankfurt.
- **Verbindung.** Die Verbindung zur Datenbank ist verschlüsselt. Das Zertifikat des Datenbankservers wird geprüft.
- **Speicherung.** Name, E-Mail, IBAN, BIC und das Lastschriftmandat eines Mitglieds liegen mit AES-256-GCM in der Datenbank. Jeder Datensatz erhält einen eigenen Zufallswert, der Schlüssel ist 256 Bit lang. Zugangslinks, Sitzungen und Bestätigungslinks speichert die Datenbank nur als SHA-256-Hash. Das Protokoll nennt keine IBAN und keine E-Mail-Adresse.
- **Schlüssel.** Datenbankkennwort und Verschlüsselungsschlüssel liegen in den Umgebungsvariablen von Vercel und Neon. Das Repository enthält den Quelltext und keine Zugangsdaten.
- **Zugriff.** Ohne den persönlichen Link sind die Vorstandsseiten leer. Die Beitrittsseite ist öffentlich und nimmt eine Mitgliedschaft entgegen. Die Sitzung steht in einem `httpOnly`-Cookie, gilt 30 Tage und wird in Produktion nur über HTTPS gesendet. `sv_join` öffnet keine Mitgliederliste, keine Abstimmung und keine Exporte. Lesen und Ändern der Mitglieder richtet sich nach dem gespeicherten Recht. Nach der ersten Erfassung zeigt der Änderungsdialog die Kontodaten nicht mehr. Zwei Personen, die gleichzeitig beitreten, sehen nur die eigenen Angaben.
- **Browser.** Produktion erzwingt HTTPS. Die Seiten lassen sich nicht in fremde Rahmen setzen, der Referrer bleibt leer, und Skripte, Schriften und die Gestaltung kommen von dieser Website. Suchmaschinen sind ausgeschlossen. Anmeldung und Beitritt werden nicht zwischengespeichert.
- **Revision.** Abgeschlossene Abstimmungen schreiben Trigger in PostgreSQL fest. Diese Trigger legt ein eigenes Datenbankkonto an. Das Konto der laufenden Anwendung kann sie nicht ändern.
- **Beitritt.** Das Formular verlangt eine gültige E-Mail-Adresse, eine IBAN aus dem SEPA-Raum der Hausbank und eine bestandene Prüfung, ob ein Mensch sendet. Solange die Prüfung in der Mitgliederverwaltung eingeschaltet ist, sperrt ein bereits gespeicherter Kontoinhaber, eine bereits gespeicherte Adresse oder eine bereits gespeicherte IBAN den Beitritt. Automatische Massenanfragen und Feedback sind begrenzt.

## Revision

Beim Abschließen schreibt die App eine Niederschrift mit Stimmen, Betrag und Prüfcode. Trigger in PostgreSQL verhindern danach Änderungen an Antrag, Stimmen, Belegen und Niederschrift.

## Technik

- Next.js 16.4 (App Router) und React 19.3, Node.js 22+
- Bootstrap 5.3.9, Bootstrap Icons 1.13 und Patrick Hand liegen im Build der Website
- PostgreSQL auf Neon, Zugriff über `pg` 8.23
- PDF mit `pdf-lib` 1.17, QR-Codes mit `qrcode` 1.5
- Ausgehende E-Mails über Gmail (`smtp.gmail.com`), Absender aus `MAIL_FROM` / `MAIL_USER` (typisch noreply.schulverein.heidberg@gmail.com). Automatisierte Mails nutzen die Vorlagen im Tab Vorlagen; Board-Hinweise gehen an Benutzer mit passender Rolle (Laufzeit-Lookup), nicht an fest verdrahtete Adressen.
- ALTCHA am Beitrittsformular, geprüft in der Anwendung selbst
- Vitest 5 für die Unit-Tests (100 % Abdeckung für Dateien außerhalb der Legacy-Liste in `vitest.config.mjs`)
- ESLint, Prettier und TypeScript. `lib/access.js` und `lib/action-input.js` sind mit `// @ts-check` geprüft. ESLint, Prettier und `tsc` laufen in der GitHub-Action.
- GitHub Actions für Tests, Lint und Schema-Prüfung; Betrieb auf Vercel

## Lokal starten

```bash
npm install
npm run setup-db
npm run dev
```

Die App läuft danach unter [http://localhost:3000](http://localhost:3000).

Vor dem Push lokal:

```bash
npm test
npm run lint
npm run format:check
```

`npm test` führt die Unit-Tests aus und verlangt volle Abdeckung von Anweisungen, Zweigen, Funktionen und Zeilen für alle Dateien, die nicht in `legacyCoverageGaps` stehen.

In `.env.local` werden erwartet, ohne die Datei einzuchecken:

- `DATABASE_URL` — gepoolte App-URL (Rolle `schulverein_app`, Host mit `-pooler`)
- `DIRECT_URL` — Neon-Owner-URL ohne Pooler (für `CREATE DATABASE` lokal und Schema-Checks)
- `DATABASE_URL_OWNER` — Owner-URL gegen `neondb` für Tabellen, Indizes und Trigger (falls das App-Konto keine Schema-Rechte hat)
- `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_FROM` und `MAIL_PASSWORD` für den Versand
- `MAIL_API_TOKEN` oder `INBOX_READ_TOKEN` (mind. 32 Zeichen) für `/api/mail` und `/api/posteingang`; alternativ Hash in `settings.mail_api_token_hash` via `node scripts/mint-mail-api-token.mjs`
- `TURNSTILE_SITE_KEY` und `TURNSTILE_SECRET_KEY` für die Prüfung am Beitrittsformular
- `CRON_SECRET` (Produktion) für `/api/cron/maintenance`; denselben Wert in Vercel und als GitHub-Actions-Secret setzen
- `BLOB_READ_WRITE_TOKEN` — privater Vercel-Blob-Store für App-Snapshots (Tab Backup & Restore)

Die Verbindungswerte kommen aus der Neon-Konsole (Connection details) oder aus den Vercel-Umgebungsvariablen. Sie gehören nicht ins Repository und nicht in Issues oder Chat.

`npm run setup-db` legt Tabellen, Indizes, Trigger und die ersten Konten an. Auf Neon (`neondb`) wird `CREATE DATABASE schulverein` übersprungen. Die ausgegebenen Zugangslinks gehören nicht ins Repository.

## Qualitätssicherung auf GitHub

Jeder Push und Pull Request auf `main` startet drei unabhängige Jobs:

| Job                     | Inhalt                                                               |
| ----------------------- | -------------------------------------------------------------------- |
| Vitest (100 % coverage) | `npm test` auf Node 22                                               |
| ESLint and Prettier     | `npm run lint` und `npm run format:check`                            |
| Database schema check   | `npm run setup-db` zweimal gegen Postgres 16 (Syntax und Idempotenz) |

Die Produktions-Migration läuft getrennt davon. Details für Mitwirkende stehen in [CONTRIBUTING.md](CONTRIBUTING.md).

## Backup und Wiederherstellung

In der App (Tab **Backup & Restore**, Recht in der Benutzerverwaltung, Standard Schreibrecht für alle Vorstandsrollen) können manuelle ZIP-Snapshots aller Tabellen in **privatem Vercel Blob** erzeugt werden. Dafür `BLOB_READ_WRITE_TOKEN` setzen (privater Blob-Store). Es bleiben die letzten 10 Snapshots. Die Wiederherstellung ergänzt nur fehlende Datensätze (Primärschlüssel-Abgleich, `ON CONFLICT DO NOTHING`); bestehende Zeilen werden weder gelöscht noch geändert. Einfügen erfolgt in Fremdschlüssel-Reihenfolge (Eltern vor Kindern).

Zusätzlich für den Notfall:

1. In der Neon-Konsole unter **Backup & restore** einen **Snapshot** anlegen und behalten (auf dem Free-Plan ein manueller Snapshot).
2. Lokal eine Dump-Datei erzeugen (braucht `pg_dump` oder Docker und die Owner-URL in `.env.local`):

```bash
npm run backup-db
```

Die Datei landet unter `backups/` (gitignored). Wiederherstellen:

```bash
npm run restore-db -- backups/schulverein-….dump
```

Dumps nicht committen und nicht als öffentliche GitHub-Actions-Artefakte ablegen.

## Deployment

Ein Merge auf `main` löst zwei Dinge aus:

1. **Vercel** baut und rollt die App aus (kein zusätzlicher Build-Job in GitHub Actions nötig).
2. **GitHub Actions** (`Deploy & migrate database`) führt `npm run setup-db` gegen Neon aus. Dafür müssen in den Repository-Secrets `DIRECT_URL`, `DATABASE_URL` und `DATABASE_URL_OWNER` stehen. Der Workflow lässt sich unter Actions auch manuell starten (`workflow_dispatch`).

Automerge: Merges mit dem Standard-`GITHUB_TOKEN` lösen keine `on.push`-Workflows aus. Optional Secret `AUTO_MERGE_TOKEN` (fine-grained PAT: Contents + Pull requests Read/write) setzen, damit Deploy & migrate wieder über den Push auf `main` startet. Fehlt der PAT oder hat er zu wenig Rechte, fällt Auto-merge auf `GITHUB_TOKEN` zurück und dispatcht Deploy & migrate per `workflow_dispatch` (siehe `CONTRIBUTING.md`).

Verbindungsdaten und Zugangslinks bleiben in den Umgebungsvariablen von Vercel und Neon bzw. in den GitHub-Actions-Secrets.

Wartung (`/api/cron/maintenance`): kein Vercel Cron (Hobby blockiert häufigere Jobs und hat den Deploy gestört). GitHub Actions ruft die Route alle 5 Minuten auf, sobald `CRON_SECRET` gesetzt ist (optional `APP_URL`).

### Daten-API (`/api/v1`)

Maschinenlesbarer Zugang zu Vorstand-Daten mit **Benutzerrechten**. Auth per `Authorization: Bearer <login_token>` — derselbe persönliche Login-Token wie beim Board-Login (gehasht in `users.login_token`). Join-Link-Tokens werden abgelehnt. Rechte entsprechen Benutzerverwaltung (`lib/access.js`): ohne Recht → 403, ohne/ungültiger Bearer → 401.

Erste Slice:

| Route                       | Methoden   | Recht                              |
| --------------------------- | ---------- | ---------------------------------- |
| `/api/v1`                   | GET        | authentifiziert (Katalog + Rechte) |
| `/api/v1/me`                | GET        | authentifiziert                    |
| `/api/v1/members`           | GET        | Mitglieder lesen                   |
| `/api/v1/members/{id}`      | GET, PATCH | lesen / schreiben                  |
| `/api/v1/applications`      | GET        | Anträge lesen                      |
| `/api/v1/applications/{id}` | GET        | Anträge lesen                      |
| `/api/v1/users`             | GET        | Vorsitz (Benutzerverwaltung)       |

IBAN/BIC bei Mitgliedern nur mit SEPA-/Kassenrecht; Zahlungsdaten bei Anträgen nur Schatzmeister oder Antrags-Schreibrecht. `PATCH /api/v1/members/{id}` aktualisiert Stammdaten (u. a. E-Mail, Beitrag, Namen); Bankfelder nur mit SEPA-Recht.

```bash
# Katalog / Identität
curl -fsS -H "Authorization: Bearer $BOARD_LOGIN_TOKEN" "$APP_URL/api/v1"
curl -fsS -H "Authorization: Bearer $BOARD_LOGIN_TOKEN" "$APP_URL/api/v1/me"

# Mitglieder
curl -fsS -H "Authorization: Bearer $BOARD_LOGIN_TOKEN" "$APP_URL/api/v1/members"
curl -fsS -X PATCH -H "Authorization: Bearer $BOARD_LOGIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"email":"mitglied@example.test","contributionCents":3000}' \
  "$APP_URL/api/v1/members/12"
```

Die Mail-API (`/api/mail`) bleibt separat mit dem gemeinsamen Maschinen-Token.

### Mail-API (`/api/mail`)

Maschinenlesbarer Zugang zu Versand und IMAP (Posteingang / Gesendet), Auth per Bearer-Token (`MAIL_API_TOKEN` oder `INBOX_READ_TOKEN`, mind. 32 Zeichen) bzw. Hash in `settings.mail_api_token_hash` (`node scripts/mint-mail-api-token.mjs`). Ohne Token antwortet die Route mit 404.

```bash
# Gesendet listen / Betreffsuche
curl -fsS -H "Authorization: Bearer $MAIL_API_TOKEN" \
  "$APP_URL/api/mail?folder=sent&limit=50"
curl -fsS -H "Authorization: Bearer $MAIL_API_TOKEN" \
  "$APP_URL/api/mail?folder=sent&match=Weihnach"

# Senden
curl -fsS -X POST -H "Authorization: Bearer $MAIL_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"to":"mitglied@example.test","subject":"Hallo","text":"Text"}' \
  "$APP_URL/api/mail"

# Löschen: UID, exakter Betreff oder Teilstring-Match im Gesendet-Ordner
curl -fsS -X DELETE -H "Authorization: Bearer $MAIL_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"match":"Weihnach"}' "$APP_URL/api/mail"
```
