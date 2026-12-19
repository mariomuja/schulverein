import { query, withTransaction } from './db';
import { reportFailure } from './failure';
import { cleanIban, hideIbans } from './iban.mjs';
import { decryptMember } from './member-secret';
import { formatEuro, formatGermanDate, formatGermanDateTime } from './money';
import { appendLog } from './seal';

export { hideIbans };

const changeActions = [
  'antrag_angelegt',
  'antrag_entfernt',
  'antrag_geaendert',
  'beleg_hinzugefuegt',
  'beleg_entfernt',
  'protokoll_hinzugefuegt',
  'protokoll_entfernt',
  'beitritt',
  'mitglied_angelegt',
  'mitglied_geaendert',
  'mitglied_entfernt',
  'mitglied_wiederhergestellt',
];

const memberActions = new Set([
  'beitritt',
  'mitglied_angelegt',
  'mitglied_geaendert',
  'mitglied_entfernt',
  'mitglied_wiederhergestellt',
]);

const memberFields = [
  ['memberNumber', 'Mitgliedsnummer'],
  ['familyName', 'Nachname'],
  ['givenName', 'Vorname'],
  ['email', 'E-Mail'],
  ['contributionCents', 'Beitrag'],
  ['joinedOn', 'Eintrittsdatum'],
  ['bic', 'BIC'],
  ['bankName', 'Bank'],
  ['accountHolder', 'Kontoinhaber'],
];

const applicationFields = [
  ['applicationDate', 'Datum'],
  ['applicant', 'Antragsteller'],
  ['purpose', 'Zweck'],
  ['amountCents', 'Betrag'],
];

const emailAddress = /[^\s@<>"„“]+@[^\s@<>"„“]+\.[^\s@<>"„“.,;:]{2,}/g;

export function memberMarker(id) {
  const number = Number(id);
  return Number.isInteger(number) && number > 0 ? `«m:${number}»` : '';
}

export function hideEmails(value) {
  return String(value ?? '')
    .replace(/von „[^“]*@[^“]*“ auf „[^“]*“ geändert/g, 'geändert')
    .replace(/von „[^“]*“ auf „[^“]*@[^“]*“ geändert/g, 'geändert')
    .replace(/auf „[^“]*@[^“]*“ gesetzt/g, 'geändert')
    .replace(emailAddress, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.])/g, '$1')
    .trim();
}

export function visibleDetail(detail) {
  return hideEmails(hideIbans(String(detail ?? '').replace(/«m:\d+»/g, '')))
    .replace(/\s+([,.])/g, '$1')
    .trim();
}

export function memberName(data) {
  const given = hideEmails(hideIbans(String(data?.givenName ?? '').trim()));
  const family = hideEmails(hideIbans(String(data?.familyName ?? '').trim()));
  const holder = hideEmails(hideIbans(String(data?.accountHolder ?? '').trim()));
  return [given, family].filter(Boolean).join(' ') || holder;
}

function shownMemberValue(key, value) {
  if (value == null || value === '') return '';
  if (key === 'contributionCents') return `${formatEuro(Number(value))} €`;
  if (key === 'joinedOn') return formatGermanDate(value);
  return hideEmails(hideIbans(String(value).trim()));
}

function valueChange(label, before, after) {
  const left = before ?? '';
  const right = after ?? '';
  if (left === right) return '';
  if (!left && !right) return `${label} geändert`;
  if (!left) return `${label} auf „${right}“ gesetzt`;
  return `${label} von „${left}“ auf „${right || 'leer'}“ geändert`;
}

function describedChange(prefix, label, rawLeft, rawRight, shownLeft, shownRight) {
  if (rawLeft === rawRight) return '';
  const change = valueChange(label, shownLeft, shownRight) || `${label} geändert`;
  return hideEmails(hideIbans(`${prefix}${change}.`));
}

export function memberFieldChanges(before, after) {
  const name = memberName(after) || memberName(before) || 'Mitglied';
  const lines = [];
  for (const [key, label] of memberFields) {
    const rawLeft = String(before?.[key] ?? '').trim();
    const rawRight = String(after?.[key] ?? '').trim();
    const line = describedChange(
      `${name}: `,
      label,
      rawLeft,
      rawRight,
      shownMemberValue(key, before?.[key]),
      shownMemberValue(key, after?.[key])
    );
    if (line) lines.push(line);
  }
  if (cleanIban(before?.iban) !== cleanIban(after?.iban)) {
    lines.push(`${name}: IBAN geändert.`);
  }
  return lines.map((line) => hideEmails(hideIbans(line)));
}

