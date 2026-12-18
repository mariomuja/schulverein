import { formatEuro } from './money.js';
import { clubLedgerAccounts, isInternalAccountShift, ledgerAccountLabel } from './ledger-view.mjs';

const clubName = 'Schulverein des Gymnasiums Heidberg e.V.';
const interestPattern = /zins/i;
const transferPattern = /übertrag|uebertrag|umbuchung|sparkonto|auflösung|aufloesung/i;

function euro(cents) {
  return `${formatEuro(cents)} EUR`;
}

function asYear(value) {
  const year = Number(value);
  if (!Number.isInteger(year) || year < 1990 || year > 2100) return null;
  return year;
}

function entryYear(entry) {
  return asYear(String(entry?.bookedOn ?? '').slice(0, 4));
}

function centsOf(entry) {
  const cents = Number(entry.amountCents);
  return Number.isFinite(cents) ? cents : 0;
}

/** Zinsen aus Kapitalvermögen sind Vermögensverwaltung, § 14 Satz 3 AO. */
export function isKstInterestIncome(entry) {
  return entry?.kind === 'income' && interestPattern.test(String(entry?.purpose ?? ''));
}

/**
 * Umbuchungen und Neuanlagen zwischen den eigenen Konten sind keine Einnahme und keine Ausgabe.
 * Zinsbuchungen bleiben Einnahmen, auch wenn der Zweck eine Kontonummer nennt.
 */
export function isKstAccountTransfer(entry) {
  const purpose = String(entry?.purpose ?? '');
  if (interestPattern.test(purpose)) return false;
  if (isInternalAccountShift(purpose) || transferPattern.test(purpose)) return true;
  return clubLedgerAccounts.some((account) => purpose.includes(account.accountNumber));
}

export function isKstReceipt(entry) {
  return entry?.kind === 'income' && !isKstAccountTransfer(entry);
}

function rowsOf(entries) {
  return Array.isArray(entries) ? entries : [];
}

function sum(rows) {
  return rows.reduce((total, entry) => total + centsOf(entry), 0);
}

export function kstYearLimitCents(year) {
  return year >= 2026 ? 5_000_000 : 4_500_000;
}

export function kstYearFigures(entries, year) {
  const rows = rowsOf(entries).filter((entry) => entryYear(entry) === year);
  const receipts = rows.filter(isKstReceipt);
  const interest = receipts.filter(isKstInterestIncome);
  const byAccount = new Map();
  for (const entry of interest) {
    const number = String(entry.accountNumber ?? '');
    byAccount.set(number, (byAccount.get(number) || 0) + centsOf(entry));
  }
  const interestByAccount = [...byAccount.entries()]
    .map(([accountNumber, cents]) => ({
      accountNumber,
      label: ledgerAccountLabel(accountNumber) || 'Ohne Kontonummer',
      cents,
    }))
    .sort((left, right) =>
      left.accountNumber.localeCompare(right.accountNumber, 'de', { numeric: true })
    );
  const receiptCents = sum(receipts);
  const interestCents = sum(interest);
  return {
    year,
    receiptCents,
    interestCents,
    otherCents: receiptCents - interestCents,
    interestByAccount,
    payoutCents: sum(
      rows.filter(
        (entry) => entry.kind === 'expense' && interestPattern.test(String(entry.purpose ?? ''))
      )
    ),
    businessCents: 0,
    limitCents: kstYearLimitCents(year),
  };
}

/** Einnahmen, Ausgaben und Überschuss eines Jahres, wie im Finanzamt-Bericht. */
export function ledgerYearResultLines(entries, year) {
  const wanted = asYear(year);
  if (wanted == null) return [];
  const counted = rowsOf(entries).filter(
    (entry) => entryYear(entry) === wanted && !isKstAccountTransfer(entry)
  );
  const incomeCents = sum(counted.filter((entry) => entry.kind === 'income'));
  const expenseCents = sum(counted.filter((entry) => entry.kind === 'expense'));
  return [
    `Einnahmen gesamt: ${euro(incomeCents)}`,
    `Ausgaben gesamt: ${euro(expenseCents)}`,
    `Überschuss / Fehlbetrag: ${euro(incomeCents - expenseCents)}`,
  ];
}

