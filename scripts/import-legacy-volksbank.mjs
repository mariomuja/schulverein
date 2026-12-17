#!/usr/bin/env node
/**
 * Import sealed, approved Förderanträge from Volksbank Auftragsbestätigungen.
 * Requires DATABASE_URL (or OWNER/DIRECT). MEMBER_DATA_KEY encrypts IBANs when set;
 * otherwise IBANs are stored as plaintext (decryptIban passthrough).
 * Does not send mail. Idempotent by (application_date, purpose, amount_cents).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { insertLegacyExternalApplication } from '../lib/legacy-application.mjs';
import { encryptIban } from '../lib/member-secret.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.join(__dirname, 'fixtures', 'volksbank-auftraege');

/** @type {Array<{ applicationDate: string, applicant: string, purpose: string, amountCents: number, iban: string, pdf: string }>} */
const ENTRIES = [
  {
    applicationDate: '2023-09-06',
    applicant: 'Volker Blum',
    purpose: 'Förderantrag 06.09.2023 - Law for School',
    amountCents: 41650,
    iban: 'DE90250100300132050300',
    pdf: '01-blum-law-for-school.pdf',
  },
  {
    applicationDate: '2023-07-04',
    applicant: 'Trotec GmbH',
    purpose: 'Kd.Nr. 4778803 ÖFF',
    amountCents: 73478,
    iban: 'DE72370694120105063016',
    pdf: '02-trotec.pdf',
  },
  {
    applicationDate: '2023-09-24',
    applicant: 'Katja Heumann',
    purpose: 'IVK Besuch Hagenbeck Förderantrag v. 24.09.2023',
    amountCents: 12700,
    iban: 'DE58200505501222497263',
    pdf: '03-heumann-hagenbeck.pdf',
  },
  {
    applicationDate: '2024-01-14',
    applicant: 'Hormann Susan',
    purpose: 'FA 14.01.2024 - Transporter Musifa',
    amountCents: 35000,
    iban: 'DE08200800000901194800',
    pdf: '04-hormann-transporter.pdf',
  },
  {
    applicationDate: '2023-06-28',
    applicant: 'Volker Blum',
    purpose: 'Förderantrag 28.06.2023 Projektwoche 09/2023 Sozialkompetenztraining',
    amountCents: 150000,
    iban: 'DE90250100300132050300',
    pdf: '05-blum-sozialkompetenz.pdf',
  },
  {
    applicationDate: '2023-08-27',
    applicant: 'Fraedrich, Wolfgang',
    purpose: 'Förderantrag 27.08.2023-Verbrauchsmaterial Projekttage 07/2023',
    amountCents: 8209,
    iban: 'DE49200100200380237202',
    pdf: '06-fraedrich-projekttage.pdf',
  },
  {
    applicationDate: '2023-09-13',
    applicant: 'Wulf, Johannes',
    purpose: 'Förderantrag 13.09.2023 Jugend trainiert für Olympia',
    amountCents: 85000,
    iban: 'DE21201900030086482300',
    pdf: '07-wulf-olympia.pdf',
  },
  {
    applicationDate: '2023-11-28',
    applicant: 'Julia Carstensen',
    purpose: 'Förderantrag 28.11.2023 - Nikolausaktion Schulsprecher',
    amountCents: 77843,
    iban: 'DE34200505501032886945',
    pdf: '08-carstensen-nikolaus.pdf',
  },
  {
    applicationDate: '2023-12-07',
    applicant: 'Andrea GRambeck',
    purpose: 'Förderantrag 07.12.2023 - Fahrtkosten Golf',
    amountCents: 7040,
    iban: 'DE34200505501313120915',
    pdf: '09-grambeck-golf.pdf',
  },
  {
    applicationDate: '2023-12-17',
    applicant: 'Mario Muja',
    purpose: 'FA 17.12.2023 - Bewirtung Besprechung MV+KP',
    amountCents: 5510,
    iban: 'DE89760300800240434728',
    pdf: '10-muja-bewirtung.pdf',
  },
  {
    applicationDate: '2023-12-18',
    applicant: 'Graaf, Beate',
    purpose: 'Erstattung Material für Ganztagsbetreuung FA 18.12.2023',
    amountCents: 12593,
    iban: 'DE41200505501313479980',
    pdf: '11-graaf-ganztag.pdf',
  },
  {
    applicationDate: '2024-01-09',
    applicant: 'Wulf, Johannes',
    purpose: 'Schülerklavier+Transport FA vom 09.01.2024',
    amountCents: 129200,
    iban: 'DE21201900030086482300',
    pdf: '12-wulf-klavier.pdf',
  },
  {
    applicationDate: '2024-01-13',
    applicant: 'Katja Heumann',
    purpose: 'FA 13.01.2024 IVK Ausflug Eiarena',
    amountCents: 27700,
    iban: 'DE58200505501222497263',
    pdf: '13-heumann-eisarena.pdf',
  },
  {
    applicationDate: '2024-01-02',
    applicant: 'Kanzlei Dr. Kohn',
    purpose: 'FK-2185-22',
    amountCents: 8001,
    iban: 'DE13210700240066991100',
    pdf: '14-kohn-notar.pdf',
  },
  {
    applicationDate: '2023-10-27',
    applicant: 'Ilka Frey',
    purpose: 'Emo2Type 10-Finger-Schreiben',
    amountCents: 24000,
    iban: 'DE39200505501209133527',
    pdf: '15-frey-10finger.pdf',
  },
];

