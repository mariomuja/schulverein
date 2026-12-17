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
import { cleanLegacyPurpose, insertLegacyExternalApplication } from '../lib/legacy-application.mjs';
import { encryptIban } from '../lib/member-secret.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.join(__dirname, 'fixtures', 'volksbank-auftraege');

/** @type {Array<{ applicationDate: string, applicant: string, purpose: string, amountCents: number, iban: string, pdf: string }>} */
const ENTRIES = [
  {
    applicationDate: '2023-09-06',
    applicant: 'Volker Blum',
    purpose: 'Förderantrag Law for School',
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
    purpose: 'IVK Besuch Hagenbeck Förderantrag',
    amountCents: 12700,
    iban: 'DE58200505501222497263',
    pdf: '03-heumann-hagenbeck.pdf',
  },
  {
    applicationDate: '2024-01-14',
    applicant: 'Hormann Susan',
    purpose: 'Transporter Musifa',
    amountCents: 35000,
    iban: 'DE08200800000901194800',
    pdf: '04-hormann-transporter.pdf',
  },
  {
    applicationDate: '2023-06-28',
    applicant: 'Volker Blum',
    purpose: 'Förderantrag Projektwoche 09/2023 Sozialkompetenztraining',
    amountCents: 150000,
    iban: 'DE90250100300132050300',
    pdf: '05-blum-sozialkompetenz.pdf',
  },
  {
    applicationDate: '2023-08-27',
    applicant: 'Fraedrich, Wolfgang',
    purpose: 'Förderantrag Verbrauchsmaterial Projekttage 07/2023',
    amountCents: 8209,
    iban: 'DE49200100200380237202',
    pdf: '06-fraedrich-projekttage.pdf',
  },
  {
    applicationDate: '2023-09-13',
    applicant: 'Wulf, Johannes',
    purpose: 'Förderantrag Jugend trainiert für Olympia',
    amountCents: 85000,
    iban: 'DE21201900030086482300',
    pdf: '07-wulf-olympia.pdf',
  },
  {
    applicationDate: '2023-11-28',
    applicant: 'Julia Carstensen',
    purpose: 'Förderantrag Nikolausaktion Schulsprecher',
    amountCents: 77843,
    iban: 'DE34200505501032886945',
    pdf: '08-carstensen-nikolaus.pdf',
  },
  {
    applicationDate: '2023-12-07',
    applicant: 'Andrea GRambeck',
    purpose: 'Förderantrag Fahrtkosten Golf',
    amountCents: 7040,
    iban: 'DE34200505501313120915',
    pdf: '09-grambeck-golf.pdf',
  },
  {
    applicationDate: '2023-12-17',
    applicant: 'Mario Muja',
    purpose: 'Bewirtung Besprechung MV+KP',
    amountCents: 5510,
    iban: 'DE89760300800240434728',
    pdf: '10-muja-bewirtung.pdf',
  },
  {
    applicationDate: '2023-12-18',
    applicant: 'Graaf, Beate',
    purpose: 'Erstattung Material für Ganztagsbetreuung',
    amountCents: 12593,
    iban: 'DE41200505501313479980',
    pdf: '11-graaf-ganztag.pdf',
  },
  {
    applicationDate: '2024-01-09',
    applicant: 'Wulf, Johannes',
    purpose: 'Schülerklavier+Transport',
    amountCents: 129200,
    iban: 'DE21201900030086482300',
    pdf: '12-wulf-klavier.pdf',
  },
  {
    applicationDate: '2024-01-13',
    applicant: 'Katja Heumann',
    purpose: 'IVK Ausflug Eiarena',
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
  {
    applicationDate: '2025-04-16',
    applicant: 'Philipp Muja',
    purpose: 'Erstattung Spotify Premium Technik AG',
    amountCents: 9900,
    iban: 'DE85200505501032907949',
    pdf: '16-spotify-technik.pdf',
  },
  {
    applicationDate: '2024-05-16',
    applicant: 'IWJB gGmbH',
    purpose: 'Rg ZT-106-0524 Gymnasium Heidberg, Hamburg',
    amountCents: 63000,
    iban: 'DE89520900000000500909',
    pdf: '17-lintener-zukunftstag.pdf',
  },
  {
    applicationDate: '2024-07-11',
    applicant: 'Volker Blum',
    purpose: 'Law4School-Jg5+6',
    amountCents: 41650,
    iban: 'DE90250100300132050300',
    pdf: '18-blum-law4school-jg56.pdf',
  },
  {
    applicationDate: '2024-07-11',
    applicant: 'Volker Blum',
    purpose: 'Law4School-Jg7-9',
    amountCents: 41650,
    iban: 'DE90250100300132050300',
    pdf: '19-blum-law4school-jg79.pdf',
  },
  {
    applicationDate: '2024-07-11',
    applicant: 'Volker Blum',
    purpose: 'SozKompetenztraining-Jg5',
    amountCents: 150000,
    iban: 'DE90250100300132050300',
    pdf: '20-blum-sozkompetenz-jg5.pdf',
  },
  {
    applicationDate: '2024-08-13',
    applicant: 'Fraedrich, Wolfgang',
    purpose: 'ProfilreiseMalta',
    amountCents: 306320,
    iban: 'DE49200100200380237202',
    pdf: '21-fraedrich-malta.pdf',
  },
  {
    applicationDate: '2024-08-13',
    applicant: 'Fraedrich, Wolfgang',
    purpose: 'Website-Hosting',
    amountCents: 19336,
    iban: 'DE49200100200380237202',
    pdf: '22-fraedrich-hosting.pdf',
  },
  {
    applicationDate: '2024-11-22',
    applicant: 'Volker Blum',
    purpose: 'SR-Fahrt Nov 2024',
    amountCents: 100000,
    iban: 'DE90250100300132050300',
    pdf: '23-blum-sr-fahrt.pdf',
  },
  {
    applicationDate: '2024-11-24',
    applicant: 'Fraedrich, Wolfgang',
    purpose: 'Endabrechnung Malta 09/24',
    amountCents: 14605,
    iban: 'DE49200100200380237202',
    pdf: '24-fraedrich-malta-end.pdf',
  },
  {
    applicationDate: '2025-01-17',
    applicant: 'Hormann Susan',
    purpose: 'Musifa 2025 Transporter',
    amountCents: 35336,
    iban: 'DE08200800000901194800',
    pdf: '25-hormann-musifa-2025.pdf',
  },
  {
    applicationDate: '2025-01-19',
    applicant: 'Beckmann Mahlzeit',
    purpose: 'Rg Essen für Nelli Sikora',
    amountCents: 31900,
    iban: 'DE20200505501501826034',
    pdf: '26-beckmann-nelli.pdf',
  },
  {
    applicationDate: '2025-01-31',
    applicant: 'Ollinger, Romarai',
    purpose: 'Zwischenfinanzierung-Bretagne-Vilaumi-Teil 2',
    amountCents: 350000,
    iban: 'DE09200505501228443857',
    pdf: '27-vilaumi-bretagne.pdf',
  },
  {
    // Filename says FA-20151206; purpose/transfer are Nikolaus 2025 → use 2025-12-06.
    applicationDate: '2025-12-06',
    applicant: 'George Bogdan Lazarjan',
    purpose: 'Nikolaus-Aktion Schulsprecher 2025',
    amountCents: 70000,
    iban: 'DE06206905000000411814',
    pdf: '28-schulsprecher-nikolaus-2025.pdf',
  },
  {
    applicationDate: '2025-08-19',
    applicant: 'Tobias Rupp',
    purpose: 'Studienreise Kroatien',
    amountCents: 396900,
    iban: 'DE33370501981937177994',
    pdf: '29-rupp-kroatien.pdf',
  },
  {
    applicationDate: '2025-09-11',
    applicant: 'Volker Blum',
    purpose: 'Webinar Law for School',
    amountCents: 45000,
    iban: 'DE90250100300132050300',
    pdf: '30-blum-law-webinar.pdf',
  },
  {
    applicationDate: '2025-10-06',
    applicant: 'Tobias Rupp',
    purpose: 'Studienreise Kroatien Antrag 2',
    amountCents: 108990,
    iban: 'DE33370501981937177994',
    pdf: '31-rupp-kroatien-2.pdf',
  },
  {
    applicationDate: '2025-12-13',
    applicant: 'Zink, Lena',
    purpose: 'Skifahrt 2026',
    amountCents: 30000,
    iban: 'DE06120300001081468157',
    pdf: '32-zink-skifahrt.pdf',
  },
  {
    applicationDate: '2026-01-23',
    applicant: 'Markus Fürstenberg',
    purpose: 'Schwerpunkt Spiele',
    amountCents: 40000,
    iban: 'DE80200505501211489016',
    pdf: '33-fuerstenberg-spiele.pdf',
  },
  {
    applicationDate: '2026-02-20',
    applicant: 'Tobias Rupp',
    purpose: 'Geologie-Reise',
    amountCents: 200000,
    iban: 'DE33370501981937177994',
    pdf: '34-rupp-geologie.pdf',
  },
  {
    applicationDate: '2026-03-16',
    applicant: 'Andrea Grambeck',
    purpose: 'Kopfhörer Klasse 6 D',
    amountCents: 24890,
    iban: 'DE90200100200370425205',
    pdf: '35-grambeck-kopfhoerer.pdf',
  },
  {
    applicationDate: '2026-05-05',
    applicant: 'Meike Brand',
    purpose: 'Popcorn-Maschine',
    amountCents: 18500,
    iban: 'DE39201900030031058019',
    pdf: '36-brand-popcorn.pdf',
  },
  {
    applicationDate: '2026-06-16',
    applicant: 'Meike Brand',
    purpose: 'Surf AG Reise Verpflegung',
    amountCents: 100000,
    iban: 'DE39201900030031058019',
    pdf: '37-brand-surf-verpflegung.pdf',
  },
  {
    applicationDate: '2026-06-21',
    applicant: 'Lintener, Meike',
    purpose: 'Deko Abiturentlassungen Shein & Temu',
    amountCents: 23673,
    iban: 'DE66250100300857039305',
    pdf: '38-lintener-abitur-deko.pdf',
  },
  {
    applicationDate: '2026-07-03',
    applicant: 'Graaf, Beate',
    purpose: 'Erstattung Material für Ganztagsbetreuung',
    amountCents: 6679,
    iban: 'DE41200505501313479980',
    pdf: '39-graaf-ganztag-2026.pdf',
  },
  {
    applicationDate: '2026-07-03',
    applicant: 'Graaf, Beate',
    purpose: 'Erstattung Ausgaben für Garten AG',
    amountCents: 15305,
    iban: 'DE41200505501313479980',
    pdf: '40-graaf-gartenag.pdf',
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
      const purpose = cleanLegacyPurpose(entry.purpose);
      const existing = await q(
        `SELECT id
         FROM applications
         WHERE application_date = $1::date
           AND amount_cents = $2
           AND applicant = $3
           AND purpose = $4
         LIMIT 1`,
        [entry.applicationDate, entry.amountCents, entry.applicant, purpose]
      );
      if (existing.rowCount > 0) {
        console.log(`skip existing #${existing.rows[0].id}: ${entry.applicationDate} ${purpose}`);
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
          purpose,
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