export function memberCreatedText(data) {
  const name = memberName(data);
  return name ? `Neues Mitglied: ${name}.` : 'Neues Mitglied angelegt.';
}

export const legacyMailConfirmation =
  'Mitgliedschaft und Lastschriftmandat über den Beitrittslink bestätigt.';

export function mailConfirmationText(name) {
  const cleaned = hideIbans(String(name ?? '').trim());
  return cleaned
    ? `${cleaned} hat die Mitgliedschaft und das Lastschriftmandat per E-Mail bestätigt.`
    : 'Die Mitgliedschaft und das Lastschriftmandat wurden per E-Mail bestätigt.';
}

export function membershipConfirmedText(data) {
  return mailConfirmationText(memberName(data));
}

export function memberAtConfirmation(occurredAt, people) {
  const target = new Date(occurredAt).getTime();
  if (!Number.isFinite(target)) return '';
  let best = null;
  for (const person of people ?? []) {
    for (const stamp of [person.confirmedAt, person.createdAt]) {
      const time = new Date(stamp).getTime();
      if (!Number.isFinite(time)) continue;
      const delta = Math.abs(time - target);
      if (delta > 120000) continue;
      if (!best || delta < best.delta) best = { delta, name: person.name };
    }
  }
  return best?.name || '';
}

export function memberDeletedText(data) {
  const name = memberName(data);
  return name ? `Mitglied ${name} gelöscht.` : 'Mitglied gelöscht.';
}

export function applicationCreatedText(application) {
  const applicant =
    hideEmails(hideIbans(String(application.applicant ?? '').trim())) || 'unbekannt';
  const purpose = hideEmails(hideIbans(String(application.purpose ?? '').trim()));
  const date = formatGermanDate(application.applicationDate || application.application_date);
  const cents = application.amountCents ?? application.amount_cents;
  const amount = formatEuro(Number(cents));
  return `Neuer Förderantrag von ${applicant}${date ? ` vom ${date}` : ''} über ${amount} €${purpose ? ` für ${purpose}` : ''}.`;
}

export function applicationFieldChanges(before, after) {
  const lines = [];
  for (const [key, label] of applicationFields) {
    const rawLeft = String(before?.[key] ?? '').trim();
    const rawRight = String(after?.[key] ?? '').trim();
    if (rawLeft === rawRight) continue;
    lines.push(`${label} in Förderantrag geändert.`);
  }
  return lines;
}

export function applicationRemovedText(application) {
  const applicant = hideEmails(hideIbans(String(application?.applicant ?? '').trim()));
  return applicant
    ? `Förderantrag von ${applicant} entfernt.`
    : 'Förderantrag ohne Stimmen entfernt.';
}

function prettify(action, detail) {
  const match = String(detail ?? '').match(/^(\d{4}-\d{2}-\d{2}), (.*), (\d+) Cent\.$/);
  if (!match) return detail;
  const text = applicationCreatedText({
    applicationDate: match[1],
    applicant: match[2],
    purpose: '',
    amountCents: Number(match[3]),
  });
  if (action === 'antrag_geaendert')
    return text.replace('Neuer Förderantrag', 'Förderantrag geändert');
  return text;
}

function applicationFieldLabel(detail) {
  const named = String(detail ?? '').match(
    /(?:^|geändert: )(Datum|Antragsteller|Zweck|Betrag)(?: |$)/
  );
  return named ? named[1] : '';
}

export function changeText(row) {
  let detail = visibleDetail(prettify(row.action, row.detail));
  if (row.action === 'antrag_geaendert') {
    const label = applicationFieldLabel(detail);
    if (label) detail = `${label} in Förderantrag geändert.`;
  }
  if (!detail) return '';
  const fileNote = {
    beleg_hinzugefuegt: ['Beleg', 'hinzugefügt'],
    beleg_entfernt: ['Beleg', 'entfernt'],
  }[row.action];
  if (fileNote && !detail.startsWith(fileNote[0]))
    return `${fileNote[0]} „${detail}“ ${fileNote[1]}.`;
  const documentVerb = {
    protokoll_hinzugefuegt: 'hinzugefügt',
    protokoll_entfernt: 'entfernt',
  }[row.action];
  if (documentVerb && !detail.includes(' bei Dokumente '))
    return `${detail} bei Dokumente ${documentVerb}.`;
  return detail;
}

