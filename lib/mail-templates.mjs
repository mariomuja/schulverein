export const clubName = 'Schulverein des Gymnasiums Heidberg e.V.';

export const mailPlaceholders = [
  'Vorname',
  'Name',
  'Kontoinhaber',
  'Link',
  'Verein',
  'Anzahl',
  'Datum',
  'Antragsteller',
  'Zweck',
  'Betrag',
  'Protokoll',
];

/** Extra help text on the Vorlagen tab for selected templates. */
export const templatePlaceholderNotes = {
  'neues-mitglied':
    '{Anzahl} = aktuelle Mitgliederzahl einschließlich des neuen Mitglieds (bestätigte Mitglieder). Die Hinweismail geht einmal an Vorsitz, Stellvertretung und Beisitz (alle in An, ohne CC).',
};

export const templateDefaults = [
  {
    id: 'beitritt',
    name: 'Mitgliedschaft bestätigen',
    sortOrder: 1,
    subject: 'Bitte Mitgliedschaft und Lastschrift bestätigen',
    body: [
      'Liebes Mitglied,',
      '',
      'für die Mitgliedschaft im {Verein} muss diese E-Mail-Adresse bestätigt werden.',
      '',
      'Öffne den Link und lies das Lastschriftmandat. Der Button heißt „zahlungspflichtig bestellen“. Damit bestätigst du die E-Mail-Adresse, das Mandat und die jährliche Zahlung.',
      '',
      '{Link}',
      '',
      'Der Link gilt 48 Stunden und nur einmal.',
      '',
      'Widerruf: Du kannst den Beitritt innerhalb von 14 Tagen ohne Angabe von Gründen widerrufen. Dafür reicht eine E-Mail an schulverein@gymnasium-heidberg.de. Die Frist beginnt mit dem Absenden des Buttons.',
      '',
      'Die Mitgliedschaft endet nicht automatisch, wenn das Kind die Schule verlässt. Zum Austritt bitten wir um eine Nachricht an schulverein@gymnasium-heidberg.de.',
      '',
      'Eine berechtigte Basislastschrift kannst du innerhalb von acht Wochen nach der Belastung ohne Begründung zurückgeben. Eine Abbuchung ohne gültiges Mandat kannst du bis zu 13 Monate nach der Belastung zurückgeben.',
      '',
      'Wenn du das Formular nicht selbst ausgefüllt hast, ignoriere diese E-Mail.',
      '',
      'Liebe Grüße,',
      'Euer Schulverein',
    ].join('\n'),
  },
  {
    id: 'willkommen',
    name: 'Willkommen als Mitglied',
    sortOrder: 2,
    subject: 'Willkommen im Schulverein',
    body: [
      'Liebes Mitglied,',
      '',
      'willkommen im {Verein}.',
      '',
      'Deine Mitgliedschaft ist bestätigt. Das Lastschriftmandat ist bei uns gespeichert.',
      '',
      'Danke für dein Vertrauen. Wir freuen uns, dass du dabei bist.',
      '',
      'Liebe Grüße,',
      'Euer Schulverein',
    ].join('\n'),
  },
  {
    id: 'austritt',
    name: 'Austritt',
    sortOrder: 5,
    subject: 'Bestätigung deines Austritts: {Kontoinhaber}',
    body: [
      'Liebes Mitglied,',
      '',
      'wir bestätigen deinen Austritt aus dem {Verein}.',
      '',
      'Danke für dein Vertrauen.',
      '',
      'Es finden keine weiteren Abbuchungen statt.',
      '',
      'Liebe Grüße,',
      'Euer Schulverein',
    ].join('\n'),
  },
  {
    id: 'versammlung',
    name: 'Einladung zur Mitgliederversammlung',
    sortOrder: 3,
    subject: 'Einladung zur Mitgliederversammlung',
    body: [
      'Liebes Mitglied,',
      '',
      'wir laden dich zur Mitgliederversammlung des {Verein} ein.',
      '',
      'Ort:',
      'Zeit:',
      '',
      'Die Tagesordnung ist dieser E-Mail angehängt.',
      '',
      'Liebe Grüße,',
      'Euer Schulverein',
    ].join('\n'),
  },
  {
    id: 'neues-mitglied',
    name: 'Hinweis: neues Mitglied',
    sortOrder: 4,
    subject: 'Neues Mitglied: {Kontoinhaber}',
    body: [
      'Hallo zusammen,',
      '',
      'wir haben ein neues Mitglied :-)',
      '',
      '{Kontoinhaber} ist dem Verein beigetreten.',
      '',
      'Wir haben bereits eine Begrüßungsmail an das neue Mitglied versendet und uns für das Vertrauen bedankt.',
      '',
      'Mit dem neuen Mitglied hat der Verein {Anzahl} Mitglieder.',
      '',
      'Liebe Grüße,',
      'Euer Schulverein',
    ].join('\n'),
  },
  {
    id: 'beitritt-fehler',
    name: 'Hinweis: Beitrittsfehler',
    sortOrder: 9,
    subject: 'Beitrittsformular: Prüfung fehlgeschlagen; {Kontoinhaber}',
    body: [
      'Hallo zusammen,',
      '',
      '{Protokoll}',
      '',
      'Diese E-Mail wurde automatisch erstellt. Antworten auf diese E-Mail werden nicht verarbeitet.',
      '',
      'Liebe Grüße,',
      'Euer Schulverein',
    ].join('\n'),
  },
  {
    id: 'neuer-antrag',
    name: 'Hinweis: neuer Förderantrag',
    sortOrder: 6,
    subject: 'Neuer Förderantrag von {Antragsteller}',
    body: [
      'Hallo zusammen,',
      '',
      'es gibt einen neuen Förderantrag.',
      '',
      'Datum: {Datum}',
      'Antragsteller: {Antragsteller}',
      'Zweck: {Zweck}',
      'Höchstbetrag: {Betrag}',
      '',
      'Bitte stimmt in der App mit eurem persönlichen Zugang ab.',
      '',
      'Diese E-Mail wurde automatisch erstellt. Antworten auf diese E-Mail werden nicht verarbeitet.',
      '',
      'Liebe Grüße,',
      'Euer Schulverein',
    ].join('\n'),
  },
  {
    id: 'vorankuendigung',
    name: 'Vorankündigung der Abbuchung',
    sortOrder: 7,
    subject: 'Vorankündigung der Abbuchung',
    body: [
      'Liebes Mitglied,',
      '',
      'wir werden in Kürze den Mitgliedsbeitrag für den Schulverein vom angegebenen Konto einziehen. Wenn du nicht mehr Mitglied im Schulverein sein möchtest, sende uns bitte eine kurze Nachricht an',
      '',
      'schulverein@gymnasium-heidberg.de',
      '',
      'Diese Mail wurde automatisch erstellt. Bitte antworte nicht direkt auf diese Mail - die Antworten werden nicht verarbeitet. Antworten bitte nur an die o.a. Adresse.',
      '',
      'Herzlicher Gruß,',
      'Euer Schulverein',
    ].join('\n'),
  },
  {
    id: 'antrag-genehmigt',
    name: 'Förderantrag genehmigt',
    sortOrder: 8,
    subject: 'Ihr Förderantrag wurde genehmigt: {Zweck}',
    body: [
      'Lieber Antragsteller,',
      '',
      'Ihr Antrag mit dem Zweck {Zweck} wurde vom Schulverein genehmigt. Der Schulverein wird das Vorhaben mit einem Höchstbetrag von {Betrag} unterstützen.',
      '',
      'Diese Mail wurde automatisch erstellt. Bitte antworten Sie nicht darauf. Mitteilungen an den Schulverein bitte nur an',
      '',
      'schulverein@gymnasium-heidberg.de',
      '',
      'Herzlicher Gruß',
      'Ihr Schulverein',
    ].join('\n'),
  },
];

const multilinePlaceholders = new Set(['Protokoll']);

export function renderMail(text, values) {
  return String(text ?? '').replace(
    /\{(Vorname|Name|Kontoinhaber|Link|Verein|Anzahl|Datum|Antragsteller|Zweck|Betrag|Protokoll)\}/g,
    (_, key) => {
      const value = values?.[key];
      if (value == null) return '';
      const raw = String(value).replace(/\u0000/g, ''); // eslint-disable-line no-control-regex
      // Guard against accidental String(undefined) / String(null) in values.
      if (raw === 'undefined' || raw === 'null') return '';
      if (multilinePlaceholders.has(key)) return raw.replace(/\s+$/g, '');
      return raw.replace(/[\r\n]+/g, ' ').trim();
    }
  );
}
