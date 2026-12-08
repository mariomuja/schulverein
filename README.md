# Schulverein des Gymnasiums Heidberg e.V.

![Übersicht der Anwendung](docs/architektur.png)

Web-App für Förderanträge, Mitgliedsdaten, neue Mitgliedschaften und Statistik.

Produktion: [schulverein.vercel.app](https://schulverein.vercel.app)

Die Seiten sind nicht für Suchmaschinen bestimmt. Ohne persönlichen Zugangslink zeigt die Startseite nur den Hinweis, den zugesendeten Link zu nutzen. Die Beitrittsseite ist öffentlich unter [/beitritt](https://schulverein.vercel.app/beitritt) erreichbar. QR-Code und Plakat verwenden weiter den bisherigen Beitrittslink. Ein Aufruf dieses Links führt auf /beitritt.

## Funktionen

### Förderanträge

- Anträge mit Datum, Antragsteller, Zweck und Höchstbetrag anlegen, ändern und entfernen, solange die Abstimmung offen ist.
- Mit Ja oder Nein abstimmen. Genehmigt ist ein Antrag, wenn mehr als die Hälfte der Stimmberechtigten mit Ja stimmt.
- Belege an offenen Anträgen hinterlegen (JPEG, PNG, WebP, GIF, HEIC, HEIF, PDF; höchstens 12 Dateien, je 4 MB) und in der Vorschau mit Lupe ansehen.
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
- Betreff und Text der ausgehenden Mails stehen unter E-Mail-Vorlagen. Platzhalter sind `{Vorname}`, `{Name}`, `{Link}`, `{Verein}`, `{Kontoinhaber}` und `{Anzahl}`.

### Neue Mitgliedschaft

- Die Beitrittsseite ist öffentlich. Dieselben Inhalte gibt es auf Deutsch, Englisch, Hindi, Spanisch, Französisch, Bengalisch, Arabisch, Türkisch, Chinesisch, Vietnamesisch und Thai. Die Überschrift nennt den Verein in Hamburg, damit er von einem gleichnamigen Schulverein in einem anderen Bundesland zu unterscheiden ist.
- Neben dem Formular stehen ein QR-Code und ein A4-Plakat als PDF. Beide führen auf den bestehenden Beitrittslink. Das deutsche Plakat wird beim Abruf erzeugt. Die übrigen Sprachen liegen als PDF bereit. Der Flyer liegt daneben.
- Die Mitgliedschaft gilt erst, wenn die E-Mail-Adresse über den Link bestätigt ist. Dafür wird die Vorlage „Mitgliedschaft bestätigen“ verwendet. Der Link gilt 48 Stunden.
- Nach der Bestätigung geht die Vorlage „Willkommen als Mitglied“ an das neue Mitglied. Der Verein erhält die Vorlage „Hinweis: neues Mitglied“ an schulverein@gymnasium-heidberg.de, einschließlich der aktuellen Mitgliederzahl.
- Solange die Prüfung in der Mitgliederverwaltung eingeschaltet ist, sperrt ein bereits gespeicherter Kontoinhaber, eine bereits gespeicherte E-Mail-Adresse oder eine bereits gespeicherte IBAN den Beitritt. Die Antwort nennt den Grund nicht.
- Der Beitrag pro Schuljahr liegt zwischen 25 und 1000 Euro. Die IBAN muss zu einem SEPA-Land gehören, das die VR Bank in Holstein eG, Filiale Norderstedt, per Lastschrift belastet. Im EWR genügt die IBAN. Außerhalb des EWR ist ein BIC nötig. Bei einer deutschen IBAN erscheint der Bankname unter dem Feld, sobald die IBAN gültig ist. Das Format wird schon bei der Eingabe geprüft.
- Vor dem Absenden prüft ALTCHA in der Anwendung, ob ein Mensch das Formular sendet.
- Unter den Rechtshinweisen kann ein Hinweis zum Formular gesendet werden. Die Mail geht an schulverein@gymnasium-heidberg.de.
- Impressum und Datenschutz stehen unter der Fußzeile und öffnen sich im Dialog. Der Dialog schließt über das Kreuz. Die Fußzeile der Beitrittsseite nennt keine Straße.
- Das Lastschriftmandat wird beim Beitritt bestätigt und mit den Kontodaten verschlüsselt aufbewahrt. Die Mandatsreferenz in der SEPA-Datei setzt sich aus der Mitgliedsnummer und dem Wort Schulverein zusammen.
- Die SEPA-Liste lädt nur, wer die Vorankündigung an die Mitglieder zur Kenntnis genommen hat. Entwürfe und ausgetretene Mitglieder sind darin nicht enthalten.
- Eine Beitrittssitzung sieht keine Mitgliederliste, keine Anträge, keine SEPA-Datei und keine Benutzerverwaltung. Eine Vorstandssitzung bleibt beim Öffnen von /beitritt erhalten.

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
- **Browser.** Produktion erzwingt HTTPS. Die Seiten lassen sich nicht in fremde Rahmen setzen, der Referrer bleibt leer, und Skripte kommen nur von der eigenen Adresse und vom Bootstrap-CDN. Suchmaschinen sind ausgeschlossen. Anmeldung und Beitritt werden nicht zwischengespeichert.
- **Revision.** Abgeschlossene Abstimmungen schreiben Trigger in PostgreSQL fest. Diese Trigger legt ein eigenes Datenbankkonto an. Das Konto der laufenden Anwendung kann sie nicht ändern.
- **Beitritt.** Das Formular verlangt eine gültige E-Mail-Adresse, eine IBAN aus dem SEPA-Raum der Hausbank und eine bestandene Prüfung, ob ein Mensch sendet. Solange die Prüfung in der Mitgliederverwaltung eingeschaltet ist, sperrt ein bereits gespeicherter Kontoinhaber, eine bereits gespeicherte Adresse oder eine bereits gespeicherte IBAN den Beitritt. Automatische Massenanfragen und Feedback sind begrenzt.

## Revision

Beim Abschließen schreibt die App eine Niederschrift mit Stimmen, Betrag und Prüfcode. Trigger in PostgreSQL verhindern danach Änderungen an Antrag, Stimmen, Belegen und Niederschrift.

## Technik

- Next.js 16.4 (App Router) und React 19.3
- Bootstrap 5.3.9 und Bootstrap Icons 1.13
- PostgreSQL auf Neon, Zugriff über `pg` 8.23
- PDF mit `pdf-lib` 1.17, QR-Codes mit `qrcode` 1.5
- Ausgehende E-Mails über Gmail (`smtp.gmail.com`), Absender noreply.schulverein.heidberg@gmail.com. Darüber gehen der Bestätigungslink, die Willkommensmail, der Hinweis auf ein neues Mitglied, die Austrittsbestätigung, die Einladung zur Mitgliederversammlung und das Feedback zum Beitrittsformular.
- ALTCHA am Beitrittsformular, geprüft in der Anwendung selbst
- Vitest 5 für die Unit-Tests
- Betrieb auf Vercel

## Lokal starten

```bash
npm install
npm run setup-db
npm run dev
```

Die App läuft danach unter [http://localhost:3000](http://localhost:3000).

```bash
npm test
```

`npm test` führt die Unit-Tests aus und verlangt volle Abdeckung von Anweisungen, Zweigen, Funktionen und Zeilen.

In `.env.local` werden erwartet, ohne die Datei einzuchecken:

- `DATABASE_URL` für die App
- `DIRECT_URL` für das Anlegen der Datenbank
- `DATABASE_URL_OWNER` für Einrichtung und Revisionsschutz, wenn das App-Konto die Trigger nicht anlegen darf
- `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_FROM` und `MAIL_PASSWORD` für den Versand
- `TURNSTILE_SITE_KEY` und `TURNSTILE_SECRET_KEY` für die Prüfung am Beitrittsformular

`npm run setup-db` legt Tabellen, Trigger und die ersten Konten an. Die ausgegebenen Zugangslinks gehören nicht ins Repository.

## Deployment

Änderungen an `main` werden nach GitHub gepusht und die Produktion mit der Vercel-CLI ausgerollt:

```bash
npx vercel deploy --prod --yes --scope mario-muja
```

Verbindungsdaten und Zugangslinks bleiben in den Umgebungsvariablen von Vercel und Neon.
