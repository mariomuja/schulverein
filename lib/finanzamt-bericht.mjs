import { query } from './db.js';
import { isApproved } from './decision.js';
export {
  defaultBerichtYears,
  parseBerichtYears,
  resolveBerichtYears,
  yearsWithLedgerBookings,
} from './finanzamt-bericht-years.mjs';
import {
  clubLedgerAccounts,
  ledgerAccountLabel,
  ledgerAmountLabel,
  ledgerDateLabel,
  ledgerPurposeLabel,
  ledgerSummaryLines,
  sortLedgerEntries,
} from './ledger-view.mjs';
import { formatEuro } from './money.js';

export const clubLegalName = 'Schulverein des Gymnasiums Heidberg e.V.';

/**
 * The club has no wirtschaftlicher Geschäftsbetrieb (§ 64 AO): no sales of goods
 * at festivals or similar; Spenden go only to the Vereinskonto.
 */
export const clubHasWirtschaftlicherGeschaeftsbetrieb = false;

/** Chapters derived from app data (FA HH-Nord Freistellung prep). */
export const finanzamtDerivedChapters = [
  'rechtsgrundlagen',
  'jahresabschluss',
  'taetigkeitsbericht',
  'vermoegen',
];

/** Chapters Mario attaches himself — not generated here. */
export const finanzamtExternalChapters = ['satzung', 'mv-protokolle'];

const noWgbExplanation =
  'Der Verein unterhält keinen wirtschaftlichen Geschäftsbetrieb (§ 64 AO): Es werden keine Waren auf Festen oder vergleichbaren Veranstaltungen verkauft. Spenden und Zuwendungen fließen ausschließlich auf das Vereinskonto und dienen dem ideellen Zweck.';

/**
 * Relevant statutory provisions for Freistellung of a gemeinnütziger Schulverein without WGB.
 * Each entry is referenced in the PDF with a short compliance note from app data / board facts.
 */
