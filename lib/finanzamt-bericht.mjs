import { query } from './db.js';
import { isApproved } from './decision.js';
import {
  ledgerAccountLabel,
  ledgerAmountLabel,
  ledgerDateLabel,
  ledgerPurposeLabel,
  ledgerSummaryLines,
  sortLedgerEntries,
} from './ledger-view.mjs';
import { formatEuro } from './money.js';

export const clubLegalName = 'Schulverein des Gymnasiums Heidberg e.V.';

/** Chapters derived from app data (FA HH-Nord Freistellung prep). */
export const finanzamtDerivedChapters = [
  'jahresabschluss',
  'taetigkeitsbericht',
  'vermoegen',
];

/** Chapters Mario attaches himself — not generated here. */
export const finanzamtExternalChapters = ['satzung', 'mv-protokolle'];

/**
 * Calendar years that have at least one imported Kontoauszug booking.
 * @param {Array<{ bookedOn?: string }>} entries
 * @returns {number[]}
 */
export function yearsWithLedgerBookings(entries) {
  const years = new Set();
  for (const entry of Array.isArray(entries) ? entries : []) {
    const year = Number(String(entry.bookedOn || '').slice(0, 4));
    if (!Number.isInteger(year) || year < 1990 || year > 2100) continue;
    years.add(year);
  }
  return [...years].sort((left, right) => right - left);
}

/**
 * Parse year selection from URL/search params. Keeps only integers in range.
 * @param {URLSearchParams | FormData | Iterable<[string, string]> | string[] | string | null | undefined} source
 * @returns {number[]}
 */
export function parseBerichtYears(source) {
  const raw = [];
  if (source == null) return [];
  if (typeof source === 'string') {
    raw.push(...source.split(/[,;\s]+/));
  } else if (Array.isArray(source)) {
    raw.push(...source);
  } else if (typeof source.getAll === 'function') {
    raw.push(...source.getAll('jahre'), ...source.getAll('jahr'));
  } else if (typeof source[Symbol.iterator] === 'function') {
    for (const entry of source) {
      if (Array.isArray(entry)) {
        const [key, value] = entry;
        if (key === 'jahre' || key === 'jahr') raw.push(value);
      }
    }
  }
  const years = new Set();
  for (const part of raw) {
    for (const token of String(part).split(/[,;\s]+/)) {
      const year = Number(token.trim());
      if (!Number.isInteger(year) || year < 1990 || year > 2100) continue;
      years.add(year);
    }
  }
  return [...years].sort((left, right) => right - left);
}

/**
 * Intersect requested years with years that have bookings. Empty request → all available.
 * @param {number[]} requested
 * @param {number[]} available
 */
export function resolveBerichtYears(requested, available) {
  const have = Array.isArray(available) ? available : [];
  if (!Array.isArray(requested) || requested.length === 0) return [...have];
  const allowed = new Set(have);
  return requested.filter((year) => allowed.has(year));
}

/** Default selection for Freistellung (up to three most recent booking years). */
export function defaultBerichtYears(available) {
  return (available ?? []).slice(0, 3);
}

function entryYear(entry) {
  return Number(String(entry.bookedOn).slice(0, 4));
}

function applicationYear(application) {
  if (application.application_date) {
    return Number(String(application.application_date).slice(0, 4));
  }
  if (application.applicationDate) {
    return Number(String(application.applicationDate).slice(0, 4));
  }
  return Number.NaN;
}

function centsOf(value) {
  const cents = Number(value);
  if (Number.isFinite(cents)) return cents;
  return 0;
}

function sumCents(rows) {
  return rows.reduce((sum, row) => sum + centsOf(row.amountCents), 0);
}

function ledgerRowsForYear(entries, year) {
  return entries.filter((entry) => entryYear(entry) === year);
}

function eurTables(entries) {
  const row = (entry) => ({
    date: ledgerDateLabel(entry.bookedOn),
    purpose: ledgerPurposeLabel(entry.purpose),
    amount: ledgerAmountLabel(entry.amountCents),
    amountCents: centsOf(entry.amountCents),
    kind: entry.kind === 'income' ? 'income' : 'expense',
    accountNumber: String(entry.accountNumber || ''),
  });
  const income = sortLedgerEntries(
    entries.filter((entry) => entry.kind === 'income'),
    'date',
    'asc'
  ).map(row);
  const expenses = sortLedgerEntries(
    entries.filter((entry) => entry.kind === 'expense'),
    'date',
    'asc'
  ).map(row);
  const incomeCents = sumCents(income);
  const expenseCents = sumCents(expenses);
  return {
    income,
    expenses,
    incomeCents,
    expenseCents,
    surplusCents: incomeCents - expenseCents,
  };
}