export function changeWhen(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  return `${formatGermanDateTime(date)} Uhr`;
}

export function fullGermanDate(isoDate) {
  const [year, month, day] = String(isoDate ?? '')
    .split('T')[0]
    .split('-');
  if (!year || !month || !day || year.length !== 4) return '';
  return `${day}.${month}.${year}`;
}

function berlinStamp(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
}

function withJoinedDate(change, row, joinedOn) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(joinedOn ?? '')) ? joinedOn : '';
  if (row.action !== 'mitglied_angelegt' || !date) {
    return { ...change, sortAt: berlinStamp(row.occurred_at) };
  }
  return {
    ...change,
    at: date,
    when: fullGermanDate(date),
    sortAt: `${date}T00:00`,
  };
}

export function changeActor(name) {
  const cleaned = hideEmails(hideIbans(String(name ?? '').trim()));
  if (!cleaned || cleaned === 'System') return '';
  return cleaned;
}

export function presentChange(row, resolvedName = '') {
  const actor = changeActor(row.actor_name);
  let body = changeText(row);
  if (resolvedName && body === legacyMailConfirmation) body = mailConfirmationText(resolvedName);
  const prefix = resolvedName ? '' : actor;
  const alreadyNamed =
    prefix &&
    (body.startsWith(`${prefix}:`) || body.startsWith(`${prefix} hat die Mitgliedschaft`));
  return {
    id: row.id,
    at: Number.isNaN(new Date(row.occurred_at).getTime())
      ? ''
      : new Date(row.occurred_at).toISOString(),
    when: changeWhen(row.occurred_at),
    text: prefix && body && !alreadyNamed ? `${prefix}: ${body}` : body,
    actor: resolvedName ? '' : actor,
  };
}

export async function logMemberEvent(q, { user, id, action, detail }) {
  await appendLog(q, {
    user,
    action,
    detail: `${memberMarker(id)}${hideEmails(hideIbans(detail))}`,
  });
}

export async function logMemberFields(user, id, lines) {
  for (const line of lines) {
    await logMemberEvent(query, { user, id, action: 'mitglied_geaendert', detail: line });
  }
}

function readMember(payload) {
  try {
    return decryptMember(payload);
  } catch (error) {
    void reportFailure('mitglied lesen', error);
    return {};
  }
}

function markerId(detail) {
  const match = String(detail ?? '').match(/«m:(\d+)»/);
  return match ? match[1] : '';
}

async function backfillChanges() {
  await withTransaction(async (q) => {
    await q(`SELECT pg_advisory_xact_lock(840222)`);
    const done = await q(`SELECT 1 FROM audit_log WHERE action = 'aenderungen_bestand' LIMIT 1`);
    if (done.rowCount > 0) return;

    const applications = await q(
      `SELECT a.id,
              a.created_at,
              a.application_date::text AS application_date,
              a.applicant,
              a.purpose,
              a.amount_cents
       FROM applications a
       WHERE NOT EXISTS (
         SELECT 1 FROM audit_log l
         WHERE l.application_id = a.id AND l.action = 'antrag_angelegt'
       )`
    );
    for (const row of applications.rows) {
      await q(
        `INSERT INTO audit_log (occurred_at, actor_user_id, actor_name, action, application_id, detail)
         VALUES ($1, NULL, 'System', 'antrag_angelegt', $2, $3)`,
        [row.created_at, row.id, applicationCreatedText(row)]
      );
    }

    const members = await q(`SELECT id, payload, created_at, deleted_at, created_by FROM members`);
    const users = await q(`SELECT id, name FROM users`);
    const names = new Map(users.rows.map((row) => [Number(row.id), row.name]));
    const logged = await q(
      `SELECT action, detail FROM audit_log WHERE action IN ('mitglied_angelegt', 'mitglied_entfernt')`
    );
    const seen = new Set(logged.rows.map((row) => `${row.action}:${markerId(row.detail)}`));
    for (const row of members.rows) {
      const data = readMember(row.payload);
      if (!seen.has(`mitglied_angelegt:${row.id}`)) {
        await q(
          `INSERT INTO audit_log (occurred_at, actor_user_id, actor_name, action, detail)
           VALUES ($1, $2, $3, 'mitglied_angelegt', $4)`,
          [
            row.created_at,
            row.created_by ?? null,
            names.get(Number(row.created_by)) || 'System',
            `${memberMarker(row.id)}${memberCreatedText(data)}`,
          ]
        );
      }
      if (row.deleted_at && !seen.has(`mitglied_entfernt:${row.id}`)) {
        await q(
          `INSERT INTO audit_log (occurred_at, actor_user_id, actor_name, action, detail)
           VALUES ($1, NULL, 'System', 'mitglied_entfernt', $2)`,
          [row.deleted_at, `${memberMarker(row.id)}${memberDeletedText(data)}`]
        );
      }
    }

    await q(
      `INSERT INTO audit_log (actor_user_id, actor_name, action, detail)
       VALUES (NULL, 'System', 'aenderungen_bestand', 'Bestand übernommen.')`
    );
  });
}