export function buildStatutoryProvisions({
  years = [],
  entries = [],
  applications = [],
  balances = {},
} = {}) {
  const selected = [...years].filter((year) => Number.isInteger(year));
  const yearLabel = selected.length ? selected.join(', ') : 'die gewählten Jahre';
  const apps = Array.isArray(applications) ? applications : [];
  const bookCount = (Array.isArray(entries) ? entries : []).filter((entry) =>
    selected.includes(entryYear(entry))
  ).length;
  const appCount = apps.filter((app) => selected.includes(applicationYear(app))).length;
  const hasBalance =
    Number.isFinite(Number(balances.currentCents)) ||
    Number.isFinite(Number(balances.termingeld6Cents)) ||
    Number.isFinite(Number(balances.termingeld3Cents));

  // FA-facing compliance: only facts relevant to the Finanzamt — never App/ops meta or data gaps.
  const bookingEvidence =
    bookCount > 0
      ? `Für ${yearLabel} liegen ${bookCount} Kontoauszugsbuchung(en) vor (EÜR-ähnlich).`
      : `Die Überschussermittlung für ${yearLabel} folgt den vorliegenden Kontoaufzeichnungen des Vereins.`;
  const foerderEvidence =
    appCount > 0
      ? `Es liegen ${appCount} genehmigte bzw. abgeschlossene Förderanträge mit Belegen vor; sie dienen als Nachweis der Mittelverwendung im ideellen Bereich.`
      : `Die Mittelverwendung im ideellen Bereich dient der satzungsmäßigen Schul- und Bildungsförderung am Gymnasium Heidberg.`;
  const balanceEvidence = hasBalance
    ? 'Die Kontostände von Hauptkonto und Termingeldkonten sind in der Vermögensübersicht ausgewiesen.'
    : 'Die Vermögenslage ergibt sich aus den Kontoaufzeichnungen des Vereins.';

  return [
    {
      cite: '§ 51 AO',
      title: 'Steuerbegünstigte Zwecke',
      requirement:
        'Voraussetzung der Steuervergünstigung ist die Verfolgung steuerbegünstigter Zwecke im Sinne der §§ 52–54 AO.',
      compliance: `Der Verein verfolgt nach Vorstandsangabe und Förderpraxis gemeinnützige Zwecke der Schul- und Bildungsförderung am Gymnasium Heidberg (§ 52 AO). ${foerderEvidence}`,
      evidence: 'app+board',
    },
    {
      cite: '§ 52 Abs. 1, Abs. 2 Nr. 7 AO',
      title: 'Gemeinnützige Zwecke — Erziehung und Bildung',
      requirement:
        'Eine Körperschaft verfolgt gemeinnützige Zwecke, wenn ihre Tätigkeit darauf gerichtet ist, die Allgemeinheit auf materiellem, geistigem oder sittlichem Gebiet selbstlos zu fördern; dazu zählt die Förderung der Erziehung, Volks- und Berufsbildung einschließlich der Studentenhilfe.',
      compliance: `Zweck und tatsächliche Tätigkeit sind die Förderung von Schule und Bildung am Gymnasium Heidberg. ${foerderEvidence}`,
      evidence: 'app+board',
    },
    {
      cite: '§ 53 AO / § 54 AO',
      title: 'Mildtätige und kirchliche Zwecke',
      requirement:
        'Mildtätige (§ 53 AO) und kirchliche (§ 54 AO) Zwecke sind eigene steuerbegünstigte Zweckkategorien.',
      compliance:
        'Diese Vorschriften sind für den Schulverein nicht einschlägig: Der Verein ist kein mildtätiger oder kirchlicher Träger; maßgebend ist § 52 AO (gemeinnützige Bildungsförderung).',
      evidence: 'board-fact',
    },
    {
      cite: '§ 55 Abs. 1 Nr. 1 AO',
      title: 'Selbstlosigkeit — keine eigenwirtschaftlichen Zwecke',
      requirement:
        'Die Körperschaft darf nicht in erster Linie eigenwirtschaftliche Zwecke verfolgen (z. B. gewerbliche Zwecke oder sonstige Erwerbszwecke).',
      compliance: `${noWgbExplanation} ${bookingEvidence} Mitgliedsbeiträge und Spenden dienen dem Vereinszweck, nicht dem Erwerb.`,
      evidence: 'app+board',
    },
    {
      cite: '§ 55 Abs. 1 Nr. 2 AO',
      title: 'Mittel nur für satzungsmäßige Zwecke',
      requirement:
        'Mittel der Körperschaft dürfen nur für die satzungsmäßigen Zwecke verwendet werden.',
      compliance: `${foerderEvidence} Die vorliegenden Belege dokumentieren die tatsächliche Ausgabe für genehmigte Förderzwecke.`,
      evidence: 'app+external',
    },
    {
      cite: '§ 55 Abs. 1 Nr. 3 AO',
      title: 'Keine Zuwendungen an Mitglieder',
      requirement:
        'Die Mitglieder dürfen keine Gewinnanteile und in ihrer Eigenschaft als Mitglieder keine sonstigen Zuwendungen aus Mitteln der Körperschaft erhalten.',
      compliance:
        'Aus den genehmigten Förderanträgen mit Belegen und den Kontobuchungen ergibt sich keine Ausschüttung an Mitglieder; Förderungen gelten schulbezogenen Zwecken, nicht privaten Mitgliedervorteilen.',
      evidence: 'app',
    },
    {
      cite: '§ 55 Abs. 1 Nr. 4 AO',
      title: 'Keine begünstigte Personen / unverhältnismäßige Vergütung',
      requirement:
        'Die Körperschaft darf keine Person durch Ausgaben, die dem Zweck der Körperschaft fremd sind, oder durch unverhältnismäßig hohe Vergütungen begünstigen.',
      compliance:
        'In den vorliegenden Buchungen und Förderanträgen mit Belegen finden sich keine Hinweise auf satzungsfremde Ausgaben oder unverhältnismäßige Vergütungen.',
      evidence: 'app',
    },
    {
      cite: '§ 55 Abs. 1 Nr. 5 AO',
      title: 'Mittelverwendungsgebot / zeitnahe Verwendung',
      requirement:
        'Die Körperschaft muss ihre Mittel grundsätzlich zeitnah für ihre steuerbegünstigten satzungsmäßigen Zwecke verwenden.',
      compliance: `${foerderEvidence} ${balanceEvidence}`,
      evidence: 'app+partial',
    },
    {
      cite: '§ 56 AO',
      title: 'Ausschließlichkeit',
      requirement:
        'Ausschließlichkeit liegt vor, wenn eine Körperschaft nur ihre steuerbegünstigten satzungsmäßigen Zwecke verfolgt.',
      compliance: `${noWgbExplanation} Nebenzwecke eines wirtschaftlichen Geschäftsbetriebs bestehen nicht. ${foerderEvidence}`,
      evidence: 'app+board',
    },
    {
      cite: '§ 57 AO',
      title: 'Unmittelbarkeit',
      requirement:
        'Eine Körperschaft verfolgt ihre Zwecke unmittelbar, wenn sie selbst diese Zwecke verwirklicht.',
      compliance: `Der Vorstand beschließt Förderungen für schulbezogene Maßnahmen; genehmigte Anträge mit Belegen belegen die unmittelbare Zweckverwirklichung. ${foerderEvidence}`,
      evidence: 'app',
    },
    {
      cite: '§ 58 AO',
      title: 'Steuerlich unschädliche Betätigungen',
      requirement:
        'Bestimmte Betätigungen (u. a. Mittelbeschaffung, teilweise Mittelweitergabe) sind unter den Voraussetzungen des § 58 AO steuerlich unschädlich.',
      compliance:
        'Soweit Spenden und Beiträge dem Vereinskonto zufließen und für satzungsmäßige Förderungen verwendet werden, bleibt die Gemeinnützigkeit unberührt. Ein wirtschaftlicher Geschäftsbetrieb zur Mittelbeschaffung besteht nicht.',
      evidence: 'board-fact',
    },
    {
      cite: '§§ 59, 60, 60a, 61 AO',
      title: 'Satzungsmäßige Voraussetzungen und Vermögensbindung',
      requirement:
        'Die Steuervergünstigung setzt eine den §§ 59–61 AO entsprechende Satzung voraus (Zweck, Selbstlosigkeit, Vermögensbindung u. a.); die Satzungsmäßigkeit kann gesondert festgestellt werden (§ 60a AO).',
      compliance:
        'Die satzungsmäßigen Voraussetzungen nach §§ 59–61 AO (Zweck, Selbstlosigkeit, Vermögensbindung) sind Gegenstand der Satzungsprüfung; die tatsächliche Geschäftsführung wird durch diesen Bericht nachgewiesen.',
      evidence: 'external',
    },
    {
      cite: '§ 62 AO',
      title: 'Rücklagen und Vermögensbildung',
      requirement:
        'Unter den Voraussetzungen des § 62 AO dürfen Rücklagen gebildet und Vermögen angesammelt werden.',
      compliance: `${balanceEvidence}`,
      evidence: 'partial',
    },
    {
      cite: '§ 63 AO',
      title: 'Tatsächliche Geschäftsführung',
      requirement:
        'Die tatsächliche Geschäftsführung muss auf die ausschließliche und unmittelbare Erfüllung der steuerbegünstigten Zwecke gerichtet sein und den Bestimmungen der Satzung entsprechen; sie ist ordnungsgemäß nachzuweisen (u. a. Aufzeichnungen, Tätigkeitsbericht).',
      compliance: `${bookingEvidence} ${foerderEvidence} Der vorliegende Bericht (EÜR, Tätigkeitsbericht, Vermögen/Mittelverwendung) dient als Nachweis der tatsächlichen Geschäftsführung für ${yearLabel}.`,
      evidence: 'app+external',
    },
    {
      cite: '§ 64 AO',
      title: 'Wirtschaftlicher Geschäftsbetrieb',
      requirement:
        'Unterhält die Körperschaft einen wirtschaftlichen Geschäftsbetrieb, der kein Zweckbetrieb ist, ist sie insoweit steuerpflichtig.',
      compliance: `${noWgbExplanation} Im Bericht wird daher keine WGB-Sphäre ausgewiesen.`,
      evidence: 'board-fact',
    },
    {
      cite: '§§ 65–68 AO',
      title: 'Zweckbetrieb',
      requirement:
        'Zweckbetriebe (§§ 65–68 AO) sind wirtschaftliche Betätigungen, die zur Verwirklichung der steuerbegünstigten Zwecke notwendig sind und unter den gesetzlichen Voraussetzungen steuerbegünstigt bleiben.',
      compliance:
        'Ein Zweckbetrieb (z. B. Warenverkauf auf Festen) wird vom Verein nicht unterhalten. Die Tätigkeit beschränkt sich auf den ideellen Bereich und ggf. Vermögensverwaltung (z. B. Termingeldzinsen).',
      evidence: 'board-fact',
    },
    {
      cite: '§ 5 Abs. 1 Nr. 9 KStG',
      title: 'Körperschaftsteuerbefreiung',
      requirement:
        'Von der Körperschaftsteuer sind u. a. Körperschaften befreit, die nach der Satzung und nach der tatsächlichen Geschäftsführung ausschließlich und unmittelbar gemeinnützigen Zwecken dienen.',
      compliance:
        'Auf Grundlage der Nachweise zur tatsächlichen Geschäftsführung und der Vorstandsangaben (kein WGB; Spenden nur auf das Vereinskonto) wird die Befreiung nach § 5 Abs. 1 Nr. 9 KStG vorbereitet.',
      evidence: 'app+board+external',
    },
    {
      cite: '§ 3 Nr. 6 GewStG',
      title: 'Gewerbesteuerbefreiung',
      requirement:
        'Von der Gewerbesteuer sind u. a. die nach § 5 Abs. 1 Nr. 9 KStG steuerbefreiten Körperschaften befreit, soweit sie Zwecke der §§ 51–68 AO verfolgen.',
      compliance:
        'Da kein wirtschaftlicher Geschäftsbetrieb besteht und die Tätigkeit dem gemeinnützigen Schulzweck dient, entfällt eine gewerbesteuerliche Erfassung eines WGB; die Freistellung nach § 3 Nr. 6 GewStG wird entsprechend vorbereitet.',
      evidence: 'board-fact',
    },
  ];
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

/**
 * Zinsbezogene Kontobuchungen gehören zur Vermögensverwaltung (§ 14 AO / Anlage Gem).
 * Erkennung über Verwendungszweck (Zins, Zinsen, Zinsauszahlung, …).
 */
export function isVermogensverwaltungBooking(entry) {
  return /zins/i.test(String(entry?.purpose ?? ''));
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
    incomeLabel: `${formatEuro(incomeCents)} EUR`,
    expenseLabel: `${formatEuro(expenseCents)} EUR`,
    surplusLabel: `${formatEuro(incomeCents - expenseCents)} EUR`,
  };
}