/**
 * Approved Förderanträge for the given calendar years (application_date).
 * @param {number[]} years
 */
export async function listApprovedApplicationsInYears(years) {
  const list = (years ?? []).filter((year) => Number.isInteger(year));
  if (list.length === 0) return [];
  const { rows } = await query(
    `SELECT a.id,
            a.application_date::text AS application_date,
            a.applicant,
            a.purpose,
            a.amount_cents,
            (vr.application_id IS NOT NULL) AS sealed,
            vr.approved AS sealed_approved,
            w.writers,
            (SELECT COUNT(*)::int
               FROM votes v
               JOIN users u ON u.id = v.user_id
              WHERE v.application_id = a.id
                AND v.decision = 'yes'
                AND u.can_write) AS yes_count
     FROM applications a
     CROSS JOIN (SELECT COUNT(*)::int AS writers FROM users WHERE can_write) w
     LEFT JOIN vote_records vr ON vr.application_id = a.id
     WHERE EXTRACT(YEAR FROM a.application_date) = ANY($1::int[])
     ORDER BY a.application_date ASC, a.id ASC`,
    [list]
  );
  return rows
    .filter((row) => {
      if (row.sealed) return row.sealed_approved === true;
      return isApproved(Number(row.yes_count), Number(row.writers));
    })
    .map((row) => ({
      id: row.id,
      application_date: String(row.application_date).slice(0, 10),
      applicant: String(row.applicant || '').trim(),
      purpose: String(row.purpose || '').trim(),
      amountCents: centsOf(row.amount_cents),
    }));
}

function taetigkeitLines(applications, year) {
  const listed = applications.filter((app) => applicationYear(app) === year);
  if (listed.length === 0) {
    return [
      `Für ${year} sind in der Anwendung keine genehmigten Förderanträge hinterlegt.`,
      'Ein ausführlicher Tätigkeitsbericht muss ggf. ergänzt werden (weitere Vereinsarbeit außerhalb der Förderanträge).',
    ];
  }
  const lines = [
    `Im Kalenderjahr ${year} hat der Vorstand Förderungen beschlossen, die dem satzungsmäßigen Zweck der Förderung von Schule und Bildung am Gymnasium Heidberg dienen (§ 52 Abs. 2 Nr. 7 AO — Förderung der Erziehung, Volks- und Berufsbildung).`,
    'Die folgenden genehmigten Förderanträge belegen die tatsächliche Mittelverwendung im ideellen Bereich:',
  ];
  for (const app of listed) {
    const date = ledgerDateLabel(app.application_date);
    const amount = `${formatEuro(app.amountCents)} EUR`;
    const who = app.applicant ? `; Antrag: ${app.applicant}` : '';
    lines.push(`• ${date}: ${app.purpose || 'Förderung'} (${amount}${who})`);
  }
  return lines;
}

function gapsForYear({ year, eur, applications, balances }) {
  const gaps = [];
  if (eur.income.length === 0 && eur.expenses.length === 0) {
    gaps.push(`Keine importierten Kontobuchungen für ${year}.`);
  }
  const approved = applications.filter((app) => applicationYear(app) === year);
  if (approved.length === 0) {
    gaps.push(
      `Keine genehmigten Förderanträge für ${year} in der App — der Tätigkeitsbericht ist unvollständig für die FA-Prüfung.`
    );
  }
  const hasBalance =
    Number.isFinite(Number(balances.currentCents)) ||
    Number.isFinite(Number(balances.termingeld6Cents)) ||
    Number.isFinite(Number(balances.termingeld3Cents));
  if (!hasBalance) {
    gaps.push(
      'Keine Kontostände aus importierten Auszügen vorhanden — Vermögensübersicht nur eingeschränkt möglich.'
    );
  }
  gaps.push(
    'Keine Aufteilung der Buchungen nach steuerlichen Sphären (Ideeller Bereich, Vermögensverwaltung, Zweckbetrieb, wirtschaftlicher Geschäftsbetrieb) in der App.'
  );
  gaps.push(
    'Keine dokumentierten Rücklagenbeschlüsse (§ 62 AO) in der App — Entwicklung freier/zweckgebundener Rücklagen muss ggf. gesondert erläutert werden.'
  );
  gaps.push(
    'Satzung und Protokolle der Mitgliederversammlung werden nicht aus der App erzeugt — bitte selbst beifügen.'
  );
  return gaps;
}

/**
 * Build structured Freistellung-prep report for selected years.
 */