function interestSentence(figures) {
  if (figures.interestCents === 0) {
    return 'Darin sind keine Zinseinnahmen enthalten.';
  }
  const parts = figures.interestByAccount.map((row) => `${row.label} ${euro(row.cents)}`);
  return `Darin enthalten sind Zinsen aus der Vermögensverwaltung von ${euro(figures.interestCents)} (${parts.join('; ')}). Die Zinsen haben kein eigenes Feld.`;
}

function receiptField(slot) {
  const label = `Gesamteinnahmen ${slot.year}`;
  if (!slot.chosen) {
    return {
      id: `gem-${slot.zeile}`,
      form: 'Anlage Gem',
      zeile: slot.zeile,
      label,
      value: `${slot.year} ist nicht ausgewählt. Das Feld leer lassen.`,
    };
  }
  return {
    id: `gem-${slot.zeile}`,
    form: 'Anlage Gem',
    zeile: slot.zeile,
    label,
    value: `${euro(slot.figures.receiptCents)}. ${interestSentence(slot.figures)} Nicht in Zeile 10 eintragen.`,
  };
}

export function buildKstAnleitung(entries, years) {
  const unique = [
    ...new Set(
      rowsOf(years)
        .map(asYear)
        .filter((year) => year != null)
    ),
  ].sort((left, right) => right - left);
  const latest = unique[0] ?? null;
  const earliest = unique[unique.length - 1] ?? null;
  const slots = [0, 1, 2].map((offset) => {
    const year = latest == null ? null : latest - offset;
    const chosen = year != null && unique.includes(year);
    return {
      zeile: ['9', '9a', '9b'][offset],
      year,
      chosen,
      figures: chosen ? kstYearFigures(entries, year) : null,
    };
  });
  const older =
    latest == null
      ? []
      : unique
          .filter((year) => year < latest - 2)
          .map((year) => ({ year, figures: kstYearFigures(entries, year) }));
  const payoutCents = [...slots, ...older].reduce(
    (total, slot) => total + (slot.figures?.payoutCents || 0),
    0
  );
  const fields = [
    {
      id: 'kst-steuernummer',
      form: 'KSt 1',
      zeile: 'Startseite',
      label: 'Steuernummer',
      value:
        '17/443/04365. Zuerst das Land Hamburg wählen. Das Finanzamt wird aus der Steuernummer ermittelt.',
    },
    {
      id: 'kst-1',
      form: 'KSt 1',
      zeile: '1',
      label: 'Bezeichnung der Körperschaft',
      value: clubName,
    },
    {
      id: 'kst-2',
      form: 'KSt 1',
      zeile: '2',
      label: 'Straße und Hausnummer',
      value: 'Fritz-Schumacher-Allee, Hausnummer 200',
    },
    {
      id: 'kst-3',
      form: 'KSt 1',
      zeile: '3',
      label: 'Postleitzahl und Ort',
      value: '22417 Hamburg',
    },
    {
      id: 'kst-6',
      form: 'KSt 1',
      zeile: '6',
      label: 'Ort der Geschäftsleitung',
      value: 'Hamburg',
    },
    {
      id: 'kst-7',
      form: 'KSt 1',
      zeile: '7',
      label: 'Ort des Sitzes',
      value: 'Hamburg',
    },
    {
      id: 'kst-9',
      form: 'KSt 1',
      zeile: '9',
      label: 'Rechtsform',
      value: 'eingetragener Verein',
    },
    {
      id: 'kst-10',
      form: 'KSt 1',
      zeile: '10',
      label: 'Nummer der Steuerbefreiung nach § 5 Abs. 1 KStG',
      value: '9',
    },
    {
      id: 'kst-befreit',
      form: 'KSt 1',
      zeile: 'Angaben zur Steuerbefreiung',
      label: 'Umfang',
      value:
        '„Nr. 9 – gemeinnützige, mildtätige oder kirchliche Zwecke“ auswählen und „Die Körperschaft ist vollumfänglich von der Körperschaftsteuer befreit“ ankreuzen. Anlagen GK, ZVE und die Gewerbesteuererklärung nicht abgeben.',
    },
    {
      id: 'gem-1',
      form: 'Anlage Gem',
      zeile: '1',
      label: 'Prüfungszeitraum',
      value: latest == null ? 'Keine Jahre ausgewählt.' : `01.01.${earliest} bis 31.12.${latest}`,
    },
    {
      id: 'gem-2',
      form: 'Anlage Gem',
      zeile: '2',
      label: 'Kirchliche Zwecke',
      value: 'Nicht ankreuzen.',
    },
    {
      id: 'gem-3',
      form: 'Anlage Gem',
      zeile: '3',
      label: 'Mildtätige Zwecke',
      value: 'Nicht ankreuzen.',
    },
    {
      id: 'gem-4',
      form: 'Anlage Gem',
      zeile: '4',
      label: 'Gemeinnützige Zwecke',
      value: 'Förderung der Erziehung, Volks- und Berufsbildung (§ 52 Abs. 2 Nr. 7 AO)',
    },
    {
      id: 'gem-5',
      form: 'Anlage Gem',
      zeile: '5',
      label: 'Datum der zurzeit gültigen Satzung',
      value: 'Steht nicht in den Buchungen. Das Datum aus der Satzung eintragen.',
    },
    {
      id: 'gem-6',
      form: 'Anlage Gem',
      zeile: '6',
      label: 'Satzung liegt dem Finanzamt vor',
      value: 'Steht nicht in den Buchungen. Ja oder Nein nach den Unterlagen wählen.',
    },
    ...slots.filter((slot) => slot.year != null).map(receiptField),
    {
      id: 'gem-10',
      form: 'Anlage Gem',
      zeile: '10',
      label:
        'Einnahmen aus wirtschaftlichen Geschäftsbetrieben einschließlich Zweckbetrieben über der Grenze',
      value: `Nein. Diese Einnahmen betragen 0,00 EUR. Zinsen aus Termingeld zählen hier nicht mit. Die Grenze beträgt ${euro(kstYearLimitCents(latest ?? 2025))}.`,
    },
    {
      id: 'gem-74',
      form: 'Anlage Gem',
      zeile: '74',
      label: 'Unentgeltliche Zuwendungen außerhalb des Satzungszwecks',
      value:
        'Aus den Buchungen nicht ableitbar. Der Vorstand setzt Ja oder Nein. Die App trägt hier keinen Betrag ein.',
    },
  ];
  if (payoutCents > 0) {
    fields.push({
      id: 'zinsauszahlung',
      form: 'Anlage Gem',
      zeile: 'kein Feld',
      label: 'Zinsauszahlung auf das Hauptkonto',
      value: `${euro(payoutCents)} stehen als Ausgabe in den Buchungen. Das ist der Übertrag der Zinsen, kein eigenes Feld und keine Kürzung der Gesamteinnahmen.`,
    });
  }
  for (const row of older) {
    fields.push({
      id: `alt-${row.year}`,
      form: 'Anlage Gem',
      zeile: 'kein Feld',
      label: `Gesamteinnahmen ${row.year}`,
      value: `${euro(row.figures.receiptCents)}. ${interestSentence(row.figures)} Dieses Jahr liegt vor dem Dreijahresfenster der Zeilen 9, 9a und 9b.`,
    });
  }
  return {
    clubName,
    latest,
    earliest,
    fields,
    intro:
      'Formulare in ELSTER: Körperschaftsteuererklärung KSt 1 und Anlage Gem. Die Gesamteinnahmen der Zeile 9 enthalten Beiträge, Spenden, Zuschüsse und Zinsen aus der Vermögensverwaltung. Zinsen werden nicht getrennt eingetragen.',
  };
}
