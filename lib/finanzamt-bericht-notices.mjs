/**
 * Board-only yellow-dialog hints for selected Freistellung years.
 * Never rendered into the Finanzamt PDF.
 */

function entryYear(entry) {
  const raw = String(entry?.bookedOn ?? '').slice(0, 4);
  const year = Number(raw);
  return Number.isInteger(year) ? year : null;
}

function applicationYear(application) {
  const raw = String(application?.application_date ?? application?.applicationDate ?? '').slice(
    0,
    4
  );
  const year = Number(raw);
  return Number.isInteger(year) ? year : null;
}

function hasBalance(balances = {}) {
  return (
    Number.isFinite(Number(balances.currentCents)) ||
    Number.isFinite(Number(balances.termingeld6Cents)) ||
    Number.isFinite(Number(balances.termingeld3Cents))
  );
}

/**
 * @param {{ years?: number[], entries?: object[], applications?: object[], balances?: object }} input
 * @returns {string[]}
 */
export function finanzamtSelectionNotices({
  years = [],
  entries = [],
  applications = [],
  balances = {},
} = {}) {
  const selected = [...years].filter((year) => Number.isInteger(year));
  if (selected.length === 0) return [];
  const bookRows = Array.isArray(entries) ? entries : [];
  const apps = Array.isArray(applications) ? applications : [];
  const notices = [];

  for (const year of selected) {
    const yearEntries = bookRows.filter((entry) => entryYear(entry) === year);
    if (yearEntries.length === 0) {
      notices.push(`Keine importierten Kontobuchungen für ${year}.`);
    }
    const yearApps = apps.filter((app) => applicationYear(app) === year);
    if (yearApps.length === 0) {
      notices.push(
        `Für ${year} sind in der Anwendung keine genehmigten bzw. abgeschlossenen Förderanträge mit Belegen hinterlegt.`
      );
    }
  }

  if (!hasBalance(balances)) {
    notices.push(
      'Keine Kontostände aus importierten Auszügen vorhanden — Vermögensübersicht nur eingeschränkt möglich.'
    );
  }

  notices.push(
    'Buchungen sind in der App nicht nach Ideellem Bereich und Vermögensverwaltung getrennt; Zinserträge aus Termingeld können der Vermögensverwaltung zuzuordnen sein.'
  );
  notices.push(
    'Satzung und Protokolle der Mitgliederversammlung werden nicht aus der App erzeugt — bitte selbst beifügen.'
  );

  return notices;
}