export function buildFinanzamtBerichtModel({
  years = [],
  entries = [],
  applications = [],
  balances = {},
} = {}) {
  const selected = [...years].filter((year) => Number.isInteger(year));
  const yearSections = selected.map((year) => {
    const yearEntries = ledgerRowsForYear(entries, year);
    const eur = eurTables(yearEntries);
    const apps = applications.filter((app) => applicationYear(app) === year);
    return {
      year,
      chapters: {
        jahresabschluss: {
          title: `Jahresabschluss / Einnahmen-Überschuss-Rechnung ${year}`,
          legal:
            'Überschussermittlung für die Körperschaftsteuererklärung / Anlage Gem; Prüfung der tatsächlichen Geschäftsführung nach §§ 51, 55, 63 AO; Steuerbefreiung nach § 5 Abs. 1 Nr. 9 KStG und § 3 Nr. 6 GewStG.',
          incomeCents: eur.incomeCents,
          expenseCents: eur.expenseCents,
          surplusCents: eur.surplusCents,
          incomeLabel: `${formatEuro(eur.incomeCents)} EUR`,
          expenseLabel: `${formatEuro(eur.expenseCents)} EUR`,
          surplusLabel: `${formatEuro(eur.surplusCents)} EUR`,
          income: eur.income,
          expenses: eur.expenses,
          note:
            'Die Aufstellung folgt den importierten Kontoauszugsbuchungen (EÜR-ähnlich). Eine formelle Sphärentrennung liegt in der App nicht vor; Zinserträge aus Termingeld können der Vermögensverwaltung zuzuordnen sein.',
        },
        taetigkeitsbericht: {
          title: `Tätigkeitsbericht ${year}`,
          legal:
            'Nachweis der tatsächlichen Geschäftsführung (§ 63 AO): ausschließliche und unmittelbare Verwirklichung der satzungsmäßigen gemeinnützigen Zwecke (§§ 51, 52, 55, 57 AO).',
          lines: taetigkeitLines(apps, year),
          applications: apps,
        },
        vermoegen: {
          title: `Vermögen / Mittelverwendung ${year}`,
          legal:
            'Vermögensübersicht und Mittelverwendungsgrundsatz (§ 55 Abs. 1 Nr. 5 AO); Bildung und Verwendung von Rücklagen (§ 62 AO) — soweit aus Kontodaten ableitbar.',
          summaries: ledgerSummaryLines(balances),
          accounts: [
            ...new Set(yearEntries.map((entry) => String(entry.accountNumber || ''))),
          ]
            .filter(Boolean)
            .sort((left, right) => left.localeCompare(right, 'de', { numeric: true }))
            .map((accountNumber) => ({
              accountNumber,
              label: ledgerAccountLabel(accountNumber),
            })),
          note:
            'Kontostände stammen aus dem zuletzt importierten Auszug (nicht zwingend Stichtag 31.12.). Formelle Rücklagen und Anlagenverzeichnis sind in der App nicht geführt.',
        },
      },
      gaps: gapsForYear({ year, eur, applications: apps, balances }),
    };
  });

  const globalGaps = [
    'Dieser Bericht ist eine Vorbereitungshilfe für die Freistellung / Anlage Gem beim Finanzamt Hamburg-Nord. Er ersetzt keine Steuerberatung.',
    'Bitte Satzung (ggf. aktuelle Fassung) und Protokolle der Mitgliederversammlungen selbst beifügen — sie werden hier bewusst nicht erzeugt.',
  ];
  if (selected.length === 0) {
    globalGaps.unshift('Keine Jahre mit importierten Kontobuchungen ausgewählt.');
  }

  return {
    clubName: clubLegalName,
    generatedOn: new Intl.DateTimeFormat('de-DE', {
      timeZone: 'Europe/Berlin',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date()),
    years: selected,
    intro: [
      `${clubLegalName} — Unterlagen zur Vorbereitung der Freistellung / Gemeinnützigkeitsprüfung.`,
      'Rechtsgrundlagen (Auswahl): §§ 51–68 AO (steuerbegünstigte Zwecke und tatsächliche Geschäftsführung), § 5 Abs. 1 Nr. 9 KStG, § 3 Nr. 6 GewStG.',
      'Aus den vorliegenden Buchungen und genehmigten Förderanträgen ergibt sich kein Anhaltspunkt für eine Verwendung von Mitteln zu satzungsfremden oder privaten Zwecken. Mitgliedsbeiträge und Förderungen dienen der schulbezogenen Bildungsförderung.',
      'Nicht enthalten (vom Vorstand gesondert beizufügen): Satzung, Protokolle der Mitgliederversammlung.',
    ],
    yearSections,
    globalGaps,
    derivedChapters: finanzamtDerivedChapters,
    externalChapters: finanzamtExternalChapters,
  };
}