function connectionString() {
  return process.env.DATABASE_URL_OWNER || process.env.DIRECT_URL || process.env.DATABASE_URL || '';
}

function sslOption() {
  if (process.env.DATABASE_SSL === 'disable') return false;
  return { rejectUnauthorized: false };
}

async function main() {
  const url = connectionString();
  if (!url) {
    console.error('import-legacy-volksbank: set DATABASE_URL_OWNER, DIRECT_URL, or DATABASE_URL');
    process.exit(1);
  }
  process.env.SKIP_APPLICATION_MAIL = '1';

  const canEncrypt = Boolean(String(process.env.MEMBER_DATA_KEY || '').trim());
  if (!canEncrypt) {
    console.warn(
      'import-legacy-volksbank: MEMBER_DATA_KEY missing — storing IBANs as plaintext (decryptIban passthrough)'
    );
  }

  const client = new pg.Client({ connectionString: url, ssl: sslOption() });
  await client.connect();
  const q = (text, params) => client.query(text, params);

  let created = 0;
  let skipped = 0;

  try {
    for (const entry of ENTRIES) {
      const existing = await q(
        `SELECT id
         FROM applications
         WHERE application_date = $1::date
           AND purpose = $2
           AND amount_cents = $3
         LIMIT 1`,
        [entry.applicationDate, entry.purpose, entry.amountCents]
      );
      if (existing.rowCount > 0) {
        console.log(
          `skip existing #${existing.rows[0].id}: ${entry.applicationDate} ${entry.purpose}`
        );
        skipped += 1;
        continue;
      }

      const pdfPath = path.join(fixturesDir, entry.pdf);
      if (!fs.existsSync(pdfPath)) {
        throw new Error(`missing PDF fixture: ${pdfPath}`);
      }
      const content = fs.readFileSync(pdfPath);
      const paymentIban = canEncrypt ? encryptIban(entry.iban) : entry.iban;

      await q('BEGIN');
      try {
        const result = await insertLegacyExternalApplication(q, {
          applicationDate: entry.applicationDate,
          applicant: entry.applicant,
          purpose: entry.purpose,
          amountCents: entry.amountCents,
          paymentHolder: entry.applicant,
          paymentIban,
          files: [
            {
              fileName: entry.pdf,
              contentType: 'application/pdf',
              content,
            },
          ],
        });
        await q('COMMIT');
        console.log(
          `created #${result.id}: ${entry.applicationDate} ${entry.applicant} ${entry.amountCents}`
        );
        created += 1;
      } catch (error) {
        await q('ROLLBACK');
        throw error;
      }
    }
  } finally {
    await client.end();
  }

  console.log(`import-legacy-volksbank: done (created ${created}, skipped ${skipped})`);
}

main().catch((error) => {
  console.error('import-legacy-volksbank failed:', error.message || error);
  process.exit(1);
});