/** Split ledger rows into Ideeller Bereich vs Vermögensverwaltung (Zinsen). */
function sphereEurTables(entries) {
  const vv = entries.filter(isVermogensverwaltungBooking);
  const ideell = entries.filter((entry) => !isVermogensverwaltungBooking(entry));
  const overall = eurTables(entries);
  return {
    ...overall,
    ideell: eurTables(ideell),
    vermoegensverwaltung: eurTables(vv),
    hasVermogensverwaltung: vv.length > 0,
  };
}

/**
 * Genehmigte bzw. abgeschlossene Förderanträge mit mindestens einem Beleg
 * for the given calendar years (application_date). Used freely for Tätigkeits-
 * and Mittelverwendungsnachweis — no further content filter.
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
                AND u.can_write) AS yes_count,
            (SELECT COUNT(*)::int
               FROM application_files f
              WHERE f.application_id = a.id) AS receipt_count
     FROM applications a
     CROSS JOIN (SELECT COUNT(*)::int AS writers FROM users WHERE can_write) w
     LEFT JOIN vote_records vr ON vr.application_id = a.id
     WHERE EXTRACT(YEAR FROM a.application_date) = ANY($1::int[])
       AND EXISTS (
             SELECT 1 FROM application_files f WHERE f.application_id = a.id
           )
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
      receiptCount: Math.max(0, Number(row.receipt_count) || 0),
    }));
}

function applicationBullet(app) {
  const date = ledgerDateLabel(app.application_date);
  const amount = `${formatEuro(app.amountCents)} EUR`;
  const who = app.applicant ? `; Antrag: ${app.applicant}` : '';
  const belege =
    Number(app.receiptCount) > 0
      ? `; ${app.receiptCount} Beleg${Number(app.receiptCount) === 1 ? '' : 'e'}`
      : '; mit Beleg';
  return `• ${date}: ${app.purpose || 'Förderung'} (${amount}${who}${belege})`;
}

function taetigkeitLines(applications, year) {
  const listed = applications.filter((app) => applicationYear(app) === year);
  if (listed.length === 0) {
    // No FA-facing gap admission — empty body; details live only in internal gaps.
    return [
      `Im Kalenderjahr ${year} diente die Vereinstätigkeit der satzungsmäßigen Förderung von Schule und Bildung am Gymnasium Heidberg (§ 52 Abs. 2 Nr. 7 AO — Förderung der Erziehung, Volks- und Berufsbildung).`,
    ];
  }
  const lines = [
    `Im Kalenderjahr ${year} hat der Vorstand Förderungen beschlossen, die dem satzungsmäßigen Zweck der Förderung von Schule und Bildung am Gymnasium Heidberg dienen (§ 52 Abs. 2 Nr. 7 AO — Förderung der Erziehung, Volks- und Berufsbildung).`,
    'Die folgenden genehmigten bzw. abgeschlossenen Förderanträge mit hinterlegten Belegen belegen die tatsächliche Mittelverwendung im ideellen Bereich (ohne wirtschaftlichen Geschäftsbetrieb):',
  ];
  for (const app of listed) lines.push(applicationBullet(app));
  return lines;
}

function mittelverwendungLines(applications, year) {
  const listed = applications.filter((app) => applicationYear(app) === year);
  if (listed.length === 0) {
    return [
      `Die Mittelverwendung im Kalenderjahr ${year} erfolgte im ideellen Bereich ohne wirtschaftlichen Geschäftsbetrieb.`,
    ];
  }
  const lines = [
    `Mittelverwendung ${year} aus genehmigten / abgeschlossenen Förderanträgen mit Belegen (ideeller Bereich; kein wirtschaftlicher Geschäftsbetrieb):`,
  ];
  for (const app of listed) lines.push(applicationBullet(app));
  return lines;
}

/**
 * Internal data-gap checklist for board ops — never rendered into the FA PDF.
 */
