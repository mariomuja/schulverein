export const clubName = "Schulverein des Gymnasiums Heidberg e.V."

export const mailPlaceholders = ["Vorname", "Name", "Kontoinhaber", "Link", "Verein", "Anzahl"]

export const templateDefaults = [
  {
    id: "beitritt",
    name: "Mitgliedschaft bestätigen",
    sortOrder: 1,
    subject: "Bitte Mitgliedschaft und Lastschrift bestätigen",
    body: [
      "Liebes Mitglied,",
      "",
      "für die Mitgliedschaft im {Verein} muss diese E-Mail-Adresse bestätigt werden.",
      "",
      "Öffne den Link und lies das Lastschriftmandat. Der Button heißt „zahlungspflichtig bestellen“. Damit bestätigst du die E-Mail-Adresse, das Mandat und die jährliche Zahlung.",
      "",
      "{Link}",
      "",
      "Der Link gilt 48 Stunden und nur einmal.",
      "",
      "Widerruf: Du kannst den Beitritt innerhalb von 14 Tagen ohne Angabe von Gründen widerrufen. Dafür reicht eine E-Mail an schulverein@gymnasium-heidberg.de. Die Frist beginnt mit dem Absenden des Buttons.",
      "",
      "Die Mitgliedschaft endet nicht automatisch, wenn das Kind die Schule verlässt. Zum Austritt bitten wir um eine Nachricht an schulverein@gymnasium-heidberg.de.",
      "",
      "Eine berechtigte Basislastschrift kannst du innerhalb von acht Wochen nach der Belastung ohne Begründung zurückgeben. Eine Abbuchung ohne gültiges Mandat kannst du bis zu 13 Monate nach der Belastung zurückgeben.",
      "",
      "Wenn du das Formular nicht selbst ausgefüllt hast, ignoriere diese E-Mail.",
      "",
      "Liebe Grüße,",
      "Euer Schulverein",
    ].join("\n"),
  },
  {
    id: "willkommen",
    name: "Willkommen als Mitglied",
    sortOrder: 2,
    subject: "Willkommen im Schulverein",
    body: [
      "Liebes Mitglied,",
      "",
      "willkommen im {Verein}.",
      "",
      "Deine Mitgliedschaft ist bestätigt. Das Lastschriftmandat ist bei uns gespeichert.",
      "",
      "Danke für dein Vertrauen. Wir freuen uns, dass du dabei bist.",
      "",
      "Liebe Grüße,",
      "Euer Schulverein",
    ].join("\n"),
  },
  {
    id: "austritt",
    name: "Austritt",
    sortOrder: 5,
    subject: "Bestätigung deines Austritts",
    body: [
      "Liebes Mitglied,",
      "",
      "wir bestätigen deinen Austritt aus dem {Verein}.",
      "",
      "Danke für dein Vertrauen.",
      "",
      "Es finden keine weiteren Abbuchungen statt.",
      "",
      "Liebe Grüße,",
      "Euer Schulverein",
    ].join("\n"),
  },
  {
    id: "versammlung",
    name: "Einladung zur Mitgliederversammlung",
    sortOrder: 3,
    subject: "Einladung zur Mitgliederversammlung",
    body: [
      "Liebes Mitglied,",
      "",
      "wir laden dich zur Mitgliederversammlung des {Verein} ein.",
      "",
      "Ort:",
      "Zeit:",
      "",
      "Die Tagesordnung ist dieser E-Mail angehängt.",
      "",
      "Liebe Grüße,",
      "Euer Schulverein",
    ].join("\n"),
  },
  {
    id: "neues-mitglied",
    name: "Hinweis: neues Mitglied",
    sortOrder: 4,
    subject: "Neues Mitglied: {Kontoinhaber}",
    body: [
      "Hallo zusammen,",
      "",
      "wir haben ein neues Mitglied :-) :-)",
      "",
      "{Kontoinhaber} ist dem Verein beigetreten.",
      "",
      "Wir haben bereits eine Begrüßungsmail an das neue Mitglied versendet und uns für das Vertrauen bedankt.",
      "",
      "Mit dem neuen Mitglied hat der Verein {Anzahl} Mitglieder.",
      "",
      "Liebe Grüße,",
      "Euer Schulverein",
    ].join("\n"),
  },
]

export function renderMail(text, values) {
  return String(text ?? "").replace(/\{(Vorname|Name|Kontoinhaber|Link|Verein|Anzahl)\}/g, (_, key) => {
    const value = values?.[key]
    return value == null ? "" : String(value).replace(/[\r\n]+/g, " ").trim()
  })
}