async function memberFacts() {
  const { rows } = await query(
    `/* mitglied-beitritt */ SELECT id, payload, created_at, confirmed_at FROM members`
  );
  const dates = new Map();
  const people = [];
  for (const row of rows) {
    const data = readMember(row.payload);
    const joinedOn = String(data.joinedOn ?? '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(joinedOn)) dates.set(Number(row.id), joinedOn);
    people.push({
      id: Number(row.id),
      name: memberName(data),
      createdAt: row.created_at,
      confirmedAt: row.confirmed_at,
    });
  }
  return { dates, people };
}

function confirmedMemberName(row, facts) {
  if (changeText(row) !== legacyMailConfirmation) return '';
  const marked = facts.people.find((person) => person.id === Number(markerId(row.detail)));
  if (marked?.name) return marked.name;
  return memberAtConfirmation(row.occurred_at, facts.people);
}

function importedWithoutJoinDate(row, facts) {
  if (row.action !== 'mitglied_angelegt') return false;
  if (String(row.actor_name ?? '').trim() !== 'System') return false;
  const id = Number(markerId(row.detail));
  const person = facts.people.find((item) => item.id === id);
  return Boolean(person) && !facts.dates.has(id);
}

export function changeLimit(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 10) return 10;
  return Math.min(count, 1000);
}

const tokenActions = ['token_angelegt', 'token_erneuert', 'token_deaktiviert'];

export function tokenChangeForName(detail, name) {
  const wanted = String(name ?? '').trim();
  if (!wanted) return true;
  return String(detail ?? '').includes(`für ${wanted} `);
}

export async function listTokenChanges({ name } = {}) {
  const { rows } = await query(
    `/* tokenaenderungen */
     SELECT id, occurred_at, actor_name, action, detail
     FROM audit_log
     WHERE action = ANY($1::text[])
     ORDER BY occurred_at DESC, id DESC
     LIMIT 50`,
    [tokenActions]
  );
  return rows
    .filter((row) => tokenChangeForName(row.detail, name))
    .map((row) => presentChange(row))
    .filter((row) => row.text);
}

export async function listChanges({ includeMembers }) {
  try {
    await backfillChanges();
  } catch (error) {
    await reportFailure('aenderungen', error);
  }
  const { rows } = await query(
    `/* aenderungsliste */
     SELECT id, occurred_at, actor_name, action, detail
     FROM audit_log
     WHERE action = ANY($1::text[])
     ORDER BY occurred_at DESC, id DESC`,
    [changeActions]
  );
  let facts = { dates: new Map(), people: [] };
  if (includeMembers) {
    try {
      facts = await memberFacts();
    } catch (error) {
      await reportFailure('mitglieddaten', error);
      facts = { dates: new Map(), people: [] };
    }
  }
  return rows
    .filter((row) => includeMembers || !memberActions.has(row.action))
    .filter((row) => !importedWithoutJoinDate(row, facts))
    .map((row) =>
      withJoinedDate(
        presentChange(row, confirmedMemberName(row, facts)),
        row,
        facts.dates.get(Number(markerId(row.detail)))
      )
    )
    .filter((row) => row.text)
    .sort(
      (left, right) => right.sortAt.localeCompare(left.sortAt) || Number(right.id) - Number(left.id)
    )
    .map(({ sortAt, ...change }) => change); // eslint-disable-line @typescript-eslint/no-unused-vars
}