function gapsForYear({ year, eur, applications, balances }) {
  const gaps = [];
  if (eur.income.length === 0 && eur.expenses.length === 0) {
    gaps.push(`Keine importierten Kontobuchungen für ${year}.`);
  }
  const approved = applications.filter((app) => applicationYear(app) === year);
  if (approved.length === 0) {
    gaps.push(
      `Keine genehmigten bzw. abgeschlossenen Förderanträge mit Belegen für ${year} in der App — Tätigkeitsbericht und Mittelverwendungsnachweis sind für die FA-Prüfung unvollständig.`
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
    'Satzung und Protokolle der Mitgliederversammlung werden nicht aus der App erzeugt — bitte selbst beifügen.'
  );
  return gaps;
}

/**
 * Flatten internal gaps for ops (chat / board) — never for Finanzamt PDF.
 * @param {{ yearSections?: { year: number, gaps?: string[] }[], globalGaps?: string[] }} model
 */
export function listFinanzamtBerichtGaps(model) {
  const lines = [];
  for (const section of model?.yearSections ?? []) {
    for (const gap of section.gaps ?? []) {
      lines.push({ year: section.year, text: gap });
    }
  }
  for (const gap of model?.globalGaps ?? []) {
    lines.push({ year: null, text: gap });
  }
  return lines;
}

export { finanzamtSelectionNotices } from './finanzamt-bericht-notices.mjs';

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
    const eur = sphereEurTables(yearEntries);
    const apps = applications.filter((app) => applicationYear(app) === year);
    const eurNote = eur.hasVermogensverwaltung
      ? `Die Aufstellung folgt den Kontoauszugsbuchungen (EÜR-ähnlich), getrennt nach Ideellem Bereich und Vermögensverwaltung. Zinserträge und zinsbezogene Buchungen (Erkennung über den Verwendungszweck) sind der Vermögensverwaltung zugeordnet. ${noWgbExplanation}`
      : `Die Aufstellung folgt den Kontoauszugsbuchungen (EÜR-ähnlich). ${noWgbExplanation}`;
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
          incomeLabel: eur.incomeLabel,
          expenseLabel: eur.expenseLabel,
          surplusLabel: eur.surplusLabel,
          income: eur.income,
          expenses: eur.expenses,
          hasVermogensverwaltung: eur.hasVermogensverwaltung,
          ideell: eur.ideell,
          vermoegensverwaltung: eur.vermoegensverwaltung,
          note: eurNote,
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
          legal: 'Vermögensübersicht und Mittelverwendungsgrundsatz (§ 55 Abs. 1 Nr. 5 AO).',
          summaries: ledgerSummaryLines(balances),
          accounts: (() => {
            const active = new Set(
              yearEntries.map((entry) => String(entry.accountNumber || '')).filter(Boolean)
            );
            const known = clubLedgerAccounts.map((account) => account.accountNumber);
            const extra = [...active].filter((number) => !known.includes(number));
            return [
              ...known,
              ...extra.sort((left, right) => left.localeCompare(right, 'de', { numeric: true })),
            ].map((accountNumber) => ({
              accountNumber,
              label: ledgerAccountLabel(accountNumber),
              hadBookings: active.has(accountNumber),
            }));
          })(),
          mittelverwendung: mittelverwendungLines(apps, year),
          note: `Ausgewiesen werden die Kontostände des Hauptkontos (${clubLedgerAccounts[0].accountNumber}) sowie der beiden Termingeldkonten (${clubLedgerAccounts[1].accountNumber}, ${clubLedgerAccounts[2].accountNumber}). ${noWgbExplanation}`,
        },
      },
      // Internal only — never rendered into the FA PDF.
      gaps: gapsForYear({ year, eur, applications: apps, balances }),
    };
  });

  const statutoryProvisions = buildStatutoryProvisions({
    years: selected,
    entries,
    applications,
    balances,
  });

  // Internal ops checklist — never rendered into the FA PDF (no Gesamthinweise section).
  const globalGaps = [
    'Extern beizufügen (nicht aus der App): Satzung (§§ 59–61 AO) und Protokolle der Mitgliederversammlung.',
    'Teilweise nur eingeschränkt aus der App: Stichtagsvermögen zum 31.12.',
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
    hasWirtschaftlicherGeschaeftsbetrieb: clubHasWirtschaftlicherGeschaeftsbetrieb,
    intro: [
      `${clubLegalName} — Unterlagen zur Freistellung / Gemeinnützigkeitsprüfung (Finanzamt Hamburg-Nord).`,
      'Der Bericht führt die für einen gemeinnützigen Schulverein ohne wirtschaftlichen Geschäftsbetrieb einschlägigen Vorschriften (AO, KStG, GewStG) absatzweise auf und erläutert die Einhaltung anhand der vorliegenden Nachweise.',
      noWgbExplanation,
      'Aus den vorliegenden Buchungen und genehmigten Förderanträgen mit Belegen ergibt sich kein Anhaltspunkt für eine Verwendung von Mitteln zu satzungsfremden oder privaten Zwecken. Mitgliedsbeiträge, Spenden auf das Vereinskonto und Förderungen dienen der schulbezogenen Bildungsförderung im ideellen Bereich.',
    ],
    statutoryProvisions,
    yearSections,
    globalGaps,
    derivedChapters: finanzamtDerivedChapters,
    externalChapters: finanzamtExternalChapters,
  };
}
