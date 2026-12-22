export const joinLanguages = [
  { id: 'de', label: 'Deutsch', flag: '🇩🇪' },
  { id: 'en', label: 'English', flag: '🇬🇧' },
  { id: 'hi', label: 'हिन्दी', flag: '🇮🇳' },
  { id: 'es', label: 'Español', flag: '🇪🇸' },
  { id: 'fr', label: 'Français', flag: '🇫🇷' },
  { id: 'bn', label: 'বাংলা', flag: '🇧🇩' },
  { id: 'ar', label: 'العربية', flag: '🇸🇦' },
  { id: 'tr', label: 'Türkçe', flag: '🇹🇷' },
  { id: 'zh', label: '中文', flag: '🇨🇳' },
  { id: 'vi', label: 'Tiếng Việt', flag: '🇻🇳' },
  { id: 'th', label: 'ไทย', flag: '🇹🇭' },
];

const de = {
  dir: 'ltr',
  title: 'Ich möchte Mitglied im Schulverein des Gymnasiums Heidberg e.V. in Hamburg werden.',
  intro1:
    'Fülle das Formular aus. Danach schicken wir dir eine E-Mail. Mit dem Link in der Mail bestätigst du deine Mail-Adresse und erlaubst uns, den Mitgliedsbetrag vom angegebenen Konto einzuziehen.',
  intro2:
    'Der Schutz Eurer Daten ist uns sehr wichtig. Alles wird verschlüsselt abgelegt und nur die Mitgliederverwaltung des Schulvereins kann darauf zugreifen.',
  offlineBefore:
    'Wenn Sie dieses online-Verfahren nicht nutzen möchten, können Sie uns weiterhin unser ',
  offlineLink: 'Beitrittsformular',
  offlineAfter:
    ' ausfüllen und im Schulsekretariat hinterlegen. Das online-Verfahren spart uns etwas Arbeit. Danke für Ihre Unterstützung!',
  sent: 'Wir haben eine E-Mail an {email} geschickt. Öffne den Link darin. Dort bestätigst du die Adresse und das Lastschriftmandat und siehst deine Rechte. Der Link gilt 48 Stunden. Schau auch im Spam-Ordner nach.',
  sentAddress: 'die angegebene Adresse',
  resend: 'E-Mail erneut senden',
  resendBusy: 'Wird gesendet …',
  resent:
    'Wir haben die E-Mail gerade noch einmal an {email} geschickt. Der neue Link ersetzt den vorherigen.',
  resendFail:
    'Die E-Mail konnte nicht erneut gesendet werden. Bitte versuche es später noch einmal.',
  resendRate: 'Die E-Mail wurde schon mehrmals erneut gesendet. Schau auch im Spam-Ordner nach.',
  resendNone:
    'Für diese Adresse liegt keine offene Bestätigung mehr vor. Bitte fülle das Formular erneut aus.',
  limited: 'Es wurden zu viele Anfragen gesendet. Bitte versuche es später erneut.',
  membershipTitle: 'Was bedeutet die Mitgliedschaft im Schulverein?',
  membershipBody:
    'Du unterstützt den Schulverein mit einem kleinen finanziellen Beitrag, den du selbst festlegst und den wir jährlich von deinem Konto abbuchen. Alle Kinder profitieren von diesem Geld, von dem z.B. Workshops, Bastel-Materialien oder Instrumente bezahlt werden. Die Mitgliedschaft im Schulverein verpflichtet nicht zur Teilnahme an unseren Versammlungen oder zur Übernahme irgendwelcher Aufgaben.',
  fundingTitle: 'Was finanziert der Schulverein?',
  fundingCaption: 'Die letzten Förderanträge',
  date: 'Datum',
  purpose: 'Zweck',
  legalTitle: 'Rechtliche Grundlagen',
  legal1: '§ 675j Abs. 1 BGB: Eine Zahlung ist nur wirksam, wenn der Zahler zugestimmt hat.',
  legal2:
    '§ 675f Abs. 3 Satz 2 BGB: Diese Zustimmung kann gegenüber der eigenen Bank oder gegenüber dem Zahlungsempfänger erklärt werden. Beim SEPA-Lastschriftverfahren wird sie dem Verein erteilt. Der Verein gibt den Einzug danach an seine Bank weiter.',
  legal3:
    'Artikel 5 der Verordnung (EU) Nr. 260/2012: Der Zahler muss dem Zahlungsempfänger die Erlaubnis zur Abbuchung erteilen.',
  pdf: 'PDF herunterladen',
  flyer: 'Flyer herunterladen',
  languageLabel: 'Sprache',
  accountHolder: 'Kontoinhaber',
  accountHolderHint: 'Vor- und Nachname der Person, der das Konto gehört.',
  nameform:
    'Bitte den Namen der Person eintragen, der das Konto gehört (mindestens 5 Zeichen). Der Name der Bank gehört nicht in dieses Feld.',
  email: 'E-Mail-Adresse',
  emailHint: 'An diese Adresse schicken wir den Link zur Bestätigung.',
  emailInvalid: 'Bitte eine gültige E-Mail-Adresse eingeben.',
  disposable:
    'Bitte eine dauerhafte E-Mail-Adresse verwenden. Kurzlebige Wegwerfadressen können nicht bestätigt werden.',
  contribution: 'Beitrag pro Schuljahr',
  otherAmount: 'Anderer Betrag',
  amountLabel: 'Betrag in Euro',
  minimum:
    'Bitte gib einen Betrag größer oder gleich 25 EUR ein. Der Betrag wird jährlich abgebucht.',
  ibanHelpLabel: 'Erklärung der IBAN',
  ibanHelp:
    'Die IBAN ist die internationale Kontonummer. Sie steht auf der Bankkarte, auf dem Kontoauszug und im Online-Banking. Möglich sind die SEPA-Länder, die die Bank per Lastschrift einzieht.',
  ibanHint: 'Die IBAN beginnt mit dem Länderkürzel, zum Beispiel DE, AT oder NL.',
  ibanInvalid:
    'Diese IBAN ist ungültig oder gehört nicht zu einem SEPA-Land, das die Bank in der Lastschrift verarbeitet.',
  bicLabel: 'BIC',
  bicHint: 'Für dieses Land braucht die Bank neben der IBAN den BIC.',
  bicInvalid: 'Der BIC hat 8 oder 11 Zeichen.',
  bank: 'Bank',
  bankHelpLabel: 'Erklärung der Bank',
  bankHelp: 'Die Bank wird aus der IBAN ermittelt.',
  bankMissing: 'Zu dieser IBAN ist keine Bank im Verzeichnis hinterlegt.',
  bankLooking: 'Bank wird ermittelt…',
  javascript: 'Bitte JavaScript aktivieren, damit das Formular gesendet werden kann.',
  angaben: 'Bitte Kontoinhaber, E-Mail-Adresse, Beitrag und IBAN prüfen.',
  submit: 'Angaben senden',
  submitting: 'Wird gesendet…',
  feedbackTitle:
    'Hat hier etwas nicht funktioniert? Bitte schicke uns etwas Feedback - ganz lieben Dank!',
  feedbackLabel: 'Feedback',
  feedbackSend: 'Feedback senden',
  feedbackSending: 'Wird gesendet…',
  feedbackThanks: 'Danke, dein Feedback ist unterwegs.',
  feedbackEmpty: 'Bitte einen kurzen Hinweis schreiben.',
  feedbackLong: 'Bitte den Hinweis auf 2000 Zeichen kürzen.',
  feedbackRate: 'Es wurden zu viele Hinweise gesendet. Bitte versuche es später erneut.',
  feedbackMail: 'Das Feedback konnte nicht gesendet werden. Bitte versuche es später erneut.',
  human:
    'Die Prüfung, ob ein Mensch das Formular sendet, ist fehlgeschlagen. Bitte lade die Seite neu und versuche es erneut.',
  rejected:
    'Die Mail-Adresse / IBAN / Kontoinhaber ist bereits als Mitglied eingetragen. Wenn Sie den Mitgliedsbeitrag erhöhen oder verringern möchten, schreiben Sie uns bitte eine kurze Mail an schulverein@gymnasium-heidberg.de. Dann ändern wir die Lastschrift in Ihrer Mitgliedschaft entsprechend. Vielen Dank für Ihr Verständnis! Hinterlassen Sie uns gerne unten ein Feedback. Dann melden wir uns nochmal bei Ihnen.',
  checking: 'Die Angaben werden noch geprüft. Bitte einen Moment warten und dann erneut senden.',
  mailFail: 'Die Bestätigungsmail konnte nicht gesendet werden. Bitte versuche es später erneut.',
  rate: 'Es wurden zu viele Anfragen gesendet. Bitte versuche es später erneut.',
  posterTitle: 'Werde Mitglied im Schulverein des Gymnasiums Heidberg e.V.',
  posterHeading: 'Was bedeutet die Mitgliedschaft?',
  posterBody:
    'Du unterstützt den Schulverein mit einem kleinen finanziellen Beitrag. Alle Kinder profitieren von diesem Geld, von dem z.B. Workshops, Bastel-Materialien oder Instrumente bezahlt werden.',
  posterGuarantee:
    'Wir garantieren: als Mitglied im Schulverein hast du KEINE Arbeit im Verein zu leisten.',
  posterNotice:
    'Die Vertraulichkeit Eurer Daten ist uns sehr wichtig. Alle Daten werden verschlüsselt auf einem deutschen Server gespeichert und nur die Mitgliederverwaltung im Schulverein hat Zugriff darauf.',
  posterBye: 'Liebe Grüße,',
  posterSign: 'Euer Schulverein',
  flyerContribTitle: 'Beiträge und Spenden',
  flyerContrib1:
    'Unser Schulverein am Gymnasium Heidberg finanziert seine Unterstützung für unsere Schülerinnen und Schüler ausschließlich über die Beiträge seiner Mitglieder und über Spenden.',
  flyerContrib2:
    'Der Schulverein am Gymnasium Heidberg ist als gemeinnützig anerkannt. Deshalb können Sie Ihre Beiträge und Spenden in vollem Umfang von der Steuer absetzen.',
  flyerContactTitle: 'Kontakt',
  flyerContact: 'Ihr erreicht uns über diese E-Mail-Adresse:',
  flyerWelcomeTitle: 'Willkommen beim Schulverein des Gymnasiums Heidberg e.V.',
  flyerDear: 'Liebe Eltern,',
  flyerWelcome1:
    'Unser Schulleben am Gymnasium Heidberg ist vielfältig. Neben dem Unterricht gehören Kurse, Veranstaltungen, Ausflüge und Klassenreisen dazu. All das bereichert den Schulalltag für alle unsere Kinder.',
  flyerWelcome2:
    'Wir als Schulverein unterstützen seit gut 50 Jahren das Schulleben am Gymnasium Heidberg – unkompliziert und schnell. Insbesondere auch dort, wo behördliche Vorgaben Grenzen setzen.',
  flyerWelcome3:
    'Auf den folgenden Seiten erfahren Sie mehr über uns als Schulverein und unsere Arbeit für die Schülerinnen und Schüler am Gymnasium Heidberg.',
  flyerSign: 'Euer Schulverein',
  flyerServicesTitle: 'Leistungen des Schulvereins',
  flyerServicesIntro:
    'Hier finden Sie einige aktuelle Beispiele, wie unser Schulverein das Schulleben am Gymnasium Heidberg unterstützt:',
  flyerServices: [
    'Exkursionen zum „Klimahaus“ in Bremerhaven',
    'Spiel- und Sportgeräte für die „aktive Pause“',
    'Material und Geräte für den Unterricht',
    'Förderung der Nachmittagsbetreuung',
    'Finanzierung von Nachhilfe',
    'Finanzierung von Schulfeiern, z.B. von Heidberg-Hilft',
    'Finanzierung der Ausstattung an der Schule, z.B. Sitzgruppen, Audio-Anlage der Technik-AG',
  ],
  flyerParentsTitle: 'Ihr Anteil als Eltern am Schulleben',
  flyerParents1:
    'Sie als Eltern gestalten und verbessern mit Ihrem Engagement für den Schulverein das Schulleben.',
  flyerParents2:
    'Als aktives Mitglied gestalten Sie die Arbeit des Schulvereins unmittelbar mit, auch für einzelne Themen, die Ihnen besonders am Herzen liegen.',
  flyerParents3: 'Für mehr Informationen kontaktieren Sie uns per E-Mail.',
  flyerParents4:
    'Sie können auch für den Schulverein spenden und erhalten dann von uns eine Spendenbescheinigung.',
  flyerParents5: 'Alle Einnahmen kommen zu 100 % unseren Kindern am Gymnasium Heidberg zugute.',
  flyerParents6:
    'Der Schulverein wird ehrenamtlich geleitet und erhält keine Aufwandsentschädigungen oder andere Vergünstigungen. Das Finanzamt prüft regelmäßig seine Ausgaben.',
  flyerJoinTitle: 'Mitglied werden im Schulverein',
  flyerJoin:
    'Unterstützen Sie unsere Arbeit, werden Sie Mitglied im Schulverein am Gymnasium Heidberg! Verbessern Sie damit direkt das Lernumfeld Ihres Kindes am Gymnasium Heidberg.',
  flyerScan:
    'Scannen Sie diesen QR-Code und werden Sie sofort Mitglied. Wir danken Ihnen für Ihr Vertrauen!',
  flyerNotice:
    'Bitte geht verantwortungsvoll mit dieser Seite um. Bei Benutzung des Beitrittsformulars werden E-Mails an den Schulverein versendet. Die Vertraulichkeit Eurer Daten ist uns sehr wichtig. Alle Daten werden verschlüsselt auf einem deutschen Server gespeichert und nur die Mitgliederverwaltung im Schulverein hat Zugriff darauf.',
  flyerBye: 'Liebe Grüße, Euer Schulverein',
  impressum: 'Impressum',
  impressumClose: 'Schließen',
  impressumLaw: 'Angaben gemäß § 5 Digitale-Dienste-Gesetz (DDG)',
  impressumName: 'Schulverein des Gymnasiums Heidberg e.V.',
  impressumStreet: 'Fritz-Schumacher-Allee 200',
  impressumCity: '22417 Hamburg',
  impressumEmailLabel: 'E-Mail',
  impressumEmail: 'schulverein@gymnasium-heidberg.de',
  impressumRegister: 'Eingetragen im Vereinsregister des Amtsgerichts Hamburg unter VR 7922.',
  impressumRepresentative: 'Vertretungsberechtigt: Mario Muja',
  impressumResponsible:
    'Verantwortlich für den Inhalt ist der Vorstand des Schulvereins. Er ist erreichbar unter schulverein@gymnasium-heidberg.de.',
  privacy: 'Datenschutz',
  privacy1:
    'Verantwortlich ist der Schulverein des Gymnasiums Heidberg e.V., Fritz-Schumacher-Allee 200, 22417 Hamburg, schulverein@gymnasium-heidberg.de.',
  privacy2:
    'Wir verarbeiten den Namen des Kontoinhabers, die E-Mail-Adresse, den Beitrag, die IBAN und, soweit für die Lastschrift nötig, den BIC. Das ist für die Mitgliedschaft und den Beitragseinzug erforderlich (Art. 6 Abs. 1 Buchstabe b DSGVO). Ohne Bestätigung löschen wir den Antrag nach 48 Stunden. Die Mitgliedschaft speichern wir für ihre Dauer. Zahlungsunterlagen bewahren wir zehn Jahre auf, weil § 147 AO das verlangt (Art. 6 Abs. 1 Buchstabe c DSGVO). Zur Abwehr von Missbrauch speichern wir die IP-Adresse nur als Prüfwert (Art. 6 Abs. 1 Buchstabe f DSGVO). Um zu sehen, wie die Beitrittsseite genutzt wird, zählen wir Aufrufe, die gewählte Sprache, das Land der Verbindung und die Downloads von Plakat und Flyer. Die IP-Adresse speichern wir dafür nicht. Diese Zählung löschen wir nach zwölf Monaten (Art. 6 Abs. 1 Buchstabe f DSGVO). Das Land der Verbindung nutzen wir außerdem, damit die Beitrittsseite nur aus Deutschland genutzt werden kann. Die IP-Adresse speichern wir dafür nicht. Dieser Verarbeitung können Sie widersprechen.',
  privacy3:
    'Empfänger sind die Mitgliederverwaltung, die Bank für die Lastschrift, der E-Mail-Versand und der technische Betrieb der Website. Die Mitgliedsdaten liegen auf Servern in Deutschland. Gestaltung und Symbole kommen von dieser Website. Die Prüfung, ob ein Mensch das Formular sendet, läuft auf dem Server dieser Website.',
  privacy4:
    'Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch. Beschwerden richten Sie an den Hamburgischen Beauftragten für Datenschutz und Informationsfreiheit.',
};

const copies = { de };

function fill(id, dir, text) {
  copies[id] = { ...de, dir, ...text };
}

fill('en', 'ltr', {
  title:
    'I would like to become a member of the Schulverein of Gymnasium Heidberg e.V. in Hamburg.',
  intro1:
    'Fill in the form. We will then send you an email. The link in that email confirms your email address and allows us to collect the membership fee from the account you enter.',
  intro2:
    'Protecting your data matters greatly to us. Everything is stored in encrypted form, and only the membership team of the Schulverein can access it.',
  offlineBefore: 'If you do not wish to use this online procedure, you can still fill in our ',
  offlineLink: 'membership form',
  offlineAfter:
    ' and hand it in at the school office. The online procedure saves us some work. Thank you for your support!',
  sent: 'We have sent an email to {email}. Open the link in it. There you confirm the address and the direct-debit mandate and can read your rights. The link is valid for 48 hours. Please also check your spam folder.',
  sentAddress: 'the address you entered',
  resend: 'Send the email again',
  resendBusy: 'Sending …',
  resent: 'We have just sent the email to {email} again. The new link replaces the previous one.',
  resendFail: 'The email could not be sent again. Please try again later.',
  resendRate:
    'The email has already been sent again several times. Please also check your spam folder.',
  resendNone: 'There is no open confirmation left for this address. Please fill in the form again.',
  limited: 'Too many requests have been sent. Please try again later.',
  membershipTitle: 'What does membership of the Schulverein mean?',
  membershipBody:
    'You support the Schulverein with a small contribution that you choose yourself and that we debit from your account once a year. All children benefit from this money, which pays for things such as workshops, craft materials or instruments. Membership does not oblige you to attend our meetings or to take on any tasks.',
  fundingTitle: 'What does the Schulverein pay for?',
  fundingCaption: 'The latest grants',
  date: 'Date',
  purpose: 'Purpose',
  legalTitle: 'Legal basis',
  legal1:
    'Section 675j (1) of the German Civil Code: A payment is valid only if the payer has agreed to it.',
  legal2:
    'Section 675f (3) sentence 2 of the German Civil Code: This agreement can be given to your own bank or to the payee. For a SEPA direct debit it is given to the association. The association then passes the collection on to its bank.',
  legal3:
    'Article 5 of Regulation (EU) No 260/2012: The payer must give the payee permission to collect the payment.',
  pdf: 'Download PDF',
  flyer: 'Download flyer',
  languageLabel: 'Language',
  accountHolder: 'Account holder',
  accountHolderHint: 'First and last name of the person who owns the account.',
  nameform:
    "Please enter the name of the person who owns the account (at least 5 characters). The bank's name does not belong in this field.",
  email: 'Email address',
  emailHint: 'We send the confirmation link to this address.',
  emailInvalid: 'Please enter a valid email address.',
  disposable:
    'Please use a permanent email address. Short-lived disposable addresses cannot be confirmed.',
  contribution: 'Contribution per school year',
  otherAmount: 'Other amount',
  amountLabel: 'Amount in euros',
  minimum: 'Please enter an amount of at least 25 euros. The amount is collected once a year.',
  ibanHelpLabel: 'About the IBAN',
  ibanHelp:
    'The IBAN is the international account number. You will find it on your bank card, on your statement and in online banking. Accounts from the SEPA countries the bank can collect by direct debit are accepted.',
  ibanHint: 'The IBAN starts with the country code, for example DE, AT or NL.',
  ibanInvalid:
    'This IBAN is invalid or not from a SEPA country the bank can collect by direct debit.',
  bicLabel: 'BIC',
  bicHint: 'For this country the bank also needs the BIC.',
  bicInvalid: 'The BIC has 8 or 11 characters.',
  bank: 'Bank',
  bankHelpLabel: 'About the bank',
  bankHelp: 'The bank is taken from the IBAN.',
  bankMissing: 'No bank in the directory matches this IBAN.',
  bankLooking: 'Looking up the bank…',
  javascript: 'Please enable JavaScript so the form can be sent.',
  angaben: 'Please check the account holder, email address, contribution and IBAN.',
  submit: 'Send details',
  submitting: 'Sending…',
  feedbackTitle: 'Did something not work? Please send us a note. Thank you very much!',
  feedbackLabel: 'Feedback',
  feedbackSend: 'Send feedback',
  feedbackSending: 'Sending…',
  feedbackThanks: 'Thank you, your feedback is on its way.',
  feedbackEmpty: 'Please write a short note.',
  feedbackLong: 'Please shorten the note to 2000 characters.',
  feedbackRate: 'Too many notes have been sent. Please try again later.',
  feedbackMail: 'The feedback could not be sent. Please try again later.',
  human:
    'The check that a person is sending the form failed. Please reload the page and try again.',
  rejected:
    'The email address / IBAN / account holder is already registered as a member. If you would like to increase or decrease the membership contribution, please send a short email to schulverein@gymnasium-heidberg.de. We will then change the direct debit for your membership accordingly. Thank you for your understanding! Please feel free to leave us feedback below. We will then get back in touch with you.',
  checking: 'The details are still being checked. Please wait a moment and then send again.',
  mailFail: 'The confirmation email could not be sent. Please try again later.',
  rate: 'Too many requests have been sent. Please try again later.',
  posterTitle: 'Become a member of the Schulverein of Gymnasium Heidberg e.V.',
  posterHeading: 'What does membership of the Schulverein mean?',
  posterBody:
    'You support the Schulverein with a small financial contribution. All children benefit from this money, which pays for things such as workshops, craft materials or instruments.',
  posterGuarantee:
    'We guarantee: as a member of the Schulverein you have NO work to do in the association.',
  posterNotice:
    'The confidentiality of your data is very important to us. All data is stored encrypted on a server in Germany, and only the membership team of the Schulverein can access it.',
  posterBye: 'Kind regards,',
  posterSign: 'Your Schulverein',
  flyerContribTitle: 'Contributions and donations',
  flyerContrib1:
    'Our Schulverein at Gymnasium Heidberg funds its support for our pupils only through members’ contributions and donations.',
  flyerContrib2:
    'The Schulverein at Gymnasium Heidberg is recognised as a non-profit. You can therefore deduct your contributions and donations in full from your tax.',
  flyerContactTitle: 'Contact',
  flyerContact: 'You can reach us at this email address:',
  flyerWelcomeTitle: 'Welcome to the Schulverein of Gymnasium Heidberg e.V.',
  flyerDear: 'Dear parents,',
  flyerWelcome1:
    'School life at Gymnasium Heidberg is varied. Besides lessons there are courses, events, trips and class journeys. All of this enriches everyday school life for all our children.',
  flyerWelcome2:
    'For more than 50 years the Schulverein has supported school life at Gymnasium Heidberg, simply and quickly, especially where official rules set limits.',
  flyerWelcome3:
    'On the following pages you can read more about us and about our work for the pupils at Gymnasium Heidberg.',
  flyerSign: 'Your Schulverein',
  flyerServicesTitle: 'What the Schulverein provides',
  flyerServicesIntro:
    'Here are some current examples of how our Schulverein supports school life at Gymnasium Heidberg:',
  flyerServices: [
    'Trips to the Klimahaus in Bremerhaven',
    'Games and sports equipment for the active break',
    'Materials and equipment for lessons',
    'Support for afternoon care',
    'Funding for tutoring',
    'Funding for school celebrations, for example Heidberg-Hilft',
    'Funding for school equipment, for example seating and the sound system of the technology club',
  ],
  flyerParentsTitle: 'Your part as parents in school life',
  flyerParents1: 'As parents, your commitment to the Schulverein shapes and improves school life.',
  flyerParents2:
    'As an active member you take part directly in the work of the Schulverein, including on individual topics that matter especially to you.',
  flyerParents3: 'For more information, contact us by email.',
  flyerParents4: 'You can also donate to the Schulverein and we will send you a donation receipt.',
  flyerParents5: 'All income goes entirely to our children at Gymnasium Heidberg.',
  flyerParents6:
    'The Schulverein is run by volunteers and pays no expense allowances or other benefits. The tax office regularly checks its spending.',
  flyerJoinTitle: 'Become a member of the Schulverein',
  flyerJoin:
    'Support our work and become a member of the Schulverein at Gymnasium Heidberg. You directly improve the learning environment of your child at Gymnasium Heidberg.',
  flyerScan: 'Scan this QR code and become a member straight away. Thank you for your trust!',
  flyerNotice:
    'Please use this page responsibly. Using the membership form sends emails to the Schulverein. The confidentiality of your data is very important to us. All data is stored encrypted on a server in Germany, and only the membership team can access it.',
  flyerBye: 'Kind regards, your Schulverein',
  impressum: 'Legal notice',
  impressumClose: 'Close',
  impressumLaw: 'Information required by section 5 of the German Digital Services Act (DDG)',
  impressumEmailLabel: 'Email',
  impressumRegister: 'Registered in the association register of Amtsgericht Hamburg under VR 7922.',
  impressumRepresentative: 'Authorized to represent the association: Mario Muja',
  impressumResponsible:
    'The board of the Schulverein is responsible for this content. You can reach the board at schulverein@gymnasium-heidberg.de.',
  privacy: 'Privacy',
  privacy1:
    'The controller is Schulverein des Gymnasiums Heidberg e.V., Fritz-Schumacher-Allee 200, 22417 Hamburg, schulverein@gymnasium-heidberg.de.',
  privacy2:
    'We process the account holder’s name, email address, contribution, IBAN and, where the direct debit requires it, the BIC. This is necessary for membership and for collecting the contribution (Article 6(1)(b) GDPR). If you do not confirm, we delete the request after 48 hours. We keep the membership for as long as it lasts. We keep payment records for ten years because section 147 of the German Fiscal Code requires it (Article 6(1)(c) GDPR). To prevent abuse we store the IP address only as a check value (Article 6(1)(f) GDPR). To see how the join page is used, we count visits, the chosen language, the country of the connection and downloads of the poster and flyer. We do not store the IP address for that. We delete these counts after twelve months (Article 6(1)(f) GDPR). We also use the country of the connection so that the join page can be used only from Germany. We do not store the IP address for that. You may object to that processing.',
  privacy3:
    "Recipients are the membership team, the bank for the direct debit, the email service and the technical operation of the website. Membership data is stored on servers in Germany. Layout and icons come from this website. The check that a person is sending the form runs on this website's server.",
  privacy4:
    'You have the right of access, rectification, erasure, restriction, data portability and objection. You may lodge a complaint with the Hamburg Commissioner for Data Protection and Freedom of Information.',
});

fill('es', 'ltr', {
  title: 'Quiero hacerme socio del Schulverein del Gymnasium Heidberg e.V. en Hamburgo.',
  intro1:
    'Rellena el formulario. Después te enviaremos un correo. Con el enlace confirmas tu dirección y nos autorizas a cobrar la cuota del socio de la cuenta indicada.',
  intro2:
    'La protección de vuestros datos es muy importante para nosotros. Todo se guarda cifrado y solo la gestión de socios del Schulverein puede acceder.',
  offlineBefore:
    'Si no desea utilizar este procedimiento en línea, puede seguir rellenando nuestro ',
  offlineLink: 'formulario de inscripción',
  offlineAfter:
    ' y entregarlo en la secretaría del colegio. El procedimiento en línea nos ahorra algo de trabajo. ¡Gracias por su apoyo!',
  sent: 'Hemos enviado un correo a {email}. Abre el enlace. Allí confirmas la dirección y la orden de domiciliación y ves tus derechos. El enlace vale 48 horas. Mira también en el correo no deseado.',
  sentAddress: 'la dirección indicada',
  resend: 'Enviar el correo otra vez',
  resendBusy: 'Enviando …',
  resent: 'Acabamos de enviar el correo otra vez a {email}. El nuevo enlace sustituye al anterior.',
  resendFail: 'No se ha podido enviar el correo otra vez. Inténtalo más tarde.',
  resendRate:
    'El correo ya se ha enviado otra vez varias veces. Mira también en el correo no deseado.',
  resendNone:
    'Ya no hay una confirmación abierta para esta dirección. Vuelve a rellenar el formulario.',
  limited: 'Se han enviado demasiadas solicitudes. Inténtalo de nuevo más tarde.',
  membershipTitle: '¿Qué significa ser socio del Schulverein?',
  membershipBody:
    'Apoyas al Schulverein con una pequeña aportación que tú mismo fijas y que cargamos una vez al año en tu cuenta. Todos los niños se benefician de ese dinero, con el que se pagan, por ejemplo, talleres, material para manualidades o instrumentos. Ser socio no obliga a participar en nuestras reuniones ni a asumir ninguna tarea.',
  fundingTitle: '¿Qué financia el Schulverein?',
  fundingCaption: 'Las últimas ayudas',
  date: 'Fecha',
  purpose: 'Finalidad',
  legalTitle: 'Base jurídica',
  legal1:
    'Artículo 675j, apartado 1, del Código Civil alemán: un pago solo es válido si el ordenante ha dado su consentimiento.',
  legal2:
    'Artículo 675f, apartado 3, frase 2, del Código Civil alemán: ese consentimiento puede darse al propio banco o al beneficiario. En el adeudo directo SEPA se da a la asociación. La asociación transmite después el cobro a su banco.',
  legal3:
    'Artículo 5 del Reglamento (UE) n.º 260/2012: el ordenante debe autorizar al beneficiario a efectuar el cobro.',
  pdf: 'Descargar PDF',
  flyer: 'Descargar folleto',
  languageLabel: 'Idioma',
  accountHolder: 'Titular de la cuenta',
  accountHolderHint: 'Nombre y apellidos de la persona titular de la cuenta.',
  nameform:
    'Indica el nombre de la persona titular de la cuenta. El nombre del banco no va en este campo.',
  email: 'Correo electrónico',
  emailHint: 'A esta dirección enviamos el enlace de confirmación.',
  emailInvalid: 'Introduce una dirección de correo válida.',
  disposable:
    'Usa una dirección de correo permanente. Las direcciones desechables no se pueden confirmar.',
  contribution: 'Cuota por curso escolar',
  otherAmount: 'Otro importe',
  amountLabel: 'Importe en euros',
  minimum: 'Introduce un importe de al menos 25 euros. El importe se cobra una vez al año.',
  ibanHelpLabel: 'Qué es el IBAN',
  ibanHelp:
    'El IBAN es el número de cuenta internacional. Está en la tarjeta bancaria, en el extracto y en la banca en línea. Se aceptan los países SEPA que el banco puede cobrar por domiciliación.',
  ibanHint: 'El IBAN empieza por el código del país, por ejemplo DE, AT o NL.',
  ibanInvalid:
    'Este IBAN no es válido o no pertenece a un país SEPA que el banco pueda cobrar por domiciliación.',
  bicLabel: 'BIC',
  bicHint: 'Para este país el banco necesita también el BIC.',
  bicInvalid: 'El BIC tiene 8 u 11 caracteres.',
  bank: 'Banco',
  bankHelpLabel: 'El banco',
  bankHelp: 'El banco se obtiene del IBAN.',
  bankMissing: 'No hay ningún banco en el directorio para este IBAN.',
  bankLooking: 'Buscando el banco…',
  javascript: 'Activa JavaScript para poder enviar el formulario.',
  angaben: 'Revisa el titular, el correo, la cuota y el IBAN.',
  submit: 'Enviar datos',
  submitting: 'Enviando…',
  feedbackTitle: '¿Algo no ha funcionado? Envíanos un comentario. ¡Muchas gracias!',
  feedbackLabel: 'Comentario',
  feedbackSend: 'Enviar comentario',
  feedbackSending: 'Enviando…',
  feedbackThanks: 'Gracias, tu comentario está de camino.',
  feedbackEmpty: 'Escribe una nota breve.',
  feedbackLong: 'Acorta la nota a 2000 caracteres.',
  feedbackRate: 'Se han enviado demasiados comentarios. Inténtalo más tarde.',
  feedbackMail: 'No se ha podido enviar el comentario. Inténtalo más tarde.',
  human:
    'La comprobación de que una persona envía el formulario ha fallado. Recarga la página e inténtalo de nuevo.',
  rejected:
    'El correo / el IBAN / el titular ya está registrado como miembro. Si quieres aumentar o reducir la cuota, escríbenos un correo breve a schulverein@gymnasium-heidberg.de. Entonces cambiaremos el adeudo de tu membresía. ¡Gracias por tu comprensión! Déjanos abajo un comentario. Entonces volveremos a escribirte.',
  checking: 'Los datos se están comprobando. Espera un momento y vuelve a enviarlos.',
  mailFail: 'No se ha podido enviar el correo de confirmación. Inténtalo más tarde.',
  rate: 'Se han enviado demasiadas solicitudes. Inténtalo más tarde.',
  posterTitle: 'Hazte socio del Schulverein del Gymnasium Heidberg e.V.',
  posterHeading: '¿Qué significa ser socio del Schulverein?',
  posterBody:
    'Apoyas al Schulverein con una pequeña aportación económica. Todos los niños se benefician de ese dinero, con el que se pagan, por ejemplo, talleres, material o instrumentos.',
  posterGuarantee:
    'Garantizamos: como socio del Schulverein NO tienes que hacer ningún trabajo en la asociación.',
  posterNotice:
    'La confidencialidad de vuestros datos es muy importante. Todos los datos se guardan cifrados en un servidor en Alemania y solo la gestión de socios puede acceder a ellos.',
  posterBye: 'Un saludo,',
  posterSign: 'Vuestro Schulverein',
  flyerContribTitle: 'Cuotas y donaciones',
  flyerContrib1:
    'Nuestro Schulverein en el Gymnasium Heidberg financia su apoyo al alumnado únicamente con las cuotas de sus socios y con donaciones.',
  flyerContrib2:
    'El Schulverein del Gymnasium Heidberg está reconocido como entidad de utilidad pública. Por eso puedes deducir íntegramente tus cuotas y donaciones en la declaración de la renta.',
  flyerContactTitle: 'Contacto',
  flyerContact: 'Podéis escribirnos a esta dirección de correo:',
  flyerWelcomeTitle: 'Bienvenidos al Schulverein del Gymnasium Heidberg e.V.',
  flyerDear: 'Estimadas familias,',
  flyerWelcome1:
    'La vida escolar en el Gymnasium Heidberg es variada. Además de las clases hay cursos, actos, excursiones y viajes de estudios. Todo ello enriquece el día a día de todos nuestros niños.',
  flyerWelcome2:
    'Desde hace más de 50 años el Schulverein apoya la vida escolar en el Gymnasium Heidberg, de forma sencilla y rápida, también allí donde las normas oficiales ponen límites.',
  flyerWelcome3:
    'En las páginas siguientes encontraréis más información sobre nosotros y sobre nuestro trabajo para el alumnado del Gymnasium Heidberg.',
  flyerSign: 'Vuestro Schulverein',
  flyerServicesTitle: 'Qué hace el Schulverein',
  flyerServicesIntro:
    'Estos son algunos ejemplos actuales de cómo el Schulverein apoya la vida escolar en el Gymnasium Heidberg:',
  flyerServices: [
    'Excursiones al Klimahaus de Bremerhaven',
    'Juegos y material deportivo para el recreo activo',
    'Material y aparatos para las clases',
    'Apoyo a las actividades de tarde',
    'Financiación de clases de apoyo',
    'Financiación de fiestas escolares, por ejemplo Heidberg-Hilft',
    'Financiación del equipamiento del centro, por ejemplo zonas de asientos y el equipo de sonido del club de tecnología',
  ],
  flyerParentsTitle: 'Vuestra parte como familias en la vida escolar',
  flyerParents1:
    'Con vuestro compromiso con el Schulverein, las familias dais forma y mejoráis la vida escolar.',
  flyerParents2:
    'Como socio activo participáis directamente en el trabajo del Schulverein, también en temas concretos que os importan especialmente.',
  flyerParents3: 'Para más información, escribidnos por correo.',
  flyerParents4:
    'También podéis hacer un donativo al Schulverein y os enviaremos un certificado de donación.',
  flyerParents5:
    'Todos los ingresos se destinan al cien por cien a nuestros niños del Gymnasium Heidberg.',
  flyerParents6:
    'El Schulverein lo dirigen voluntarios y no recibe dietas ni otros beneficios. Hacienda revisa con regularidad sus gastos.',
  flyerJoinTitle: 'Hacerse socio del Schulverein',
  flyerJoin:
    'Apoyad nuestro trabajo y haceos socios del Schulverein del Gymnasium Heidberg. Así mejoráis directamente el entorno de aprendizaje de vuestro hijo o hija.',
  flyerScan: 'Escanead este código QR y haceos socios al momento. ¡Gracias por vuestra confianza!',
  flyerNotice:
    'Usad esta página con responsabilidad. Al utilizar el formulario de alta se envían correos al Schulverein. La confidencialidad de vuestros datos es muy importante. Todos los datos se guardan cifrados en un servidor en Alemania y solo la gestión de socios puede acceder a ellos.',
  flyerBye: 'Un saludo, vuestro Schulverein',
  impressum: 'Aviso legal',
  impressumClose: 'Cerrar',
  impressumLaw: 'Información conforme al artículo 5 de la Ley alemana de servicios digitales (DDG)',
  impressumEmailLabel: 'Correo electrónico',
  impressumRegister:
    'Inscrita en el registro de asociaciones del Amtsgericht Hamburg con el número VR 7922.',
  impressumRepresentative: 'Persona facultada para representar a la asociación: Mario Muja',
  impressumResponsible:
    'El contenido es responsabilidad de la junta directiva del Schulverein. Se puede contactar en schulverein@gymnasium-heidberg.de.',
  privacy: 'Protección de datos',
  privacy1:
    'El responsable es el Schulverein des Gymnasiums Heidberg e.V., Fritz-Schumacher-Allee 200, 22417 Hamburg, schulverein@gymnasium-heidberg.de.',
  privacy2:
    'Tratamos el nombre del titular de la cuenta, el correo, la cuota, el IBAN y, si el adeudo lo exige, el BIC. Es necesario para la membresía y el cobro de la cuota (artículo 6, apartado 1, letra b, del RGPD). Sin confirmación borramos la solicitud a las 48 horas. La membresía se conserva mientras dure. Los documentos de pago se guardan diez años porque lo exige el artículo 147 del código fiscal alemán (artículo 6, apartado 1, letra c, del RGPD). Para evitar abusos guardamos la dirección IP solo como valor de control (artículo 6, apartado 1, letra f, del RGPD). Para ver cómo se usa la página de ingreso, contamos las visitas, el idioma elegido, el país de la conexión y las descargas del cartel y del folleto. Para ello no guardamos la dirección IP. Borramos estos recuentos a los doce meses (artículo 6, apartado 1, letra f, del RGPD). También usamos el país de la conexión para que la página de ingreso solo pueda usarse desde Alemania. Para ello no guardamos la dirección IP. Puede oponerse a ese tratamiento.',
  privacy3:
    'Los destinatarios son la gestión de socios, el banco del adeudo, el envío de correo y el funcionamiento técnico del sitio. Los datos de los socios están en servidores en Alemania. El diseño y los símbolos vienen de este sitio. La comprobación de que una persona envía el formulario se hace en el servidor de este sitio.',
  privacy4:
    'Tiene derecho de acceso, rectificación, supresión, limitación, portabilidad y oposición. Las reclamaciones se dirigen al Comisionado de Hamburgo para la Protección de Datos y la Libertad de Información.',
});

fill('fr', 'ltr', {
  title: 'Je souhaite devenir membre du Schulverein du Gymnasium Heidberg e.V. à Hambourg.',
  intro1:
    'Remplis le formulaire. Nous t’enverrons ensuite un e-mail. Avec le lien, tu confirmes ton adresse et tu nous autorises à prélever la cotisation sur le compte indiqué.',
  intro2:
    'La protection de vos données est très importante pour nous. Tout est enregistré sous forme chiffrée et seule la gestion des membres du Schulverein peut y accéder.',
  offlineBefore:
    'Si vous ne souhaitez pas utiliser cette procédure en ligne, vous pouvez toujours remplir notre ',
  offlineLink: 'formulaire d’adhésion',
  offlineAfter:
    ' et le déposer au secrétariat de l’école. La procédure en ligne nous fait gagner un peu de travail. Merci pour votre soutien !',
  sent: 'Nous avons envoyé un e-mail à {email}. Ouvre le lien. Tu y confirmes l’adresse et le mandat de prélèvement et tu vois tes droits. Le lien est valable 48 heures. Regarde aussi dans les courriers indésirables.',
  sentAddress: 'l’adresse indiquée',
  resend: 'Renvoyer l’e-mail',
  resendBusy: 'Envoi …',
  resent: 'Nous venons de renvoyer l’e-mail à {email}. Le nouveau lien remplace le précédent.',
  resendFail: 'L’e-mail n’a pas pu être renvoyé. Réessaie plus tard.',
  resendRate:
    'L’e-mail a déjà été renvoyé plusieurs fois. Regarde aussi dans les courriers indésirables.',
  resendNone:
    'Il n’y a plus de confirmation ouverte pour cette adresse. Remplis à nouveau le formulaire.',
  limited: 'Trop de demandes ont été envoyées. Réessaie plus tard.',
  membershipTitle: 'Que signifie être membre du Schulverein ?',
  membershipBody:
    'Tu soutiens le Schulverein par une petite contribution que tu fixes toi-même et que nous prélevons une fois par an sur ton compte. Tous les enfants profitent de cet argent, qui paie par exemple des ateliers, du matériel ou des instruments. Être membre n’oblige pas à participer à nos réunions ni à prendre en charge une tâche.',
  fundingTitle: 'Que finance le Schulverein ?',
  fundingCaption: 'Les derniers soutiens',
  date: 'Date',
  purpose: 'Objet',
  legalTitle: 'Base juridique',
  legal1:
    'Article 675j, alinéa 1, du code civil allemand : un paiement n’est valable que si le payeur a donné son accord.',
  legal2:
    'Article 675f, alinéa 3, phrase 2, du code civil allemand : cet accord peut être donné à sa propre banque ou au bénéficiaire. Pour un prélèvement SEPA, il est donné à l’association. L’association transmet ensuite l’encaissement à sa banque.',
  legal3:
    'Article 5 du règlement (UE) n° 260/2012 : le payeur doit autoriser le bénéficiaire à encaisser le paiement.',
  pdf: 'Télécharger le PDF',
  flyer: 'Télécharger le dépliant',
  languageLabel: 'Langue',
  accountHolder: 'Titulaire du compte',
  accountHolderHint: 'Prénom et nom de la personne titulaire du compte.',
  nameform:
    'Indique le nom de la personne titulaire du compte. Le nom de la banque ne va pas dans ce champ.',
  email: 'Adresse e-mail',
  emailHint: 'Nous envoyons le lien de confirmation à cette adresse.',
  emailInvalid: 'Indique une adresse e-mail valide.',
  disposable:
    'Utilise une adresse e-mail durable. Les adresses jetables ne peuvent pas être confirmées.',
  contribution: 'Cotisation par année scolaire',
  otherAmount: 'Autre montant',
  amountLabel: 'Montant en euros',
  minimum: 'Indique un montant d’au moins 25 euros. Le montant est prélevé une fois par an.',
  ibanHelpLabel: 'L’IBAN',
  ibanHelp:
    'L’IBAN est le numéro de compte international. Il figure sur la carte bancaire, sur le relevé et dans la banque en ligne. Les pays SEPA que la banque peut prélever sont acceptés.',
  ibanHint: 'L’IBAN commence par le code du pays, par exemple DE, AT ou NL.',
  ibanInvalid:
    'Cet IBAN est invalide ou ne correspond pas à un pays SEPA que la banque peut prélever.',
  bicLabel: 'BIC',
  bicHint: 'Pour ce pays, la banque a aussi besoin du BIC.',
  bicInvalid: 'Le BIC comporte 8 ou 11 caractères.',
  bank: 'Banque',
  bankHelpLabel: 'La banque',
  bankHelp: 'La banque est déterminée à partir de l’IBAN.',
  bankMissing: 'Aucune banque du répertoire ne correspond à cet IBAN.',
  bankLooking: 'Recherche de la banque…',
  javascript: 'Active JavaScript pour pouvoir envoyer le formulaire.',
  angaben: 'Vérifie le titulaire, l’e-mail, la cotisation et l’IBAN.',
  submit: 'Envoyer',
  submitting: 'Envoi…',
  feedbackTitle: 'Quelque chose n’a pas fonctionné ? Envoie-nous un message. Merci beaucoup !',
  feedbackLabel: 'Message',
  feedbackSend: 'Envoyer le message',
  feedbackSending: 'Envoi…',
  feedbackThanks: 'Merci, ton message est en route.',
  feedbackEmpty: 'Écris une courte note.',
  feedbackLong: 'Raccourcis la note à 2000 caractères.',
  feedbackRate: 'Trop de messages ont été envoyés. Réessaie plus tard.',
  feedbackMail: 'Le message n’a pas pu être envoyé. Réessaie plus tard.',
  human:
    'La vérification qu’une personne envoie le formulaire a échoué. Recharge la page et réessaie.',
  rejected:
    'L’adresse e-mail / l’IBAN / le titulaire du compte est déjà enregistré comme membre. Si tu veux augmenter ou diminuer la cotisation, envoie-nous un court message à schulverein@gymnasium-heidberg.de. Nous modifierons alors le prélèvement de ton adhésion. Merci pour ta compréhension ! Laisse-nous un message ci-dessous. Nous te recontacterons.',
  checking:
    'Les données sont encore en cours de vérification. Attends un instant, puis envoie à nouveau.',
  mailFail: 'L’e-mail de confirmation n’a pas pu être envoyé. Réessaie plus tard.',
  rate: 'Trop de demandes ont été envoyées. Réessaie plus tard.',
  posterTitle: 'Devenez membre du Schulverein du Gymnasium Heidberg e.V.',
  posterHeading: 'Que signifie être membre du Schulverein ?',
  posterBody:
    'Tu soutiens le Schulverein par une petite contribution financière. Tous les enfants profitent de cet argent, qui paie par exemple des ateliers, du matériel ou des instruments.',
  posterGuarantee:
    'Nous garantissons : en tant que membre du Schulverein, tu n’as AUCUN travail à faire dans l’association.',
  posterNotice:
    'La confidentialité de vos données est très importante. Toutes les données sont enregistrées de façon chiffrée sur un serveur en Allemagne, et seule la gestion des membres peut y accéder.',
  posterBye: 'Bien à vous,',
  posterSign: 'Votre Schulverein',
  flyerContribTitle: 'Cotisations et dons',
  flyerContrib1:
    'Notre Schulverein au Gymnasium Heidberg finance son soutien aux élèves uniquement grâce aux cotisations de ses membres et aux dons.',
  flyerContrib2:
    'Le Schulverein du Gymnasium Heidberg est reconnu d’utilité publique. Vous pouvez donc déduire intégralement vos cotisations et vos dons de vos impôts.',
  flyerContactTitle: 'Contact',
  flyerContact: 'Vous pouvez nous écrire à cette adresse e-mail :',
  flyerWelcomeTitle: 'Bienvenue au Schulverein du Gymnasium Heidberg e.V.',
  flyerDear: 'Chers parents,',
  flyerWelcome1:
    'La vie scolaire au Gymnasium Heidberg est variée. Outre les cours, il y a des ateliers, des événements, des sorties et des voyages de classe. Tout cela enrichit le quotidien de tous nos enfants.',
  flyerWelcome2:
    'Depuis plus de 50 ans, le Schulverein soutient la vie scolaire au Gymnasium Heidberg, simplement et rapidement, y compris là où les règles officielles fixent des limites.',
  flyerWelcome3:
    'Les pages suivantes présentent notre association et notre travail pour les élèves du Gymnasium Heidberg.',
  flyerSign: 'Votre Schulverein',
  flyerServicesTitle: 'Ce que fait le Schulverein',
  flyerServicesIntro:
    'Voici quelques exemples actuels de la façon dont le Schulverein soutient la vie scolaire au Gymnasium Heidberg :',
  flyerServices: [
    'Sorties au Klimahaus de Bremerhaven',
    'Jeux et matériel de sport pour la récréation active',
    'Matériel et appareils pour les cours',
    'Soutien à l’accueil de l’après-midi',
    'Financement du soutien scolaire',
    'Financement de fêtes de l’école, par exemple Heidberg-Hilft',
    'Financement de l’équipement de l’école, par exemple des coins salon et la sonorisation du club technique',
  ],
  flyerParentsTitle: 'Votre part de parents dans la vie scolaire',
  flyerParents1:
    'Par votre engagement pour le Schulverein, vous, les parents, façonnez et améliorez la vie scolaire.',
  flyerParents2:
    'En tant que membre actif, vous participez directement au travail du Schulverein, y compris sur des sujets qui vous tiennent particulièrement à cœur.',
  flyerParents3: 'Pour plus d’informations, écrivez-nous.',
  flyerParents4: 'Vous pouvez aussi faire un don au Schulverein et nous vous enverrons un reçu.',
  flyerParents5: 'Toutes les recettes profitent à 100 % à nos enfants du Gymnasium Heidberg.',
  flyerParents6:
    'Le Schulverein est dirigé bénévolement et ne verse aucune indemnité ni autre avantage. Le fisc contrôle régulièrement ses dépenses.',
  flyerJoinTitle: 'Devenir membre du Schulverein',
  flyerJoin:
    'Soutenez notre travail et devenez membre du Schulverein du Gymnasium Heidberg. Vous améliorez ainsi directement le cadre d’apprentissage de votre enfant.',
  flyerScan: 'Scannez ce code QR et devenez membre tout de suite. Merci de votre confiance !',
  flyerNotice:
    'Utilisez cette page avec soin. L’utilisation du formulaire d’adhésion envoie des e-mails au Schulverein. La confidentialité de vos données est très importante. Toutes les données sont enregistrées de façon chiffrée sur un serveur en Allemagne, et seule la gestion des membres peut y accéder.',
  flyerBye: 'Bien à vous, votre Schulverein',
  impressum: 'Mentions légales',
  impressumClose: 'Fermer',
  impressumLaw:
    'Informations selon l’article 5 de la loi allemande sur les services numériques (DDG)',
  impressumEmailLabel: 'E-mail',
  impressumRegister:
    'Inscrite au registre des associations de l’Amtsgericht Hamburg sous le numéro VR 7922.',
  impressumRepresentative: 'Personne habilitée à représenter l’association : Mario Muja',
  impressumResponsible:
    'Le contenu relève de la responsabilité du comité du Schulverein. Il est joignable à l’adresse schulverein@gymnasium-heidberg.de.',
  privacy: 'Protection des données',
  privacy1:
    'Le responsable est le Schulverein des Gymnasiums Heidberg e.V., Fritz-Schumacher-Allee 200, 22417 Hambourg, schulverein@gymnasium-heidberg.de.',
  privacy2:
    'Nous traitons le nom du titulaire du compte, l’adresse e-mail, la cotisation, l’IBAN et, si le prélèvement l’exige, le BIC. C’est nécessaire pour l’adhésion et l’encaissement de la cotisation (article 6, paragraphe 1, point b, du RGPD). Sans confirmation, la demande est effacée après 48 heures. L’adhésion est conservée pendant sa durée. Les pièces de paiement sont gardées dix ans, car l’article 147 du code fiscal allemand l’exige (article 6, paragraphe 1, point c, du RGPD). Pour empêcher les abus, l’adresse IP n’est enregistrée que comme valeur de contrôle (article 6, paragraphe 1, point f, du RGPD). Pour voir comment la page d’adhésion est utilisée, nous comptons les visites, la langue choisie, le pays de la connexion et les téléchargements de l’affiche et du dépliant. Nous n’enregistrons pas l’adresse IP pour cela. Nous effaçons ces comptages après douze mois (article 6, paragraphe 1, point f, du RGPD). Nous utilisons aussi le pays de la connexion pour que la page d’adhésion ne puisse être utilisée que depuis l’Allemagne. Nous n’enregistrons pas l’adresse IP pour cela. Vous pouvez vous opposer à ce traitement.',
  privacy3:
    'Les destinataires sont la gestion des membres, la banque du prélèvement, l’envoi des e-mails et l’exploitation technique du site. Les données des membres sont sur des serveurs en Allemagne. La mise en page et les symboles viennent de ce site. La vérification qu’une personne envoie le formulaire s’exécute sur le serveur de ce site.',
  privacy4:
    'Vous avez un droit d’accès, de rectification, d’effacement, de limitation, de portabilité et d’opposition. Les réclamations s’adressent au commissaire de Hambourg à la protection des données et à la liberté d’information.',
});

fill('hi', 'ltr', {
  title: 'मैं हैम्बर्ग के Gymnasium Heidberg e.V. के Schulverein का सदस्य बनना चाहता/चाहती हूँ।',
  intro1:
    'फ़ॉर्म भरें। इसके बाद हम आपको एक ई-मेल भेजेंगे। उस लिंक से आप अपना ई-मेल पता पुष्टि करते हैं और हमें दिए गए खाते से सदस्यता राशि काटने की अनुमति देते हैं।',
  intro2:
    'आपके डेटा की सुरक्षा हमारे लिए बहुत ज़रूरी है। सब कुछ एन्क्रिप्ट करके रखा जाता है और केवल Schulverein की सदस्यता टीम ही उसे देख सकती है।',
  offlineBefore: 'यदि आप यह ऑनलाइन प्रक्रिया नहीं अपनाना चाहते हैं, तो आप हमारा ',
  offlineLink: 'सदस्यता फ़ॉर्म',
  offlineAfter:
    ' भरकर स्कूल के सचिवालय में जमा कर सकते हैं। ऑनलाइन प्रक्रिया से हमारा थोड़ा काम बचता है। आपके सहयोग के लिए धन्यवाद!',
  sent: 'हमने {email} पर एक ई-मेल भेज दिया है। उसमें दिया लिंक खोलें। वहाँ आप पता और डेबिट आदेश की पुष्टि करते हैं और अपने अधिकार पढ़ते हैं। लिंक 48 घंटे तक वैध है। स्पैम फ़ोल्डर भी देखें।',
  sentAddress: 'दिए गए पते',
  resend: 'ई-मेल फिर भेजें',
  resendBusy: 'भेजा जा रहा है …',
  resent: 'हमने ई-मेल अभी फिर {email} पर भेज दिया है। नया लिंक पिछले लिंक की जगह लेता है।',
  resendFail: 'ई-मेल फिर नहीं भेजा जा सका। कृपया बाद में फिर कोशिश करें।',
  resendRate: 'ई-मेल पहले ही कई बार फिर भेजा जा चुका है। स्पैम फ़ोल्डर भी देखें।',
  resendNone: 'इस पते के लिए कोई खुली पुष्टि नहीं बची है। कृपया फ़ॉर्म फिर भरें।',
  limited: 'बहुत अधिक अनुरोध भेजे जा चुके हैं। कृपया बाद में फिर कोशिश करें।',
  membershipTitle: 'Schulverein की सदस्यता का क्या अर्थ है?',
  membershipBody:
    'आप Schulverein को एक छोटी राशि से सहारा देते हैं, जिसे आप खुद तय करते हैं और जिसे हम साल में एक बार आपके खाते से काटते हैं। इस पैसे से सभी बच्चों को लाभ होता है, जैसे कार्यशालाएँ, सामग्री या वाद्ययंत्र। सदस्यता से बैठकों में आना या कोई काम लेना ज़रूरी नहीं होता।',
  fundingTitle: 'Schulverein किसके लिए पैसा देता है?',
  fundingCaption: 'हाल की सहायता',
  date: 'तारीख',
  purpose: 'उद्देश्य',
  legalTitle: 'कानूनी आधार',
  legal1:
    'जर्मन नागरिक संहिता की धारा 675j अनुच्छेद 1: भुगतान तभी मान्य है जब भुगतान करने वाले ने सहमति दी हो।',
  legal2:
    'जर्मन नागरिक संहिता की धारा 675f अनुच्छेद 3 वाक्य 2: यह सहमति अपने बैंक को या पाने वाले को दी जा सकती है। SEPA डेबिट में यह संघ को दी जाती है। संघ इसके बाद वसूली अपने बैंक को सौंपता है।',
  legal3:
    'विनियम (EU) संख्या 260/2012 का अनुच्छेद 5: भुगतान करने वाले को पाने वाले को राशि काटने की अनुमति देनी होती है।',
  pdf: 'PDF डाउनलोड करें',
  flyer: 'फ़्लायर डाउनलोड करें',
  languageLabel: 'भाषा',
  accountHolder: 'खाताधारक',
  accountHolderHint: 'जिस व्यक्ति का खाता है, उसका नाम लिखें।',
  nameform: 'कृपया उस व्यक्ति का नाम लिखें, जिसका खाता है। बैंक का नाम इस जगह नहीं आता।',
  email: 'ई-मेल पता',
  emailHint: 'पुष्टि का लिंक हम इसी पते पर भेजते हैं।',
  emailInvalid: 'कृपया एक मान्य ई-मेल पता लिखें।',
  disposable: 'कृपया स्थायी ई-मेल पता दें। अस्थायी पते की पुष्टि नहीं हो सकती।',
  contribution: 'प्रति स्कूल वर्ष योगदान',
  otherAmount: 'अन्य राशि',
  amountLabel: 'यूरो में राशि',
  minimum: 'कृपया कम से कम 25 यूरो की राशि लिखें। राशि साल में एक बार काटी जाती है।',
  ibanHelpLabel: 'IBAN क्या है',
  ibanHelp:
    'IBAN अंतरराष्ट्रीय खाता संख्या है। यह बैंक कार्ड, स्टेटमेंट और ऑनलाइन बैंकिंग में मिलती है। वे SEPA देश मान्य हैं जिनसे बैंक डायरेक्ट डेबिट ले सकता है।',
  ibanHint: 'IBAN देश कोड से शुरू होती है, जैसे DE, AT या NL।',
  ibanInvalid: 'यह IBAN अमान्य है या ऐसे SEPA देश की नहीं है जिससे बैंक डायरेक्ट डेबिट ले सकता है।',
  bicLabel: 'BIC',
  bicHint: 'इस देश के लिए बैंक को IBAN के साथ BIC भी चाहिए।',
  bicInvalid: 'BIC में 8 या 11 अक्षर होते हैं।',
  bank: 'बैंक',
  bankHelpLabel: 'बैंक',
  bankHelp: 'बैंक IBAN से पता चलता है।',
  bankMissing: 'इस IBAN के लिए निर्देशिका में कोई बैंक नहीं है।',
  bankLooking: 'बैंक खोजा जा रहा है…',
  javascript: 'फ़ॉर्म भेजने के लिए JavaScript चालू करें।',
  angaben: 'कृपया खाताधारक, ई-मेल, योगदान और IBAN जाँचें।',
  submit: 'विवरण भेजें',
  submitting: 'भेजा जा रहा है…',
  feedbackTitle: 'कुछ काम नहीं किया? कृपया हमें लिखें। बहुत धन्यवाद!',
  feedbackLabel: 'प्रतिक्रिया',
  feedbackSend: 'प्रतिक्रिया भेजें',
  feedbackSending: 'भेजा जा रहा है…',
  feedbackThanks: 'धन्यवाद, आपकी प्रतिक्रिया भेज दी गई है।',
  feedbackEmpty: 'कृपया एक छोटा नोट लिखें।',
  feedbackLong: 'नोट को 2000 अक्षरों तक छोटा करें।',
  feedbackRate: 'बहुत अधिक नोट भेजे जा चुके हैं। बाद में कोशिश करें।',
  feedbackMail: 'प्रतिक्रिया नहीं भेजी जा सकी। बाद में कोशिश करें।',
  human: 'यह जाँच असफल रही कि फ़ॉर्म कोई व्यक्ति भेज रहा है। पृष्ठ फिर से खोलें और दोबारा कोशिश करें।',
  rejected:
    'ई-मेल पता / IBAN / खाताधारक पहले से सदस्य के रूप में दर्ज है। यदि आप सदस्यता शुल्क बढ़ाना या घटाना चाहते हैं, तो schulverein@gymnasium-heidberg.de पर एक छोटा ई-मेल लिखें। फिर हम आपकी सदस्यता की डायरेक्ट डेबिट उसी के अनुसार बदल देंगे। समझने के लिए धन्यवाद! नीचे प्रतिक्रिया छोड़ें। फिर हम आपसे फिर संपर्क करेंगे।',
  checking: 'विवरण अभी जाँचे जा रहे हैं। थोड़ी देर रुककर फिर भेजें।',
  mailFail: 'पुष्टि का ई-मेल नहीं भेजा जा सका। बाद में कोशिश करें।',
  rate: 'बहुत अधिक अनुरोध भेजे जा चुके हैं। बाद में कोशिश करें।',
  posterTitle: 'Gymnasium Heidberg e.V. के Schulverein के सदस्य बनें',
  posterHeading: 'Schulverein की सदस्यता का क्या अर्थ है?',
  posterBody:
    'आप Schulverein को एक छोटी राशि से सहारा देते हैं। इस पैसे से सभी बच्चों को लाभ होता है, जैसे कार्यशालाएँ, सामग्री या वाद्य यंत्र।',
  posterGuarantee: 'हम गारंटी देते हैं: Schulverein के सदस्य के रूप में आपको संघ में कोई काम नहीं करना है।',
  posterNotice:
    'आपके डेटा की गोपनीयता बहुत ज़रूरी है। सारा डेटा जर्मनी के सर्वर पर एन्क्रिप्ट होकर रहता है और केवल सदस्यता टीम उसे देख सकती है।',
  posterBye: 'शुभकामनाओं सहित,',
  posterSign: 'आपका Schulverein',
  flyerContribTitle: 'योगदान और दान',
  flyerContrib1:
    'Gymnasium Heidberg का Schulverein विद्यार्थियों की सहायता केवल सदस्यों के योगदान और दान से करता है।',
  flyerContrib2:
    'Schulverein को सार्वजनिक हित की संस्था माना गया है। इसलिए आप अपना योगदान और दान कर में पूरा काट सकते हैं।',
  flyerContactTitle: 'संपर्क',
  flyerContact: 'आप हमें इस ई-मेल पते पर लिख सकते हैं:',
  flyerWelcomeTitle: 'Gymnasium Heidberg e.V. के Schulverein में आपका स्वागत है',
  flyerDear: 'प्रिय अभिभावक,',
  flyerWelcome1:
    'Gymnasium Heidberg का स्कूल जीवन विविध है। पढ़ाई के साथ कोर्स, कार्यक्रम, भ्रमण और कक्षा यात्राएँ होती हैं। इससे सभी बच्चों का स्कूल जीवन समृद्ध होता है।',
  flyerWelcome2:
    'पिछले 50 वर्षों से Schulverein Gymnasium Heidberg के स्कूल जीवन की सहायता सरल और तेज़ी से करता है, खासकर वहाँ जहाँ आधिकारिक नियम सीमा लगाते हैं।',
  flyerWelcome3:
    'अगले पृष्ठों पर आप हमारे बारे में और Gymnasium Heidberg के विद्यार्थियों के लिए हमारे काम के बारे में और पढ़ सकते हैं।',
  flyerSign: 'आपका Schulverein',
  flyerServicesTitle: 'Schulverein क्या करता है',
  flyerServicesIntro:
    'कुछ वर्तमान उदाहरण, कैसे Schulverein Gymnasium Heidberg के स्कूल जीवन की सहायता करता है:',
  flyerServices: [
    'ब्रेमरहाफ़ेन के Klimahaus की यात्राएँ',
    'सक्रिय अवकाश के लिए खेल और खेल सामग्री',
    'कक्षा के लिए सामग्री और उपकरण',
    'दोपहर की देखभाल में सहायता',
    'ट्यूशन का खर्च',
    'स्कूल समारोहों का खर्च, जैसे Heidberg-Hilft',
    'स्कूल की सामग्री का खर्च, जैसे बैठने की जगह और तकनीक समूह का साउंड सिस्टम',
  ],
  flyerParentsTitle: 'स्कूल जीवन में अभिभावकों की भूमिका',
  flyerParents1: 'Schulverein के लिए आपकी भागीदारी स्कूल जीवन को आकार देती है और बेहतर बनाती है।',
  flyerParents2:
    'सक्रिय सदस्य के रूप में आप Schulverein के काम में सीधे शामिल होते हैं, उन विषयों में भी जो आपको विशेष रूप से प्रिय हों।',
  flyerParents3: 'अधिक जानकारी के लिए हमें ई-मेल लिखें।',
  flyerParents4: 'आप Schulverein को दान भी कर सकते हैं। हम आपको दान रसीद भेजेंगे।',
  flyerParents5: 'सारी आय पूरी तरह Gymnasium Heidberg के बच्चों के लिए होती है।',
  flyerParents6:
    'Schulverein स्वयंसेवकों द्वारा चलाया जाता है और कोई भत्ता या अन्य लाभ नहीं लेता। कर कार्यालय उसके खर्च की नियमित जाँच करता है।',
  flyerJoinTitle: 'Schulverein के सदस्य बनें',
  flyerJoin:
    'हमारे काम का साथ दें और Gymnasium Heidberg के Schulverein के सदस्य बनें। इससे आप अपने बच्चे के सीखने के माहौल को सीधे बेहतर बनाते हैं।',
  flyerScan: 'यह QR कोड स्कैन करें और तुरंत सदस्य बनें। आपके भरोसे के लिए धन्यवाद!',
  flyerNotice:
    'इस पृष्ठ का उपयोग ज़िम्मेदारी से करें। सदस्यता फ़ॉर्म से Schulverein को ई-मेल भेजे जाते हैं। आपके डेटा की गोपनीयता बहुत ज़रूरी है। सारा डेटा जर्मनी के सर्वर पर एन्क्रिप्ट होकर रहता है और केवल सदस्यता टीम उसे देख सकती है।',
  flyerBye: 'शुभकामनाओं सहित, आपका Schulverein',
  impressum: 'कानूनी सूचना',
  impressumClose: 'बंद करें',
  impressumLaw: 'जर्मन डिजिटल सेवा अधिनियम (DDG) की धारा 5 के अनुसार जानकारी',
  impressumEmailLabel: 'ई-मेल',
  impressumRegister: 'Amtsgericht Hamburg के संघ रजिस्टर में VR 7922 के अंतर्गत पंजीकृत।',
  impressumRepresentative: 'संघ का प्रतिनिधित्व करने के लिए अधिकृत: Mario Muja',
  impressumResponsible:
    'इस सामग्री के लिए Schulverein की कार्यकारिणी जिम्मेदार है। उनसे schulverein@gymnasium-heidberg.de पर संपर्क किया जा सकता है।',
  privacy: 'डेटा संरक्षण',
  privacy1:
    'जिम्मेदार है Schulverein des Gymnasiums Heidberg e.V., Fritz-Schumacher-Allee 200, 22417 Hamburg, schulverein@gymnasium-heidberg.de.',
  privacy2:
    'हम खाताधारक का नाम, ई-मेल, अंशदान, IBAN और, जहाँ डेबिट के लिए ज़रूरी हो, BIC संसाधित करते हैं। यह सदस्यता और अंशदान वसूली के लिए आवश्यक है (GDPR अनुच्छेद 6(1)(b))। बिना पुष्टि के आवेदन 48 घंटे बाद मिट जाता है। सदस्यता उसके दौरान रहती है। भुगतान रिकॉर्ड दस वर्ष रखे जाते हैं, क्योंकि जर्मन कर संहिता की धारा 147 यह माँगती है (GDPR अनुच्छेद 6(1)(c))। दुरुपयोग रोकने के लिए IP पता केवल जाँच-मान के रूप में रहता है (GDPR अनुच्छेद 6(1)(f))। यह देखने के लिए कि प्रवेश पृष्ठ कैसे उपयोग होता है, हम विज़िट, चुनी गई भाषा, कनेक्शन का देश और पोस्टर तथा फ़्लायर के डाउनलोड गिनते हैं। इसके लिए हम IP पता नहीं रखते। यह गिनती बारह महीने बाद मिटा दी जाती है (GDPR अनुच्छेद 6(1)(f))। कनेक्शन का देश हम इसलिए भी उपयोग करते हैं कि प्रवेश पृष्ठ केवल जर्मनी से उपयोग हो सके। इसके लिए हम IP पता नहीं रखते। आप इस प्रसंस्करण पर आपत्ति कर सकते हैं।',
  privacy3:
    'प्राप्तकर्ता हैं सदस्यता टीम, डेबिट का बैंक, ई-मेल सेवा और वेबसाइट का तकनीकी संचालन। सदस्यता के आंकड़े जर्मनी के सर्वरों पर हैं। रूप और चिह्न इसी वेबसाइट से आते हैं। यह जाँच कि कोई व्यक्ति फ़ॉर्म भेज रहा है, इस वेबसाइट के सर्वर पर होती है।',
  privacy4:
    'आपको पहुँच, सुधार, मिटाने, सीमित करने, डेटा पोर्टेबिलिटी और आपत्ति का अधिकार है। शिकायत हैम्बर्ग के डेटा संरक्षण आयुक्त के पास की जा सकती है।',
});

fill('bn', 'ltr', {
  title: 'আমি হামবুর্গের Gymnasium Heidberg e.V.-এর Schulverein-এর সদস্য হতে চাই।',
  intro1:
    'ফর্মটি পূরণ করুন। তারপর আমরা আপনাকে একটি ইমেল পাঠাব। সেই লিংকে আপনি ইমেল ঠিকানা নিশ্চিত করেন এবং দেওয়া অ্যাকাউন্ট থেকে সদস্য ফি কাটার অনুমতি দেন।',
  intro2:
    'আপনাদের তথ্যের সুরক্ষা আমাদের কাছে খুব গুরুত্বপূর্ণ। সবকিছু এনক্রিপ্ট করে রাখা হয় এবং শুধু Schulverein-এর সদস্য দলই তা দেখতে পারে।',
  offlineBefore: 'আপনি যদি এই অনলাইন পদ্ধতি ব্যবহার করতে না চান, তাহলে আপনি আমাদের ',
  offlineLink: 'সদস্যপদ ফর্ম',
  offlineAfter:
    ' পূরণ করে স্কুলের সচিবালয়ে জমা দিতে পারেন। অনলাইন পদ্ধতিতে আমাদের কিছু কাজ বেঁচে যায়। আপনার সহায়তার জন্য ধন্যবাদ!',
  sent: 'আমরা {email}-এ একটি ইমেল পাঠিয়েছি। লিংকটি খুলুন। সেখানে আপনি ঠিকানা ও ডেবিট অনুমতি নিশ্চিত করেন এবং আপনার অধিকার দেখেন। লিংকটি ৪৮ ঘণ্টা কার্যকর। স্প্যাম ফোল্ডারও দেখুন।',
  sentAddress: 'দেওয়া ঠিকানা',
  resend: 'ইমেল আবার পাঠান',
  resendBusy: 'পাঠানো হচ্ছে …',
  resent: 'আমরা ইমেলটি এইমাত্র আবার {email}-এ পাঠিয়েছি। নতুন লিংক আগের লিংকটি প্রতিস্থাপন করে।',
  resendFail: 'ইমেল আবার পাঠানো যায়নি। পরে আবার চেষ্টা করুন।',
  resendRate: 'ইমেলটি ইতিমধ্যে কয়েকবার আবার পাঠানো হয়েছে। স্প্যাম ফোল্ডারও দেখুন।',
  resendNone: 'এই ঠিকানার জন্য আর কোনো খোলা নিশ্চিতকরণ নেই। অনুগ্রহ করে ফর্ম আবার পূরণ করুন।',
  limited: 'অনেক বেশি অনুরোধ পাঠানো হয়েছে। পরে আবার চেষ্টা করুন।',
  membershipTitle: 'Schulverein-এর সদস্যপদ মানে কী?',
  membershipBody:
    'আপনি নিজে যে ছোট অর্থ ঠিক করেন, তা দিয়ে Schulverein-কে সহায়তা করেন। আমরা সেটি বছরে একবার আপনার অ্যাকাউন্ট থেকে কাটি। এই টাকায় সব শিশুর উপকার হয়, যেমন কর্মশালা, উপকরণ বা বাদ্যযন্ত্র। সদস্যপদে সভায় আসা বা কোনো দায়িত্ব নেওয়া বাধ্যতামূলক নয়।',
  fundingTitle: 'Schulverein কী খরচ করে?',
  fundingCaption: 'সাম্প্রতিক সহায়তা',
  date: 'তারিখ',
  purpose: 'উদ্দেশ্য',
  legalTitle: 'আইনি ভিত্তি',
  legal1: 'জার্মান দেওয়ানি বিধির ধারা 675j অনুচ্ছেদ ১: প্রদানকারী সম্মতি দিলে তবেই একটি পেমেন্ট বৈধ।',
  legal2:
    'ধারা 675f অনুচ্ছেদ ৩ বাক্য ২: এই সম্মতি নিজের ব্যাংক বা গ্রহীতাকে দেওয়া যায়। SEPA ডেবিটে এটি সংগঠনকে দেওয়া হয়। সংগঠন তারপর আদায় নিজের ব্যাংকে পাঠায়।',
  legal3: 'নিয়ম (EU) নং 260/2012-এর অনুচ্ছেদ ৫: প্রদানকারীকে গ্রহীতাকে টাকা কাটার অনুমতি দিতে হয়।',
  pdf: 'PDF ডাউনলোড',
  flyer: 'ফ্লায়ার ডাউনলোড',
  languageLabel: 'ভাষা',
  accountHolder: 'অ্যাকাউন্টধারী',
  accountHolderHint: 'যার অ্যাকাউন্ট, তার নাম লিখুন।',
  nameform: 'অ্যাকাউন্ট যার, তার নাম লিখুন। ব্যাংকের নাম এখানে লিখবেন না।',
  email: 'ইমেল ঠিকানা',
  emailHint: 'নিশ্চিতকরণের লিংক আমরা এই ঠিকানায় পাঠাই।',
  emailInvalid: 'একটি বৈধ ইমেল ঠিকানা লিখুন।',
  disposable: 'একটি স্থায়ী ইমেল ঠিকানা ব্যবহার করুন। সাময়িক ঠিকানা নিশ্চিত করা যায় না।',
  contribution: 'প্রতি স্কুলবছরে চাঁদা',
  otherAmount: 'অন্য পরিমাণ',
  amountLabel: 'ইউরোতে পরিমাণ',
  minimum: 'কমপক্ষে ২৫ ইউরো লিখুন। পরিমাণ বছরে একবার কাটা হয়।',
  ibanHelpLabel: 'IBAN কী',
  ibanHelp:
    'IBAN আন্তর্জাতিক অ্যাকাউন্ট নম্বর। এটি ব্যাংক কার্ড, স্টেটমেন্ট ও অনলাইন ব্যাংকিংয়ে থাকে। যে SEPA দেশ থেকে ব্যাংক সরাসরি ডেবিট নিতে পারে, সেগুলো গৃহীত।',
  ibanHint: 'IBAN দেশের কোড দিয়ে শুরু, যেমন DE, AT বা NL।',
  ibanInvalid: 'এই IBAN বৈধ নয়, বা এটি এমন SEPA দেশের নয় যেখান থেকে ব্যাংক সরাসরি ডেবিট নিতে পারে।',
  bicLabel: 'BIC',
  bicHint: 'এই দেশের জন্য ব্যাংকের IBAN-এর সঙ্গে BICও লাগে।',
  bicInvalid: 'BIC-এ ৮ বা ১১টি অক্ষর থাকে।',
  bank: 'ব্যাংক',
  bankHelpLabel: 'ব্যাংক',
  bankHelp: 'ব্যাংক IBAN থেকে বোঝা যায়।',
  bankMissing: 'এই IBAN-এর জন্য তালিকায় কোনো ব্যাংক নেই।',
  bankLooking: 'ব্যাংক খোঁজা হচ্ছে…',
  javascript: 'ফর্ম পাঠাতে JavaScript চালু করুন।',
  angaben: 'অ্যাকাউন্টধারী, ইমেল, চাঁদা ও IBAN পরীক্ষা করুন।',
  submit: 'তথ্য পাঠান',
  submitting: 'পাঠানো হচ্ছে…',
  feedbackTitle: 'কিছু কাজ করেনি? আমাদের লিখুন। অনেক ধন্যবাদ!',
  feedbackLabel: 'মতামত',
  feedbackSend: 'মতামত পাঠান',
  feedbackSending: 'পাঠানো হচ্ছে…',
  feedbackThanks: 'ধন্যবাদ, আপনার মতামত পাঠানো হয়েছে।',
  feedbackEmpty: 'একটি ছোট নোট লিখুন।',
  feedbackLong: 'নোট ২০০০ অক্ষরের মধ্যে আনুন।',
  feedbackRate: 'অনেক বেশি নোট পাঠানো হয়েছে। পরে চেষ্টা করুন।',
  feedbackMail: 'মতামত পাঠানো যায়নি। পরে চেষ্টা করুন।',
  human: 'একজন মানুষ ফর্ম পাঠাচ্ছেন কি না, সেই পরীক্ষা ব্যর্থ হয়েছে। পাতা আবার খুলে চেষ্টা করুন।',
  rejected:
    'ইমেল ঠিকানা / IBAN / অ্যাকাউন্টধারী ইতিমধ্যে সদস্য হিসেবে নথিভুক্ত। চাঁদা বাড়াতে বা কমাতে চাইলে schulverein@gymnasium-heidberg.de-তে একটি ছোট ইমেল লিখুন। তারপর আমরা আপনার সদস্যতার ডেবিট সেই অনুযায়ী বদলে দেব। বোঝার জন্য ধন্যবাদ! নিচে একটি মতামত রাখুন। তারপর আমরা আবার যোগাযোগ করব।',
  checking: 'তথ্য এখনও পরীক্ষা হচ্ছে। একটু অপেক্ষা করে আবার পাঠান।',
  mailFail: 'নিশ্চিতকরণের ইমেল পাঠানো যায়নি। পরে চেষ্টা করুন।',
  rate: 'অনেক বেশি অনুরোধ পাঠানো হয়েছে। পরে চেষ্টা করুন।',
  posterTitle: 'Gymnasium Heidberg e.V.-এর Schulverein-এর সদস্য হন',
  posterHeading: 'Schulverein-এর সদস্যপদ মানে কী?',
  posterBody:
    'আপনি একটি ছোট অর্থ দিয়ে Schulverein-কে সহায়তা করেন। এই টাকায় সব শিশুর উপকার হয়, যেমন কর্মশালা, সামগ্রী বা বাদ্যযন্ত্র।',
  posterGuarantee:
    'আমরা গ্যারান্টি দিই: Schulverein-এর সদস্য হিসেবে আপনাকে সংগে কোনো কাজ করতে হবে না।',
  posterNotice:
    'আপনাদের তথ্যের গোপনীয়তা খুব গুরুত্বপূর্ণ। সব তথ্য জার্মানির সার্ভারে এনক্রিপ্ট থাকে এবং শুধু সদস্য দল তা দেখতে পারে।',
  posterBye: 'শুভেচ্ছান্তে,',
  posterSign: 'আপনাদের Schulverein',
  flyerContribTitle: 'চাঁদা ও অনুদান',
  flyerContrib1:
    'Gymnasium Heidberg-এর Schulverein শিক্ষার্থীদের সহায়তা শুধু সদস্যদের চাঁদা ও অনুদান থেকে চালায়।',
  flyerContrib2:
    'Schulverein জনস্বার্থের প্রতিষ্ঠান হিসেবে স্বীকৃত। তাই চাঁদা ও অনুদান কর থেকে পুরো কাটা যায়।',
  flyerContactTitle: 'যোগাযোগ',
  flyerContact: 'আমাদের এই ইমেল ঠিকানায় লিখতে পারেন:',
  flyerWelcomeTitle: 'Gymnasium Heidberg e.V.-এর Schulverein-এ স্বাগতম',
  flyerDear: 'প্রিয় অভিভাবক,',
  flyerWelcome1:
    'Gymnasium Heidberg-এর স্কুলজীবন বৈচিত্র্যময়। ক্লাসের পাশাপাশি কোর্স, অনুষ্ঠান, ভ্রমণ ও শ্রেণিভ্রমণ হয়। এতে সব শিশুর স্কুলজীবন সমৃদ্ধ হয়।',
  flyerWelcome2:
    '৫০ বছরেরও বেশি সময় ধরে Schulverein Gymnasium Heidberg-এর স্কুলজীবন সহজ ও দ্রুত সহায়তা করে, বিশেষ করে যেখানে সরকারি নিয়ম সীমা দেয়।',
  flyerWelcome3:
    'পরের পাতায় আমাদের এবং Gymnasium Heidberg-এর শিক্ষার্থীদের জন্য আমাদের কাজ সম্পর্কে আরও জানতে পারবেন।',
  flyerSign: 'আপনাদের Schulverein',
  flyerServicesTitle: 'Schulverein কী করে',
  flyerServicesIntro:
    'Schulverein কীভাবে Gymnasium Heidberg-এর স্কুলজীবন সহায়তা করে, তার কিছু উদাহরণ:',
  flyerServices: [
    'ব্রেমারহাফেনের Klimahaus-এ ভ্রমণ',
    'সক্রিয় বিরতির জন্য খেলা ও ক্রীড়াসামগ্রী',
    'ক্লাসের জন্য উপকরণ ও যন্ত্র',
    'বিকেলের যত্নে সহায়তা',
    'টিউশনের খরচ',
    'স্কুল অনুষ্ঠানের খরচ, যেমন Heidberg-Hilft',
    'স্কুলের সরঞ্জামের খরচ, যেমন বসার জায়গা ও প্রযুক্তি দলের শব্দযন্ত্র',
  ],
  flyerParentsTitle: 'স্কুলজীবনে অভিভাবকদের ভূমিকা',
  flyerParents1: 'Schulverein-এ আপনাদের অংশগ্রহণ স্কুলজীবনকে গড়ে তোলে ও উন্নত করে।',
  flyerParents2:
    'সক্রিয় সদস্য হিসেবে আপনি Schulverein-এর কাজে সরাসরি যুক্ত হন, যেসব বিষয় আপনার কাছে বিশেষ গুরুত্বপূর্ণ সেগুলোতেও।',
  flyerParents3: 'আরও তথ্যের জন্য আমাদের ইমেল করুন।',
  flyerParents4: 'আপনি Schulverein-কে অনুদানও দিতে পারেন। আমরা একটি রসিদ পাঠাব।',
  flyerParents5: 'সব আয় পুরোপুরি Gymnasium Heidberg-এর শিশুদের জন্য।',
  flyerParents6:
    'Schulverein স্বেচ্ছাসেবকরা চালান এবং কোনো ভাতা বা সুবিধা নেন না। কর দপ্তর নিয়মিত খরচ পরীক্ষা করে।',
  flyerJoinTitle: 'Schulverein-এর সদস্য হন',
  flyerJoin:
    'আমাদের কাজকে সহায়তা করুন এবং Gymnasium Heidberg-এর Schulverein-এর সদস্য হন। এতে আপনি সন্তানের শেখার পরিবেশ সরাসরি উন্নত করেন।',
  flyerScan: 'এই QR কোড স্ক্যান করে এখনই সদস্য হন। আপনার বিশ্বাসের জন্য ধন্যবাদ!',
  flyerNotice:
    'এই পাতা দায়িত্বের সঙ্গে ব্যবহার করুন। সদস্য ফর্ম ব্যবহার করলে Schulverein-কে ইমেল যায়। তথ্যের গোপনীয়তা খুব গুরুত্বপূর্ণ। সব তথ্য জার্মানির সার্ভারে এনক্রিপ্ট থাকে এবং শুধু সদস্য দল তা দেখতে পারে।',
  flyerBye: 'শুভেচ্ছান্তে, আপনাদের Schulverein',
  impressum: 'আইনি তথ্য',
  impressumClose: 'বন্ধ করুন',
  impressumLaw: 'জার্মান ডিজিটাল সেবা আইন (DDG) এর ধারা ৫ অনুসারে তথ্য',
  impressumEmailLabel: 'ইমেল',
  impressumRegister: 'Amtsgericht Hamburg-এর সমিতি নিবন্ধনে VR 7922 নম্বরে নিবন্ধিত।',
  impressumRepresentative: 'সংগঠনের প্রতিনিধিত্বের অধিকারী: Mario Muja',
  impressumResponsible:
    'এই বিষয়বস্তুর জন্য Schulverein-এর কার্যনির্বাহী কমিটি দায়ী। তাদের সঙ্গে schulverein@gymnasium-heidberg.de ঠিকানায় যোগাযোগ করা যায়।',
  privacy: 'তথ্য সুরক্ষা',
  privacy1:
    'দায়িত্বে আছে Schulverein des Gymnasiums Heidberg e.V., Fritz-Schumacher-Allee 200, 22417 Hamburg, schulverein@gymnasium-heidberg.de।',
  privacy2:
    'আমরা অ্যাকাউন্টধারীর নাম, ইমেল, চাঁদা, IBAN এবং ডেবিটের জন্য প্রয়োজন হলে BIC প্রক্রিয়া করি। এটি সদস্যপদ ও চাঁদা আদায়ের জন্য দরকার (GDPR অনুচ্ছেদ 6(1)(b))। নিশ্চিত না হলে আবেদন ৪৮ ঘণ্টা পর মুছে যায়। সদস্যপদ তার মেয়াদজুড়ে থাকে। পেমেন্ট নথি দশ বছর রাখা হয়, কারণ জার্মান করবিধির ধারা ১৪৭ তা চায় (GDPR অনুচ্ছেদ 6(1)(c))। অপব্যবহার ঠেকাতে IP ঠিকানা শুধু যাচাই-মান হিসেবে থাকে (GDPR অনুচ্ছেদ 6(1)(f))। যোগদানের পাতা কীভাবে ব্যবহৃত হয় তা দেখতে আমরা ভিজিট, বেছে নেওয়া ভাষা, সংযোগের দেশ এবং পোস্টার ও ফ্লায়ারের ডাউনলোড গণনা করি। এর জন্য আমরা IP ঠিকানা রাখি না। এই গণনা বারো মাস পর মুছে যায় (GDPR অনুচ্ছেদ 6(1)(f))। সংযোগের দেশ আমরা এ জন্যও ব্যবহার করি যাতে যোগদানের পাতা শুধু জার্মানি থেকে ব্যবহার করা যায়। এর জন্য আমরা IP ঠিকানা রাখি না। আপনি এই প্রক্রিয়াকরণে আপত্তি করতে পারেন।',
  privacy3:
    'গ্রহীতা হলেন সদস্য দল, ডেবিটের ব্যাংক, ইমেল সেবা এবং ওয়েবসাইটের প্রযুক্তিগত পরিচালনা। সদস্যদের তথ্য জার্মানির সার্ভারে থাকে। নকশা ও চিহ্ন এই ওয়েবসাইট থেকে আসে। একজন মানুষ ফর্ম পাঠাচ্ছে কিনা, সেই পরীক্ষা এই ওয়েবসাইটের সার্ভারে চলে।',
  privacy4:
    'আপনার অধিকার আছে তথ্য দেখা, সংশোধন, মুছে ফেলা, সীমিত করা, ডেটা বহন এবং আপত্তির। অভিযোগ হামবুর্গের তথ্য সুরক্ষা কমিশনারের কাছে করা যায়।',
});

fill('ar', 'rtl', {
  title: 'أود أن أصبح عضوًا في Schulverein التابع لـ Gymnasium Heidberg e.V. في هامبورغ.',
  intro1:
    'املأ النموذج. بعدها نرسل إليك رسالة بريد. بالرابط تؤكد عنوان بريدك وتسمح لنا بخصم اشتراك العضوية من الحساب الذي تدخله.',
  intro2:
    'حماية بياناتكم مهمة جدًا لنا. يُحفظ كل شيء مشفّرًا، ولا تصل إليه إلا إدارة الأعضاء في Schulverein.',
  offlineBefore: 'إذا كنتم لا ترغبون في استخدام هذا الإجراء عبر الإنترنت، يمكنكم الاستمرار في ملء ',
  offlineLink: 'نموذج العضوية',
  offlineAfter:
    ' وتسليمه في سكرتارية المدرسة. الإجراء عبر الإنترنت يوفر علينا بعض العمل. شكرًا لدعمكم!',
  sent: 'أرسلنا رسالة إلى {email}. افتح الرابط فيها. هناك تؤكد العنوان وتفويض الخصم وترى حقوقك. الرابط صالح لمدة 48 ساعة. انظر أيضًا في مجلد الرسائل غير المرغوب فيها.',
  sentAddress: 'العنوان الذي أدخلته',
  resend: 'أرسل الرسالة مرة أخرى',
  resendBusy: 'جارٍ الإرسال …',
  resent: 'أرسلنا الرسالة للتو مرة أخرى إلى {email}. الرابط الجديد يحل محل الرابط السابق.',
  resendFail: 'تعذر إرسال الرسالة مرة أخرى. حاول لاحقًا.',
  resendRate: 'أُرسلت الرسالة مرة أخرى عدة مرات. انظر أيضًا في مجلد الرسائل غير المرغوب فيها.',
  resendNone: 'لم يعد هناك تأكيد مفتوح لهذا العنوان. يرجى ملء النموذج مرة أخرى.',
  limited: 'أُرسلت طلبات كثيرة. حاول مرة أخرى لاحقًا.',
  membershipTitle: 'ماذا تعني العضوية في Schulverein؟',
  membershipBody:
    'تدعم Schulverein بمبلغ صغير تحدده أنت، ونخصمه من حسابك مرة في السنة. يستفيد كل الأطفال من هذا المال، الذي يُدفع به مثلًا للورش والمواد والآلات. العضوية لا تلزمك بحضور اجتماعاتنا أو بتولي أي مهمة.',
  fundingTitle: 'ماذا يموّل Schulverein؟',
  fundingCaption: 'أحدث المساعدات',
  date: 'التاريخ',
  purpose: 'الغرض',
  legalTitle: 'الأساس القانوني',
  legal1: 'المادة 675j الفقرة 1 من القانون المدني الألماني: لا يصح الدفع إلا إذا وافق الدافع.',
  legal2:
    'المادة 675f الفقرة 3 الجملة 2: يمكن إعطاء هذه الموافقة لمصرفك أو للمستفيد. في خصم SEPA تُعطى للجمعية. ثم تحيل الجمعية التحصيل إلى مصرفها.',
  legal3:
    'المادة 5 من اللائحة (الاتحاد الأوروبي) رقم 260/2012: يجب أن يأذن الدافع للمستفيد بخصم المبلغ.',
  pdf: 'تنزيل PDF',
  flyer: 'تنزيل النشرة',
  languageLabel: 'اللغة',
  accountHolder: 'صاحب الحساب',
  accountHolderHint: 'اسم الشخص صاحب الحساب.',
  nameform: 'أدخل اسم الشخص صاحب الحساب. اسم المصرف لا يُكتب في هذا الحقل.',
  email: 'البريد الإلكتروني',
  emailHint: 'نرسل رابط التأكيد إلى هذا العنوان.',
  emailInvalid: 'أدخل عنوان بريد صالحًا.',
  disposable: 'استخدم عنوان بريد دائمًا. لا يمكن تأكيد العناوين المؤقتة.',
  contribution: 'الاشتراك لكل عام دراسي',
  otherAmount: 'مبلغ آخر',
  amountLabel: 'المبلغ باليورو',
  minimum: 'أدخل مبلغًا لا يقل عن 25 يورو. يُحصَّل المبلغ مرة في السنة.',
  ibanHelpLabel: 'ما هو IBAN',
  ibanHelp:
    'IBAN هو رقم الحساب الدولي. تجده على بطاقة المصرف وعلى الكشف وفي الخدمات المصرفية عبر الإنترنت. تُقبل دول SEPA التي يستطيع المصرف الخصم منها.',
  ibanHint: 'يبدأ IBAN برمز البلد، مثل DE أو AT أو NL.',
  ibanInvalid: 'هذا IBAN غير صالح أو لا يتبع دولة SEPA يستطيع المصرف الخصم منها.',
  bicLabel: 'BIC',
  bicHint: 'لهذا البلد يحتاج المصرف إلى BIC إضافة إلى IBAN.',
  bicInvalid: 'يتكون BIC من 8 أو 11 حرفًا.',
  bank: 'المصرف',
  bankHelpLabel: 'المصرف',
  bankHelp: 'يُستنتج المصرف من IBAN.',
  bankMissing: 'لا يوجد مصرف في الدليل لهذا IBAN.',
  bankLooking: 'جارٍ البحث عن المصرف…',
  javascript: 'فعّل JavaScript حتى يمكن إرسال النموذج.',
  angaben: 'راجع صاحب الحساب والبريد والاشتراك وIBAN.',
  submit: 'إرسال البيانات',
  submitting: 'جارٍ الإرسال…',
  feedbackTitle: 'هل حدث خلل؟ أرسل لنا ملاحظة. شكرًا جزيلًا!',
  feedbackLabel: 'ملاحظة',
  feedbackSend: 'إرسال الملاحظة',
  feedbackSending: 'جارٍ الإرسال…',
  feedbackThanks: 'شكرًا، ملاحظتك في الطريق.',
  feedbackEmpty: 'اكتب ملاحظة قصيرة.',
  feedbackLong: 'اختصر الملاحظة إلى 2000 حرف.',
  feedbackRate: 'أُرسلت ملاحظات كثيرة. حاول لاحقًا.',
  feedbackMail: 'تعذر إرسال الملاحظة. حاول لاحقًا.',
  human: 'فشل التحقق من أن شخصًا يرسل النموذج. أعد تحميل الصفحة وحاول مرة أخرى.',
  rejected:
    'البريد / رقم IBAN / صاحب الحساب مسجّل بالفعل كعضو. إذا أردت رفع الاشتراك أو خفضه، فأرسل رسالة قصيرة إلى schulverein@gymnasium-heidberg.de. سنغيّر بعد ذلك الخصم المباشر في عضويتك وفق ذلك. شكرًا لتفهّمك! اترك لنا ملاحظة في الأسفل. سنراسلك مرة أخرى.',
  checking: 'ما زالت البيانات قيد المراجعة. انتظر لحظة ثم أعد الإرسال.',
  mailFail: 'تعذر إرسال رسالة التأكيد. حاول لاحقًا.',
  rate: 'أُرسلت طلبات كثيرة. حاول لاحقًا.',
  posterTitle: 'كن عضوًا في Schulverein التابع لـ Gymnasium Heidberg e.V.',
  posterHeading: 'ماذا تعني العضوية في Schulverein؟',
  posterBody:
    'تدعم Schulverein بمبلغ مالي صغير. يستفيد كل الأطفال من هذا المال، مثل الورش أو المواد أو الآلات.',
  posterGuarantee: 'نضمن لك: كعضو في Schulverein ليس عليك أي عمل في الجمعية.',
  posterNotice:
    'سرية بياناتكم مهمة جدًا. تُحفظ كل البيانات مشفّرة على خادم في ألمانيا، ولا تصل إليها إلا إدارة الأعضاء.',
  posterBye: 'مع التحية،',
  posterSign: 'Schulverein',
  flyerContribTitle: 'الاشتراكات والتبرعات',
  flyerContrib1:
    'يموّل Schulverein في Gymnasium Heidberg دعمه للتلاميذ فقط من اشتراكات الأعضاء والتبرعات.',
  flyerContrib2:
    'Schulverein معترف به كجمعية ذات نفع عام. لذلك يمكن خصم اشتراكاتك وتبرعاتك كاملة من الضريبة.',
  flyerContactTitle: 'التواصل',
  flyerContact: 'يمكنكم الكتابة إلينا على عنوان البريد هذا:',
  flyerWelcomeTitle: 'مرحبًا بكم في Schulverein التابع لـ Gymnasium Heidberg e.V.',
  flyerDear: 'أولياء الأمور الأعزاء،',
  flyerWelcome1:
    'الحياة المدرسية في Gymnasium Heidberg متنوعة. إلى جانب الدروس هناك دورات وفعاليات ورحلات ورحلات صفية. كل ذلك يثري يوم التلاميذ.',
  flyerWelcome2:
    'منذ أكثر من 50 عامًا يدعم Schulverein الحياة المدرسية في Gymnasium Heidberg ببساطة وسرعة، خصوصًا حيث تضع القواعد الرسمية حدودًا.',
  flyerWelcome3: 'في الصفحات التالية تعرفون المزيد عنا وعن عملنا من أجل تلاميذ Gymnasium Heidberg.',
  flyerSign: 'Schulverein',
  flyerServicesTitle: 'ماذا يقدّم Schulverein',
  flyerServicesIntro:
    'هذه بعض الأمثلة الحالية على دعم Schulverein للحياة المدرسية في Gymnasium Heidberg:',
  flyerServices: [
    'رحلات إلى Klimahaus في بريمرهافن',
    'ألعاب ومعدات رياضية للاستراحة النشطة',
    'مواد وأجهزة للدروس',
    'دعم الرعاية بعد الظهر',
    'تمويل الدروس الخصوصية',
    'تمويل احتفالات المدرسة، مثل Heidberg-Hilft',
    'تمويل تجهيزات المدرسة، مثل أماكن الجلوس وجهاز الصوت لمجموعة التقنية',
  ],
  flyerParentsTitle: 'دوركم كأولياء أمور في الحياة المدرسية',
  flyerParents1: 'بمشاركتكم في Schulverein تشكّلون الحياة المدرسية وتحسّنونها.',
  flyerParents2: 'كعضو نشط تشاركون مباشرة في عمل Schulverein، وأيضًا في موضوعات تهمكم بشكل خاص.',
  flyerParents3: 'لمزيد من المعلومات راسلونا بالبريد.',
  flyerParents4: 'يمكنكم أيضًا التبرع لـ Schulverein وسنرسل إليكم إشعار تبرع.',
  flyerParents5: 'كل الإيرادات تذهب بالكامل لأطفالنا في Gymnasium Heidberg.',
  flyerParents6:
    'يدير Schulverein متطوعون ولا يتلقى بدلات أو مزايا أخرى. تفحص مصلحة الضرائب نفقاته بانتظام.',
  flyerJoinTitle: 'العضوية في Schulverein',
  flyerJoin:
    'ادعموا عملنا وانضموا إلى Schulverein في Gymnasium Heidberg. بذلك تحسّنون مباشرة بيئة تعلّم طفلكم.',
  flyerScan: 'امسحوا رمز QR هذا وانضموا فورًا. شكرًا لثقتكم!',
  flyerNotice:
    'استخدموا هذه الصفحة بمسؤولية. استخدام نموذج العضوية يرسل رسائل إلى Schulverein. سرية بياناتكم مهمة جدًا. تُحفظ كل البيانات مشفّرة على خادم في ألمانيا، ولا تصل إليها إلا إدارة الأعضاء.',
  flyerBye: 'مع التحية، Schulverein',
  impressum: 'بيانات قانونية',
  impressumClose: 'إغلاق',
  impressumLaw: 'بيانات وفق المادة 5 من قانون الخدمات الرقمية الألماني (DDG)',
  impressumEmailLabel: 'البريد الإلكتروني',
  impressumRegister: 'مسجّلة في سجل الجمعيات لدى Amtsgericht Hamburg تحت الرقم VR 7922.',
  impressumRepresentative: 'المخوّل بالتمثيل: Mario Muja',
  impressumResponsible:
    'مجلس إدارة Schulverein مسؤول عن المحتوى. يمكن التواصل معه عبر schulverein@gymnasium-heidberg.de.',
  privacy: 'حماية البيانات',
  privacy1:
    'المسؤول هو Schulverein des Gymnasiums Heidberg e.V.، Fritz-Schumacher-Allee 200، 22417 Hamburg، schulverein@gymnasium-heidberg.de.',
  privacy2:
    'نعالج اسم صاحب الحساب والبريد الإلكتروني والاشتراك ورقم IBAN ورمز BIC عندما يتطلب الخصم ذلك. هذا لازم للعضوية وتحصيل الاشتراك (المادة 6(1)(b) من اللائحة العامة لحماية البيانات). دون تأكيد يُحذف الطلب بعد 48 ساعة. تُحفظ العضوية طوال مدتها. تُحفظ مستندات الدفع عشر سنوات لأن المادة 147 من قانون الضرائب الألماني توجب ذلك (المادة 6(1)(c)). لمنع إساءة الاستخدام يُحفظ عنوان IP كقيمة تحقق فقط (المادة 6(1)(f)). لمعرفة كيفية استخدام صفحة الانضمام نعدّ الزيارات واللغة المختارة وبلد الاتصال وتنزيلات الملصق والنشرة. لا نحفظ عنوان IP لهذا الغرض. نحذف هذا العد بعد اثني عشر شهرًا (المادة 6(1)(f)). ونستخدم بلد الاتصال أيضًا حتى يمكن استخدام صفحة الانضمام فقط من ألمانيا. لا نحفظ عنوان IP لهذا الغرض. يمكنكم الاعتراض على هذه المعالجة.',
  privacy3:
    'المستلمون هم إدارة الأعضاء وبنك الخصم وخدمة البريد والتشغيل التقني للموقع. بيانات العضوية محفوظة على خوادم في ألمانيا. تأتي التنسيقات والرموز من هذا الموقع. يجري التحقق من أن شخصًا يرسل النموذج على خادم هذا الموقع.',
  privacy4:
    'لكم حق الاطلاع والتصحيح والمحو والتقييد ونقل البيانات والاعتراض. تُقدَّم الشكاوى إلى مفوض هامبورغ لحماية البيانات وحرية المعلومات.',
});

fill('tr', 'ltr', {
  title: 'Hamburg’daki Gymnasium Heidberg e.V. Schulverein’ine üye olmak istiyorum.',
  intro1:
    'Formu doldur. Sonra sana bir e-posta göndeririz. Bağlantıyla e-posta adresini onaylar ve üyelik aidatını verdiğin hesaptan çekmemize izin verirsin.',
  intro2:
    'Verilerinizin korunması bizim için çok önemlidir. Her şey şifrelenerek saklanır ve yalnızca Schulverein’in üye yönetimi erişebilir.',
  offlineBefore: 'Bu çevrimiçi işlemi kullanmak istemiyorsanız, ',
  offlineLink: 'üyelik formu',
  offlineAfter:
    ' doldurup okul sekreterliğine bırakabilirsiniz. Çevrimiçi işlem bize biraz iş tasarrufu sağlar. Desteğiniz için teşekkür ederiz!',
  sent: '{email} için bir e-posta gönderdik. İçindeki bağlantıyı aç. Orada adresi ve otomatik ödeme talimatını onaylar ve haklarını görürsün. Bağlantı 48 saat geçerlidir. Spam klasörüne de bak.',
  sentAddress: 'verdiğin adres',
  resend: 'E-postayı yeniden gönder',
  resendBusy: 'Gönderiliyor …',
  resent: 'E-postayı az önce yeniden gönderdik: {email}. Yeni bağlantı öncekinin yerini alır.',
  resendFail: 'E-posta yeniden gönderilemedi. Lütfen daha sonra tekrar dene.',
  resendRate: 'E-posta zaten birkaç kez yeniden gönderildi. Spam klasörüne de bak.',
  resendNone: 'Bu adres için açık bir onay kalmadı. Lütfen formu yeniden doldur.',
  limited: 'Çok fazla istek gönderildi. Lütfen daha sonra tekrar dene.',
  membershipTitle: 'Schulverein üyeliği ne anlama gelir?',
  membershipBody:
    'Schulverein’i, kendin belirlediğin küçük bir katkıyla desteklersin. Bu tutarı yılda bir kez hesabından çekeriz. Bu paradan tüm çocuklar yararlanır; örneğin atölyeler, malzeme veya çalgılar ödenir. Üyelik, toplantılarımıza katılmanı veya bir görev üstlenmeni gerektirmez.',
  fundingTitle: 'Schulverein neleri finanse eder?',
  fundingCaption: 'Son destekler',
  date: 'Tarih',
  purpose: 'Amaç',
  legalTitle: 'Hukuki dayanak',
  legal1:
    'Alman Medeni Kanunu madde 675j fıkra 1: Bir ödeme ancak ödeyen onay verdiyse geçerlidir.',
  legal2:
    'Madde 675f fıkra 3 cümle 2: Bu onay kendi bankana veya alacaklıya verilebilir. SEPA otomatik ödemede derneğe verilir. Dernek tahsilatı sonra kendi bankasına iletir.',
  legal3: 'Tüzük (AB) No. 260/2012 madde 5: Ödeyen, alacaklıya tutarı çekme izni vermelidir.',
  pdf: 'PDF indir',
  flyer: 'Broşürü indir',
  languageLabel: 'Dil',
  accountHolder: 'Hesap sahibi',
  accountHolderHint: 'Hesabın sahibi olan kişinin adı ve soyadı.',
  nameform: 'Hesabın sahibi olan kişinin adını yaz. Bankanın adı bu alana yazılmaz.',
  email: 'E-posta adresi',
  emailHint: 'Onay bağlantısını bu adrese göndeririz.',
  emailInvalid: 'Geçerli bir e-posta adresi gir.',
  disposable: 'Kalıcı bir e-posta adresi kullan. Kısa ömürlü adresler onaylanamaz.',
  contribution: 'Okul yılı başına aidat',
  otherAmount: 'Başka tutar',
  amountLabel: 'Euro cinsinden tutar',
  minimum: 'En az 25 euro gir. Tutar yılda bir kez çekilir.',
  ibanHelpLabel: 'IBAN nedir',
  ibanHelp:
    'IBAN uluslararası hesap numarasıdır. Banka kartında, ekstrede ve internet bankacılığında yazar. Bankanın otomatik tahsilat yapabildiği SEPA ülkeleri geçerlidir.',
  ibanHint: 'IBAN ülke koduyla başlar, örneğin DE, AT veya NL.',
  ibanInvalid:
    'Bu IBAN geçersiz veya bankanın otomatik tahsilat yapabildiği bir SEPA ülkesine ait değil.',
  bicLabel: 'BIC',
  bicHint: 'Bu ülke için banka IBAN ile birlikte BIC de ister.',
  bicInvalid: 'BIC 8 veya 11 karakterdir.',
  bank: 'Banka',
  bankHelpLabel: 'Banka',
  bankHelp: 'Banka IBAN’dan bulunur.',
  bankMissing: 'Bu IBAN için dizinde banka yok.',
  bankLooking: 'Banka aranıyor…',
  javascript: 'Formun gönderilebilmesi için JavaScript’i aç.',
  angaben: 'Hesap sahibini, e-postayı, aidatı ve IBAN’ı kontrol et.',
  submit: 'Bilgileri gönder',
  submitting: 'Gönderiliyor…',
  feedbackTitle: 'Bir şey çalışmadı mı? Bize bir not gönder. Çok teşekkürler!',
  feedbackLabel: 'Geri bildirim',
  feedbackSend: 'Geri bildirimi gönder',
  feedbackSending: 'Gönderiliyor…',
  feedbackThanks: 'Teşekkürler, notun yola çıktı.',
  feedbackEmpty: 'Kısa bir not yaz.',
  feedbackLong: 'Notu 2000 karaktere indir.',
  feedbackRate: 'Çok fazla not gönderildi. Daha sonra dene.',
  feedbackMail: 'Geri bildirim gönderilemedi. Daha sonra dene.',
  human: 'Formu bir kişinin gönderdiği doğrulanamadı. Sayfayı yenile ve tekrar dene.',
  rejected:
    'E-posta adresi / IBAN / hesap sahibi zaten üye olarak kayıtlı. Aidatı artırmak veya azaltmak istersen schulverein@gymnasium-heidberg.de adresine kısa bir e-posta yaz. O zaman üyeliğindeki otomatik tahsilatı buna göre değiştiririz. Anlayışın için teşekkürler! Aşağıya bir not bırak. Sonra sana tekrar yazarız.',
  checking: 'Bilgiler hâlâ kontrol ediliyor. Biraz bekle ve yeniden gönder.',
  mailFail: 'Onay e-postası gönderilemedi. Daha sonra dene.',
  rate: 'Çok fazla istek gönderildi. Daha sonra dene.',
  posterTitle: 'Gymnasium Heidberg e.V. Schulverein’ine üye ol',
  posterHeading: 'Schulverein üyeliği ne anlama gelir?',
  posterBody:
    'Schulverein’i küçük bir maddi katkıyla desteklersin. Bu paradan tüm çocuklar yararlanır; örneğin atölyeler, malzemeler veya enstrümanlar.',
  posterGuarantee:
    'Garanti ederiz: Schulverein üyesi olarak dernekte HİÇBİR iş yapmak zorunda değilsin.',
  posterNotice:
    'Verilerinizin gizliliği çok önemlidir. Tüm veriler Almanya’daki bir sunucuda şifreli saklanır ve yalnızca üye yönetimi erişebilir.',
  posterBye: 'Sevgilerle,',
  posterSign: 'Schulverein’iniz',
  flyerContribTitle: 'Aidatlar ve bağışlar',
  flyerContrib1:
    'Gymnasium Heidberg’deki Schulverein, öğrencilere desteğini yalnızca üyelerin aidatları ve bağışlarla finanse eder.',
  flyerContrib2:
    'Schulverein kamu yararına kuruluş olarak tanınır. Bu nedenle aidat ve bağışlarınızı vergiden tam olarak düşebilirsiniz.',
  flyerContactTitle: 'İletişim',
  flyerContact: 'Bize bu e-posta adresinden ulaşabilirsiniz:',
  flyerWelcomeTitle: 'Gymnasium Heidberg e.V. Schulverein’ine hoş geldiniz',
  flyerDear: 'Sevgili veliler,',
  flyerWelcome1:
    'Gymnasium Heidberg’de okul yaşamı çeşitlidir. Derslerin yanında kurslar, etkinlikler, geziler ve sınıf yolculukları vardır. Bunların hepsi çocuklarımızın okul gününü zenginleştirir.',
  flyerWelcome2:
    'Schulverein, 50 yılı aşkın süredir Gymnasium Heidberg’deki okul yaşamını sade ve hızlı destekler; özellikle resmi kuralların sınır koyduğu yerlerde.',
  flyerWelcome3:
    'Sonraki sayfalarda bizi ve Gymnasium Heidberg öğrencileri için yaptığımız işi daha yakından tanıyabilirsiniz.',
  flyerSign: 'Schulverein’iniz',
  flyerServicesTitle: 'Schulverein neler yapar',
  flyerServicesIntro:
    'Schulverein’in Gymnasium Heidberg’deki okul yaşamını nasıl desteklediğine dair güncel örnekler:',
  flyerServices: [
    'Bremerhaven’deki Klimahaus’a geziler',
    'Etkin teneffüs için oyun ve spor malzemesi',
    'Dersler için malzeme ve cihazlar',
    'Öğleden sonra bakımına destek',
    'Özel dersin finansmanı',
    'Okul şenliklerinin finansmanı, örneğin Heidberg-Hilft',
    'Okul donanımının finansmanı, örneğin oturma grupları ve teknik kulübün ses sistemi',
  ],
  flyerParentsTitle: 'Okul yaşamında velilerin payı',
  flyerParents1:
    'Schulverein’e katkınızla okul yaşamını siz veliler şekillendirir ve iyileştirirsiniz.',
  flyerParents2:
    'Etkin üye olarak Schulverein’in çalışmasına doğrudan katılırsınız, size özellikle önemli gelen konularda da.',
  flyerParents3: 'Daha fazla bilgi için bize e-posta yazın.',
  flyerParents4: 'Schulverein’e bağış da yapabilirsiniz; size bir bağış makbuzu göndeririz.',
  flyerParents5: 'Tüm gelir yüzde 100 Gymnasium Heidberg’deki çocuklarımıza gider.',
  flyerParents6:
    'Schulverein gönüllülerce yönetilir ve harcırah veya başka bir avantaj almaz. Vergi dairesi harcamalarını düzenli denetler.',
  flyerJoinTitle: 'Schulverein’e üye olun',
  flyerJoin:
    'Çalışmamızı destekleyin ve Gymnasium Heidberg Schulverein’ine üye olun. Böylece çocuğunuzun öğrenme ortamını doğrudan iyileştirirsiniz.',
  flyerScan: 'Bu QR kodu tarayın ve hemen üye olun. Güveniniz için teşekkürler!',
  flyerNotice:
    'Bu sayfayı özenle kullanın. Üyelik formu Schulverein’e e-posta gönderir. Verilerinizin gizliliği çok önemlidir. Tüm veriler Almanya’daki bir sunucuda şifreli saklanır ve yalnızca üye yönetimi erişebilir.',
  flyerBye: 'Sevgilerle, Schulverein’iniz',
  impressum: 'Yasal bildirim',
  impressumClose: 'Kapat',
  impressumLaw: 'Alman Dijital Hizmetler Yasası (DDG) madde 5 uyarınca bilgiler',
  impressumEmailLabel: 'E-posta',
  impressumRegister: 'Amtsgericht Hamburg dernek siciline VR 7922 numarasıyla kayıtlıdır.',
  impressumRepresentative: 'Derneği temsile yetkili kişi: Mario Muja',
  impressumResponsible:
    'İçerikten Schulverein yönetim kurulu sorumludur. Kurula schulverein@gymnasium-heidberg.de adresinden ulaşılır.',
  privacy: 'Veri koruma',
  privacy1:
    'Sorumlu, Schulverein des Gymnasiums Heidberg e.V., Fritz-Schumacher-Allee 200, 22417 Hamburg, schulverein@gymnasium-heidberg.de adresidir.',
  privacy2:
    'Hesap sahibinin adını, e-posta adresini, aidatı, IBAN’ı ve borçlandırma için gerekiyorsa BIC’i işleriz. Bu, üyelik ve aidat tahsilatı için gereklidir (GDPR md. 6(1)(b)). Onay gelmezse başvuru 48 saat sonra silinir. Üyelik sürdüğü sürece saklanır. Ödeme kayıtları on yıl tutulur, çünkü Alman Vergi Usul Kanunu md. 147 bunu ister (GDPR md. 6(1)(c)). Kötüye kullanımı önlemek için IP adresi yalnızca denetim değeri olarak saklanır (GDPR md. 6(1)(f)). Katılım sayfasının nasıl kullanıldığını görmek için ziyaretleri, seçilen dili, bağlantının ülkesini ve afiş ile broşür indirmelerini sayarız. Bunun için IP adresini saklamayız. Bu sayımı on iki ay sonra sileriz (GDPR md. 6(1)(f)). Bağlantının ülkesini ayrıca katılım sayfasının yalnızca Almanya’dan kullanılabilmesi için kullanırız. Bunun için IP adresini saklamayız. Bu işlemeye itiraz edebilirsiniz.',
  privacy3:
    'Alıcılar üye yönetimi, borçlandırmanın bankası, e-posta hizmeti ve sitenin teknik işletimidir. Üyelik verileri Almanya’daki sunuculardadır. Düzen ve simgeler bu siteden gelir. Formu bir insanın gönderdiği kontrol bu sitenin sunucusunda yapılır.',
  privacy4:
    'Erişim, düzeltme, silme, kısıtlama, veri taşıma ve itiraz hakkınız vardır. Şikâyetler Hamburg Veri Koruma ve Bilgi Özgürlüğü Sorumlusuna yapılır.',
});

fill('zh', 'ltr', {
  title: '我想成为汉堡 Gymnasium Heidberg e.V. 学校协会 Schulverein 的会员。',
  intro1:
    '请填写表格。随后我们会给你发送电子邮件。通过邮件中的链接，你确认邮箱地址，并允许我们从所填账户扣取会费。',
  intro2: '保护你们的数据对我们非常重要。所有内容均加密保存，只有 Schulverein 的会员管理可以查看。',
  offlineBefore: '如果您不想使用此在线流程，仍可填写我们的',
  offlineLink: '入会申请表',
  offlineAfter: '并交到学校秘书处。在线流程能为我们节省一些工作。感谢您的支持！',
  sent: '我们已向 {email} 发送电子邮件。请打开其中的链接。在那里确认地址和扣款授权，并查看你的权利。链接有效期为 48 小时。也请查看垃圾邮件文件夹。',
  sentAddress: '所填地址',
  resend: '再次发送电子邮件',
  resendBusy: '正在发送 …',
  resent: '我们刚刚再次向 {email} 发送了电子邮件。新链接会替换之前的链接。',
  resendFail: '电子邮件未能再次发送。请稍后再试。',
  resendRate: '电子邮件已经多次再次发送。也请查看垃圾邮件文件夹。',
  resendNone: '这个地址已没有未完成的确认。请重新填写表格。',
  limited: '请求过多。请稍后再试。',
  membershipTitle: '加入 Schulverein 意味着什么？',
  membershipBody:
    '你用自己确定的一笔小额会费支持 Schulverein，我们每年从你的账户扣取一次。所有孩子都能从这笔钱中受益，例如用于工作坊、手工材料或乐器。会员身份并不要求你参加会议或承担任何任务。',
  fundingTitle: 'Schulverein 资助什么？',
  fundingCaption: '最近的资助',
  date: '日期',
  purpose: '用途',
  legalTitle: '法律依据',
  legal1: '《德国民法典》第 675j 条第 1 款：只有付款人同意，付款才有效。',
  legal2:
    '第 675f 条第 3 款第 2 句：该同意可以向自己的银行或收款人作出。SEPA 直接借记中，同意给予协会。协会再把收款交给自己的银行。',
  legal3: '欧盟第 260/2012 号条例第 5 条：付款人必须授权收款人扣款。',
  pdf: '下载 PDF',
  flyer: '下载传单',
  languageLabel: '语言',
  accountHolder: '账户持有人',
  accountHolderHint: '请填写账户所有人的姓名。',
  nameform: '请填写账户所有人的姓名。银行名称不属于此栏。',
  email: '电子邮件地址',
  emailHint: '确认链接会发到这个地址。',
  emailInvalid: '请输入有效的电子邮件地址。',
  disposable: '请使用长期邮箱。临时邮箱无法确认。',
  contribution: '每学年会费',
  otherAmount: '其他金额',
  amountLabel: '金额（欧元）',
  minimum: '请输入不少于 25 欧元的金额。该金额每年扣取一次。',
  ibanHelpLabel: '什么是 IBAN',
  ibanHelp:
    'IBAN 是国际账号。可在银行卡、对账单和网上银行中找到。银行可以通过直接借记扣款的 SEPA 国家均可使用。',
  ibanHint: 'IBAN 以国家代码开头，例如 DE、AT 或 NL。',
  ibanInvalid: '这个 IBAN 无效，或不属于银行可以通过直接借记扣款的 SEPA 国家。',
  bicLabel: 'BIC',
  bicHint: '这个国家的账户，银行除了 IBAN 还需要 BIC。',
  bicInvalid: 'BIC 为 8 或 11 个字符。',
  bank: '银行',
  bankHelpLabel: '银行',
  bankHelp: '银行根据 IBAN 确定。',
  bankMissing: '目录中没有与此 IBAN 对应的银行。',
  bankLooking: '正在查询银行…',
  javascript: '请启用 JavaScript，以便发送表格。',
  angaben: '请检查账户持有人、邮箱、会费和 IBAN。',
  submit: '发送资料',
  submitting: '正在发送…',
  feedbackTitle: '有什么地方不行吗？请给我们写一句反馈。非常感谢！',
  feedbackLabel: '反馈',
  feedbackSend: '发送反馈',
  feedbackSending: '正在发送…',
  feedbackThanks: '谢谢，你的反馈已发出。',
  feedbackEmpty: '请写一句简短说明。',
  feedbackLong: '请把说明缩短到 2000 个字符。',
  feedbackRate: '反馈发送过多。请稍后再试。',
  feedbackMail: '反馈未能发送。请稍后再试。',
  human: '未能确认是本人在提交表格。请重新加载页面后再试。',
  rejected:
    '邮箱 / IBAN / 账户持有人已作为会员登记。如果想提高或降低会费，请发一封简短邮件到 schulverein@gymnasium-heidberg.de。我们会据此更改你会员资格中的直接借记。感谢理解！欢迎在下方留下反馈。我们会再与你联系。',
  checking: '资料仍在审核。请稍等后再发送。',
  mailFail: '确认邮件未能发送。请稍后再试。',
  rate: '请求过多。请稍后再试。',
  posterTitle: '加入 Gymnasium Heidberg e.V. 的 Schulverein',
  posterHeading: '加入 Schulverein 意味着什么？',
  posterBody:
    '你以一笔小额会费支持 Schulverein。所有孩子都能从这笔钱中受益，例如用于工作坊、材料或乐器。',
  posterGuarantee: '我们保证：作为 Schulverein 的会员，你不必在协会承担任何工作。',
  posterNotice: '你们的数据保密非常重要。所有数据加密保存在德国的服务器上，只有会员管理可以查看。',
  posterBye: '此致',
  posterSign: '你们的 Schulverein',
  flyerContribTitle: '会费与捐赠',
  flyerContrib1: 'Gymnasium Heidberg 的 Schulverein 对学生的支持完全来自会员会费和捐赠。',
  flyerContrib2: 'Schulverein 被认定为公益组织。因此会费和捐赠可以全额抵税。',
  flyerContactTitle: '联系',
  flyerContact: '可以通过这个邮箱联系我们：',
  flyerWelcomeTitle: '欢迎来到 Gymnasium Heidberg e.V. 的 Schulverein',
  flyerDear: '亲爱的家长：',
  flyerWelcome1:
    'Gymnasium Heidberg 的学校生活丰富多彩。除了上课，还有课程、活动、郊游和班级旅行。这些都丰富了孩子们的日常。',
  flyerWelcome2:
    '五十多年来，Schulverein 简单、迅速地支持 Gymnasium Heidberg 的学校生活，尤其是在官方规定有所限制的地方。',
  flyerWelcome3: '接下来的页面介绍我们以及我们为 Gymnasium Heidberg 学生所做的工作。',
  flyerSign: '你们的 Schulverein',
  flyerServicesTitle: 'Schulverein 提供什么',
  flyerServicesIntro: '以下是 Schulverein 支持 Gymnasium Heidberg 学校生活的一些例子：',
  flyerServices: [
    '前往不来梅哈芬 Klimahaus 的考察',
    '课间活动用的游戏和运动器材',
    '上课用的材料和设备',
    '支持下午托管',
    '资助课外辅导',
    '资助学校庆祝活动，例如 Heidberg-Hilft',
    '资助学校设施，例如座椅和技术小组的音响',
  ],
  flyerParentsTitle: '家长在学校生活中的作用',
  flyerParents1: '家长对 Schulverein 的参与塑造并改善学校生活。',
  flyerParents2: '作为积极会员，你直接参与 Schulverein 的工作，也包括你特别关心的具体事项。',
  flyerParents3: '如需更多信息，请给我们发邮件。',
  flyerParents4: '你也可以向 Schulverein 捐赠，我们会寄给你捐赠证明。',
  flyerParents5: '所有收入百分之百用于 Gymnasium Heidberg 的孩子。',
  flyerParents6: 'Schulverein 由志愿者管理，不领取津贴或其他好处。税务局定期检查其支出。',
  flyerJoinTitle: '加入 Schulverein',
  flyerJoin:
    '请支持我们的工作，成为 Gymnasium Heidberg Schulverein 的会员。这样你直接改善孩子的学习环境。',
  flyerScan: '扫描此二维码，立即成为会员。感谢你的信任！',
  flyerNotice:
    '请负责任地使用此页。使用入会表格会向 Schulverein 发送邮件。数据保密非常重要。所有数据加密保存在德国的服务器上，只有会员管理可以查看。',
  flyerBye: '此致，你们的 Schulverein',
  impressum: '法律声明',
  impressumClose: '关闭',
  impressumLaw: '根据德国数字服务法（DDG）第5条提供的信息',
  impressumEmailLabel: '电子邮件',
  impressumRegister: '已在汉堡地方法院（Amtsgericht Hamburg）的社团登记簿登记，编号 VR 7922。',
  impressumRepresentative: '授权代表：Mario Muja',
  impressumResponsible:
    '内容由 Schulverein 理事会负责。可通过 schulverein@gymnasium-heidberg.de 联系理事会。',
  privacy: '数据保护',
  privacy1:
    '责任方是 Schulverein des Gymnasiums Heidberg e.V.，Fritz-Schumacher-Allee 200，22417 Hamburg，schulverein@gymnasium-heidberg.de。',
  privacy2:
    '我们处理账户持有人姓名、电子邮件、会费、IBAN，以及直接借记所需的 BIC。这是入会和收取会费所必需的（GDPR 第6条第1款b项）。未经确认的申请在48小时后删除。会员资料在会员期间保存。付款记录保存十年，因为《德国税法》第147条要求如此（GDPR 第6条第1款c项）。为防止滥用，IP 地址只作为校验值保存（GDPR 第6条第1款f项）。为了解入会页面的使用情况，我们统计访问次数、所选语言、连接所在国家和海报及传单的下载次数。为此我们不保存 IP 地址。这些计数在十二个月后删除（GDPR 第6条第1款f项）。我们还使用连接所在国家，使入会页面只能从德国使用。为此我们不保存 IP 地址。您可以反对该项处理。',
  privacy3:
    '接收方是会员管理、执行借记的银行、电子邮件服务和网站的技术运营。会员数据存放在德国的服务器上。版式和图标来自本网站。确认是人在提交表单的检查在本网站的服务器上运行。',
  privacy4:
    '您有权查阅、更正、删除、限制处理、数据可携带和反对。投诉可向汉堡数据保护与信息自由专员提出。',
});

fill('vi', 'ltr', {
  title: 'Tôi muốn trở thành hội viên Schulverein của Gymnasium Heidberg e.V. tại Hamburg.',
  intro1:
    'Hãy điền vào mẫu. Sau đó chúng tôi gửi email cho bạn. Qua liên kết, bạn xác nhận địa chỉ email và cho phép chúng tôi thu hội phí từ tài khoản đã ghi.',
  intro2:
    'Việc bảo vệ dữ liệu của các bạn rất quan trọng với chúng tôi. Mọi thứ được lưu mã hóa và chỉ ban quản lý hội viên của Schulverein mới xem được.',
  offlineBefore: 'Nếu quý vị không muốn sử dụng quy trình trực tuyến này, quý vị vẫn có thể điền ',
  offlineLink: 'mẫu đăng ký hội viên',
  offlineAfter:
    ' và nộp tại văn phòng nhà trường. Quy trình trực tuyến giúp chúng tôi tiết kiệm một chút công việc. Cảm ơn quý vị đã ủng hộ!',
  sent: 'Chúng tôi đã gửi email tới {email}. Hãy mở liên kết trong thư. Ở đó bạn xác nhận địa chỉ và ủy quyền ghi nợ, đồng thời xem các quyền của mình. Liên kết có hiệu lực 48 giờ. Hãy kiểm tra cả thư rác.',
  sentAddress: 'địa chỉ bạn nhập',
  resend: 'Gửi lại email',
  resendBusy: 'Đang gửi …',
  resent: 'Chúng tôi vừa gửi lại email tới {email}. Liên kết mới thay liên kết trước.',
  resendFail: 'Không gửi lại được email. Hãy thử lại sau.',
  resendRate: 'Email đã được gửi lại nhiều lần. Hãy kiểm tra cả thư rác.',
  resendNone: 'Không còn xác nhận đang mở cho địa chỉ này. Hãy điền lại biểu mẫu.',
  limited: 'Đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.',
  membershipTitle: 'Hội viên Schulverein nghĩa là gì?',
  membershipBody:
    'Bạn hỗ trợ Schulverein bằng một khoản đóng góp nhỏ do bạn tự quyết định. Chúng tôi trừ khoản đó từ tài khoản của bạn mỗi năm một lần. Mọi trẻ em đều hưởng lợi từ số tiền này, chẳng hạn cho hội thảo, vật liệu hoặc nhạc cụ. Hội viên không bắt buộc phải dự họp hoặc nhận nhiệm vụ.',
  fundingTitle: 'Schulverein tài trợ những gì?',
  fundingCaption: 'Các khoản hỗ trợ gần đây',
  date: 'Ngày',
  purpose: 'Mục đích',
  legalTitle: 'Cơ sở pháp lý',
  legal1:
    'Điều 675j khoản 1 Bộ luật Dân sự Đức: khoản thanh toán chỉ có hiệu lực khi người trả đã đồng ý.',
  legal2:
    'Điều 675f khoản 3 câu 2: sự đồng ý này có thể đưa cho ngân hàng của mình hoặc cho bên nhận. Với ghi nợ SEPA, sự đồng ý được đưa cho hội. Hội sau đó chuyển việc thu tiền cho ngân hàng của hội.',
  legal3: 'Điều 5 Quy định (EU) số 260/2012: người trả phải cho phép bên nhận được trừ tiền.',
  pdf: 'Tải PDF',
  flyer: 'Tải tờ rơi',
  languageLabel: 'Ngôn ngữ',
  accountHolder: 'Chủ tài khoản',
  accountHolderHint: 'Họ và tên người sở hữu tài khoản.',
  nameform: 'Hãy nhập tên người sở hữu tài khoản. Tên ngân hàng không thuộc ô này.',
  email: 'Địa chỉ email',
  emailHint: 'Chúng tôi gửi liên kết xác nhận tới địa chỉ này.',
  emailInvalid: 'Hãy nhập địa chỉ email hợp lệ.',
  disposable: 'Hãy dùng địa chỉ email lâu dài. Địa chỉ dùng một lần không thể xác nhận.',
  contribution: 'Hội phí mỗi năm học',
  otherAmount: 'Số tiền khác',
  amountLabel: 'Số tiền bằng euro',
  minimum: 'Hãy nhập số tiền ít nhất 25 euro. Số tiền được thu mỗi năm một lần.',
  ibanHelpLabel: 'IBAN là gì',
  ibanHelp:
    'IBAN là số tài khoản quốc tế. Bạn thấy nó trên thẻ ngân hàng, sao kê và ngân hàng trực tuyến. Các nước SEPA mà ngân hàng có thể ghi nợ trực tiếp đều được nhận.',
  ibanHint: 'IBAN bắt đầu bằng mã nước, ví dụ DE, AT hoặc NL.',
  ibanInvalid:
    'IBAN này không hợp lệ hoặc không thuộc nước SEPA mà ngân hàng có thể ghi nợ trực tiếp.',
  bicLabel: 'BIC',
  bicHint: 'Với nước này, ngân hàng cần thêm BIC bên cạnh IBAN.',
  bicInvalid: 'BIC có 8 hoặc 11 ký tự.',
  bank: 'Ngân hàng',
  bankHelpLabel: 'Ngân hàng',
  bankHelp: 'Ngân hàng được xác định từ IBAN.',
  bankMissing: 'Không có ngân hàng nào trong danh mục khớp với IBAN này.',
  bankLooking: 'Đang tìm ngân hàng…',
  javascript: 'Hãy bật JavaScript để gửi được mẫu.',
  angaben: 'Hãy kiểm tra chủ tài khoản, email, hội phí và IBAN.',
  submit: 'Gửi thông tin',
  submitting: 'Đang gửi…',
  feedbackTitle: 'Có chỗ nào không hoạt động? Hãy gửi cho chúng tôi một lời nhắn. Xin cảm ơn!',
  feedbackLabel: 'Phản hồi',
  feedbackSend: 'Gửi phản hồi',
  feedbackSending: 'Đang gửi…',
  feedbackThanks: 'Cảm ơn, phản hồi của bạn đã được gửi.',
  feedbackEmpty: 'Hãy viết một ghi chú ngắn.',
  feedbackLong: 'Hãy rút ghi chú còn 2000 ký tự.',
  feedbackRate: 'Đã gửi quá nhiều ghi chú. Hãy thử lại sau.',
  feedbackMail: 'Không gửi được phản hồi. Hãy thử lại sau.',
  human: 'Không xác nhận được rằng một người đang gửi mẫu. Hãy tải lại trang và thử lần nữa.',
  rejected:
    'Địa chỉ email / IBAN / chủ tài khoản đã được ghi nhận là hội viên. Nếu bạn muốn tăng hoặc giảm mức đóng góp, hãy gửi một email ngắn tới schulverein@gymnasium-heidberg.de. Chúng tôi sẽ đổi lệnh ghi nợ trong tư cách hội viên của bạn cho phù hợp. Cảm ơn bạn đã thông cảm! Hãy để lại phản hồi bên dưới. Chúng tôi sẽ liên hệ lại với bạn.',
  checking: 'Thông tin vẫn đang được kiểm tra. Hãy đợi một chút rồi gửi lại.',
  mailFail: 'Không gửi được email xác nhận. Hãy thử lại sau.',
  rate: 'Đã gửi quá nhiều yêu cầu. Hãy thử lại sau.',
  posterTitle: 'Hãy trở thành hội viên Schulverein của Gymnasium Heidberg e.V.',
  posterHeading: 'Hội viên Schulverein nghĩa là gì?',
  posterBody:
    'Bạn hỗ trợ Schulverein bằng một khoản đóng góp nhỏ. Mọi trẻ em đều hưởng lợi từ số tiền này, ví dụ cho hội thảo, vật liệu hoặc nhạc cụ.',
  posterGuarantee:
    'Chúng tôi cam kết: với tư cách hội viên Schulverein, bạn KHÔNG phải làm việc trong hội.',
  posterNotice:
    'Việc bảo mật dữ liệu của các bạn rất quan trọng. Mọi dữ liệu được lưu mã hóa trên máy chủ tại Đức và chỉ ban quản lý hội viên mới xem được.',
  posterBye: 'Thân ái,',
  posterSign: 'Schulverein của các bạn',
  flyerContribTitle: 'Hội phí và quyên góp',
  flyerContrib1:
    'Schulverein tại Gymnasium Heidberg chỉ tài trợ cho học sinh bằng hội phí của hội viên và các khoản quyên góp.',
  flyerContrib2:
    'Schulverein được công nhận là tổ chức phi lợi nhuận. Vì vậy bạn có thể khấu trừ toàn bộ hội phí và quyên góp khi tính thuế.',
  flyerContactTitle: 'Liên hệ',
  flyerContact: 'Các bạn có thể viết cho chúng tôi theo địa chỉ email này:',
  flyerWelcomeTitle: 'Chào mừng đến với Schulverein của Gymnasium Heidberg e.V.',
  flyerDear: 'Kính gửi quý phụ huynh,',
  flyerWelcome1:
    'Đời sống nhà trường tại Gymnasium Heidberg rất đa dạng. Ngoài giờ học còn có khóa học, sự kiện, chuyến đi và du lịch lớp. Tất cả làm phong phú ngày học của các con.',
  flyerWelcome2:
    'Hơn 50 năm nay, Schulverein hỗ trợ đời sống nhà trường tại Gymnasium Heidberg một cách đơn giản và nhanh, nhất là ở những chỗ quy định của cơ quan có giới hạn.',
  flyerWelcome3:
    'Các trang sau cho các bạn biết thêm về chúng tôi và công việc của chúng tôi dành cho học sinh Gymnasium Heidberg.',
  flyerSign: 'Schulverein của các bạn',
  flyerServicesTitle: 'Schulverein làm những gì',
  flyerServicesIntro:
    'Một vài ví dụ hiện nay về cách Schulverein hỗ trợ đời sống nhà trường tại Gymnasium Heidberg:',
  flyerServices: [
    'Chuyến đi tới Klimahaus ở Bremerhaven',
    'Đồ chơi và dụng cụ thể thao cho giờ ra chơi năng động',
    'Vật liệu và thiết bị cho giờ học',
    'Hỗ trợ chăm sóc buổi chiều',
    'Tài trợ học thêm',
    'Tài trợ lễ hội nhà trường, ví dụ Heidberg-Hilft',
    'Tài trợ trang thiết bị trường, ví dụ chỗ ngồi và dàn âm thanh của nhóm kỹ thuật',
  ],
  flyerParentsTitle: 'Phần của phụ huynh trong đời sống nhà trường',
  flyerParents1:
    'Với sự tham gia của quý vị vào Schulverein, quý phụ huynh góp phần tạo dựng và cải thiện đời sống nhà trường.',
  flyerParents2:
    'Là hội viên tích cực, quý vị tham gia trực tiếp công việc của Schulverein, kể cả những chủ đề quý vị đặc biệt quan tâm.',
  flyerParents3: 'Để biết thêm, hãy viết email cho chúng tôi.',
  flyerParents4:
    'Quý vị cũng có thể quyên góp cho Schulverein và chúng tôi sẽ gửi giấy xác nhận quyên góp.',
  flyerParents5: 'Mọi khoản thu đều dành 100% cho các con tại Gymnasium Heidberg.',
  flyerParents6:
    'Schulverein do tình nguyện viên điều hành và không nhận phụ cấp hay ưu đãi khác. Cơ quan thuế kiểm tra chi tiêu thường xuyên.',
  flyerJoinTitle: 'Trở thành hội viên Schulverein',
  flyerJoin:
    'Hãy hỗ trợ công việc của chúng tôi và trở thành hội viên Schulverein tại Gymnasium Heidberg. Như vậy quý vị trực tiếp cải thiện môi trường học của con.',
  flyerScan: 'Quét mã QR này và trở thành hội viên ngay. Cảm ơn sự tin tưởng của quý vị!',
  flyerNotice:
    'Hãy dùng trang này một cách có trách nhiệm. Dùng mẫu gia nhập sẽ gửi email cho Schulverein. Việc bảo mật dữ liệu rất quan trọng. Mọi dữ liệu được lưu mã hóa trên máy chủ tại Đức và chỉ ban quản lý hội viên mới xem được.',
  flyerBye: 'Thân ái, Schulverein của các bạn',
  impressum: 'Thông tin pháp lý',
  impressumClose: 'Đóng',
  impressumLaw: 'Thông tin theo Điều 5 Luật dịch vụ số của Đức (DDG)',
  impressumEmailLabel: 'Email',
  impressumRegister: 'Đã đăng ký trong sổ hội của Amtsgericht Hamburg với số VR 7922.',
  impressumRepresentative: 'Người có quyền đại diện: Mario Muja',
  impressumResponsible:
    'Ban chấp hành Schulverein chịu trách nhiệm về nội dung. Có thể liên hệ qua schulverein@gymnasium-heidberg.de.',
  privacy: 'Bảo vệ dữ liệu',
  privacy1:
    'Bên chịu trách nhiệm là Schulverein des Gymnasiums Heidberg e.V., Fritz-Schumacher-Allee 200, 22417 Hamburg, schulverein@gymnasium-heidberg.de.',
  privacy2:
    'Chúng tôi xử lý tên chủ tài khoản, email, mức đóng góp, IBAN và BIC khi việc ghi nợ cần đến. Việc này cần cho tư cách hội viên và thu khoản đóng góp (Điều 6(1)(b) GDPR). Không xác nhận thì đơn bị xóa sau 48 giờ. Tư cách hội viên được lưu trong thời gian còn hiệu lực. Chứng từ thanh toán được giữ mười năm vì Điều 147 Bộ luật thuế Đức yêu cầu (Điều 6(1)(c) GDPR). Để ngăn lạm dụng, địa chỉ IP chỉ được lưu dưới dạng giá trị kiểm tra (Điều 6(1)(f) GDPR). Để biết trang gia nhập được dùng thế nào, chúng tôi đếm lượt xem, ngôn ngữ đã chọn, quốc gia của kết nối và lượt tải áp phích cùng tờ rơi. Chúng tôi không lưu địa chỉ IP cho việc này. Các số đếm này bị xóa sau mười hai tháng (Điều 6(1)(f) GDPR). Chúng tôi cũng dùng quốc gia của kết nối để trang gia nhập chỉ dùng được từ Đức. Chúng tôi không lưu địa chỉ IP cho việc này. Bạn có thể phản đối việc xử lý này.',
  privacy3:
    'Bên nhận là ban hội viên, ngân hàng ghi nợ, dịch vụ email và phần vận hành kỹ thuật của trang. Dữ liệu hội viên nằm trên máy chủ tại Đức. Bố cục và biểu tượng đến từ trang web này. Việc kiểm tra một người đang gửi biểu mẫu chạy trên máy chủ của trang này.',
  privacy4:
    'Bạn có quyền truy cập, sửa, xóa, hạn chế, chuyển dữ liệu và phản đối. Khiếu nại gửi tới Ủy viên Hamburg về bảo vệ dữ liệu và tự do thông tin.',
});

fill('th', 'ltr', {
  title: 'ฉันต้องการเป็นสมาชิก Schulverein ของ Gymnasium Heidberg e.V. ในฮัมบวร์ค',
  intro1: 'กรอกแบบฟอร์ม แล้วเราจะส่งอีเมลให้คุณ จากลิงก์นั้นคุณยืนยันที่อยู่อีเมล และอนุญาตให้เราหักค่าสมาชิกจากบัญชีที่ระบุ',
  intro2:
    'การปกป้องข้อมูลของพวกคุณสำคัญมากสำหรับเรา ทุกอย่างถูกเก็บแบบเข้ารหัส และมีเพียงฝ่ายสมาชิกของ Schulverein เท่านั้นที่เข้าถึงได้',
  offlineBefore: 'หากท่านไม่ต้องการใช้ขั้นตอนออนไลน์นี้ ท่านยังสามารถกรอก',
  offlineLink: 'แบบฟอร์มสมัครสมาชิก',
  offlineAfter:
    ' ของเราและยื่นที่สำนักงานโรงเรียนได้ ขั้นตอนออนไลน์ช่วยให้เราประหยัดเวลาได้บ้าง ขอบคุณสำหรับการสนับสนุนของท่าน!',
  sent: 'เราได้ส่งอีเมลไปยัง {email} แล้ว เปิดลิงก์ในอีเมล ที่นั่นคุณยืนยันที่อยู่และหนังสือยินยอมให้หักบัญชี และดูสิทธิของคุณ ลิงก์ใช้ได้ 48 ชั่วโมง ตรวจโฟลเดอร์สแปมด้วย',
  sentAddress: 'ที่อยู่ที่คุณระบุ',
  resend: 'ส่งอีเมลอีกครั้ง',
  resendBusy: 'กำลังส่ง …',
  resent: 'เราเพิ่งส่งอีเมลไปยัง {email} อีกครั้ง ลิงก์ใหม่ใช้แทนลิงก์เดิม',
  resendFail: 'ส่งอีเมลอีกครั้งไม่สำเร็จ โปรดลองใหม่ภายหลัง',
  resendRate: 'อีเมลถูกส่งซ้ำหลายครั้งแล้ว ตรวจโฟลเดอร์สแปมด้วย',
  resendNone: 'ไม่มีคำยืนยันที่ยังเปิดอยู่สำหรับที่อยู่นี้ โปรดกรอกแบบฟอร์มอีกครั้ง',
  limited: 'มีการส่งคำขอมากเกินไป โปรดลองใหม่ภายหลัง',
  membershipTitle: 'การเป็นสมาชิก Schulverein หมายถึงอะไร',
  membershipBody:
    'คุณสนับสนุน Schulverein ด้วยเงินจำนวนเล็กน้อยที่คุณกำหนดเอง และเราหักจากบัญชีของคุณปีละครั้ง เด็กทุกคนได้ประโยชน์จากเงินนี้ เช่น สำหรับเวิร์กช็อป วัสดุ หรือเครื่องดนตรี การเป็นสมาชิกไม่ได้บังคับให้เข้าร่วมการประชุมหรือรับหน้าที่ใด ๆ',
  fundingTitle: 'Schulverein สนับสนุนอะไร',
  fundingCaption: 'ความช่วยเหลือล่าสุด',
  date: 'วันที่',
  purpose: 'วัตถุประสงค์',
  legalTitle: 'ฐานทางกฎหมาย',
  legal1: 'มาตรา 675j วรรค 1 แห่งประมวลกฎหมายแพ่งเยอรมัน: การชำระเงินมีผลเมื่อผู้จ่ายให้ความยินยอมแล้วเท่านั้น',
  legal2:
    'มาตรา 675f วรรค 3 ประโยค 2: ความยินยอมนี้อาจให้แก่ธนาคารของตนเองหรือผู้รับเงิน ในการหักบัญชี SEPA จะให้แก่สมาคม จากนั้นสมาคมส่งเรื่องเรียกเก็บให้ธนาคารของตน',
  legal3: 'ข้อ 5 ของกฎระเบียบ (EU) เลขที่ 260/2012: ผู้จ่ายต้องอนุญาตให้ผู้รับเงินหักเงินได้',
  pdf: 'ดาวน์โหลด PDF',
  flyer: 'ดาวน์โหลดใบปลิว',
  languageLabel: 'ภาษา',
  accountHolder: 'เจ้าของบัญชี',
  accountHolderHint: 'ชื่อและนามสกุลของเจ้าของบัญชี',
  nameform: 'กรอกชื่อบุคคลที่เป็นเจ้าของบัญชี ชื่อธนาคารไม่ใส่ในช่องนี้',
  email: 'ที่อยู่อีเมล',
  emailHint: 'เราจะส่งลิงก์ยืนยันไปที่อยู่นี้',
  emailInvalid: 'กรอกที่อยู่อีเมลที่ถูกต้อง',
  disposable: 'ใช้อีเมลถาวร อีเมลชั่วคราวไม่สามารถยืนยันได้',
  contribution: 'ค่าสมาชิกต่อปีการศึกษา',
  otherAmount: 'จำนวนอื่น',
  amountLabel: 'จำนวนเงินเป็นยูโร',
  minimum: 'กรอกจำนวนอย่างน้อย 25 ยูโร จำนวนนี้จะถูกหักปีละครั้ง',
  ibanHelpLabel: 'IBAN คืออะไร',
  ibanHelp:
    'IBAN คือเลขบัญชีระหว่างประเทศ พบได้บนบัตรธนาคาร ใบแจ้งยอด และธนาคารออนไลน์ ใช้ได้กับประเทศ SEPA ที่ธนาคารเรียกเก็บเงินแบบหักบัญชีได้',
  ibanHint: 'IBAN ขึ้นต้นด้วยรหัสประเทศ เช่น DE, AT หรือ NL',
  ibanInvalid: 'IBAN นี้ไม่ถูกต้อง หรือไม่ได้อยู่ในประเทศ SEPA ที่ธนาคารเรียกเก็บเงินแบบหักบัญชีได้',
  bicLabel: 'BIC',
  bicHint: 'สำหรับประเทศนี้ ธนาคารต้องใช้ BIC คู่กับ IBAN',
  bicInvalid: 'BIC มี 8 หรือ 11 ตัวอักษร',
  bank: 'ธนาคาร',
  bankHelpLabel: 'ธนาคาร',
  bankHelp: 'ธนาคารถูกอ่านจาก IBAN',
  bankMissing: 'ไม่มีธนาคารในรายการสำหรับ IBAN นี้',
  bankLooking: 'กำลังค้นหาธนาคาร…',
  javascript: 'เปิด JavaScript เพื่อส่งแบบฟอร์มได้',
  angaben: 'โปรดตรวจเจ้าของบัญชี อีเมล ค่าสมาชิก และ IBAN',
  submit: 'ส่งข้อมูล',
  submitting: 'กำลังส่ง…',
  feedbackTitle: 'มีอะไรใช้ไม่ได้หรือไม่ โปรดส่งข้อความถึงเรา ขอบคุณมาก',
  feedbackLabel: 'ข้อเสนอแนะ',
  feedbackSend: 'ส่งข้อเสนอแนะ',
  feedbackSending: 'กำลังส่ง…',
  feedbackThanks: 'ขอบคุณ ข้อความของคุณถูกส่งแล้ว',
  feedbackEmpty: 'เขียนข้อความสั้น ๆ',
  feedbackLong: 'ย่อข้อความให้ไม่เกิน 2000 ตัวอักษร',
  feedbackRate: 'ส่งข้อความมากเกินไป โปรดลองใหม่ภายหลัง',
  feedbackMail: 'ส่งข้อเสนอแนะไม่ได้ โปรดลองใหม่ภายหลัง',
  human: 'ตรวจสอบไม่ได้ว่ามีคนเป็นผู้ส่งแบบฟอร์ม โหลดหน้าใหม่แล้วลองอีกครั้ง',
  rejected:
    'อีเมล / IBAN / เจ้าของบัญชีลงทะเบียนเป็นสมาชิกแล้ว หากต้องการเพิ่มหรือลดเงินสมทบ โปรดส่งอีเมลสั้น ๆ ถึง schulverein@gymnasium-heidberg.de จากนั้นเราจะปรับการหักบัญชีในการเป็นสมาชิกให้ตรงกัน ขอบคุณสำหรับความเข้าใจ โปรดฝากข้อเสนอแนะไว้ด้านล่าง แล้วเราจะติดต่อกลับ',
  checking: 'ข้อมูลยังอยู่ระหว่างตรวจสอบ รอสักครู่แล้วส่งใหม่',
  mailFail: 'ส่งอีเมลยืนยันไม่ได้ โปรดลองใหม่ภายหลัง',
  rate: 'ส่งคำขอมากเกินไป โปรดลองใหม่ภายหลัง',
  posterTitle: 'สมัครเป็นสมาชิก Schulverein ของ Gymnasium Heidberg e.V.',
  posterHeading: 'การเป็นสมาชิก Schulverein หมายถึงอะไร',
  posterBody:
    'คุณสนับสนุน Schulverein ด้วยเงินจำนวนเล็กน้อย เด็กทุกคนได้ประโยชน์จากเงินนี้ เช่น เวิร์กช็อป วัสดุ หรือเครื่องดนตรี',
  posterGuarantee: 'เรารับประกัน: ในฐานะสมาชิก Schulverein คุณไม่ต้องทำงานใด ๆ ในสมาคม',
  posterNotice:
    'ความลับของข้อมูลสำคัญมาก ข้อมูลทั้งหมดถูกเก็บแบบเข้ารหัสบนเซิร์ฟเวอร์ในเยอรมนี และมีเพียงฝ่ายสมาชิกเท่านั้นที่เข้าถึงได้',
  posterBye: 'ด้วยความนับถือ',
  posterSign: 'Schulverein ของพวกคุณ',
  flyerContribTitle: 'ค่าสมาชิกและการบริจาค',
  flyerContrib1: 'Schulverein ที่ Gymnasium Heidberg สนับสนุนนักเรียนจากค่าสมาชิกและการบริจาคเท่านั้น',
  flyerContrib2:
    'Schulverein ได้รับการรับรองว่าเป็นองค์กรสาธารณประโยชน์ จึงหักค่าสมาชิกและการบริจาคจากภาษีได้เต็มจำนวน',
  flyerContactTitle: 'ติดต่อ',
  flyerContact: 'เขียนถึงเราได้ที่อีเมลนี้:',
  flyerWelcomeTitle: 'ยินดีต้อนรับสู่ Schulverein ของ Gymnasium Heidberg e.V.',
  flyerDear: 'ผู้ปกครองที่รัก',
  flyerWelcome1:
    'ชีวิตในโรงเรียนที่ Gymnasium Heidberg หลากหลาย นอกจากบทเรียนยังมีคอร์ส กิจกรรม ทริป และการเดินทางของชั้นเรียน สิ่งเหล่านี้ทำให้ชีวิตประจำวันของเด็ก ๆ สมบูรณ์ขึ้น',
  flyerWelcome2:
    'มากว่า 50 ปีที่ Schulverein สนับสนุนชีวิตในโรงเรียนที่ Gymnasium Heidberg อย่างเรียบง่ายและรวดเร็ว โดยเฉพาะจุดที่กฎของหน่วยงานมีข้อจำกัด',
  flyerWelcome3: 'หน้าถัดไปบอกเพิ่มเติมเกี่ยวกับเราและงานของเราเพื่อนักเรียนที่ Gymnasium Heidberg',
  flyerSign: 'Schulverein ของพวกคุณ',
  flyerServicesTitle: 'Schulverein ทำอะไร',
  flyerServicesIntro: 'ตัวอย่างปัจจุบันที่ Schulverein สนับสนุนชีวิตในโรงเรียนที่ Gymnasium Heidberg:',
  flyerServices: [
    'ทัศนศึกษา Klimahaus ที่เบรเมอร์ฮาเฟิน',
    'ของเล่นและอุปกรณ์กีฬาสำหรับช่วงพักที่กระฉับกระเฉง',
    'วัสดุและอุปกรณ์สำหรับการเรียน',
    'สนับสนุนการดูแลช่วงบ่าย',
    'สนับสนุนค่าติว',
    'สนับสนุนงานโรงเรียน เช่น Heidberg-Hilft',
    'สนับสนุนอุปกรณ์โรงเรียน เช่น ที่นั่งและเครื่องเสียงของชมรมเทคนิค',
  ],
  flyerParentsTitle: 'บทบาทของผู้ปกครองในชีวิตโรงเรียน',
  flyerParents1: 'การมีส่วนร่วมของผู้ปกครองกับ Schulverein ช่วยสร้างและทำให้ชีวิตในโรงเรียนดีขึ้น',
  flyerParents2: 'ในฐานะสมาชิกที่ร่วมงาน คุณมีส่วนในงานของ Schulverein โดยตรง รวมถึงเรื่องที่คุณใส่ใจเป็นพิเศษ',
  flyerParents3: 'หากต้องการข้อมูลเพิ่ม เขียนอีเมลถึงเรา',
  flyerParents4: 'คุณบริจาคให้ Schulverein ได้ และเราจะส่งใบรับการบริจาคให้',
  flyerParents5: 'รายได้ทั้งหมดเป็นของเด็ก ๆ ที่ Gymnasium Heidberg ร้อยละ 100',
  flyerParents6:
    'Schulverein ดำเนินงานโดยอาสาสมัคร และไม่รับเบี้ยเลี้ยงหรือสิทธิประโยชน์อื่น สำนักงานภาษีตรวจการใช้จ่ายเป็นประจำ',
  flyerJoinTitle: 'สมัครเป็นสมาชิก Schulverein',
  flyerJoin:
    'สนับสนุนงานของเราและสมัครเป็นสมาชิก Schulverein ที่ Gymnasium Heidberg คุณจะช่วยปรับปรุงสภาพการเรียนของบุตรโดยตรง',
  flyerScan: 'สแกนรหัส QR นี้แล้วสมัครเป็นสมาชิกได้ทันที ขอบคุณสำหรับความไว้วางใจ',
  flyerNotice:
    'โปรดใช้หน้านี้อย่างรับผิดชอบ การใช้แบบฟอร์มสมัครจะส่งอีเมลถึง Schulverein ความลับของข้อมูลสำคัญมาก ข้อมูลทั้งหมดถูกเก็บแบบเข้ารหัสบนเซิร์ฟเวอร์ในเยอรมนี และมีเพียงฝ่ายสมาชิกเท่านั้นที่เข้าถึงได้',
  flyerBye: 'ด้วยความนับถือ Schulverein ของพวกคุณ',
  impressum: 'ข้อมูลทางกฎหมาย',
  impressumClose: 'ปิด',
  impressumLaw: 'ข้อมูลตามมาตรา 5 ของกฎหมายบริการดิจิทัลของเยอรมนี (DDG)',
  impressumEmailLabel: 'อีเมล',
  impressumRegister: 'จดทะเบียนในทะเบียนสมาคมของ Amtsgericht Hamburg เลขที่ VR 7922',
  impressumRepresentative: 'ผู้มีอำนาจเป็นตัวแทน: Mario Muja',
  impressumResponsible:
    'คณะกรรมการของ Schulverein เป็นผู้รับผิดชอบเนื้อหา สามารถติดต่อได้ที่ schulverein@gymnasium-heidberg.de',
  privacy: 'การคุ้มครองข้อมูล',
  privacy1:
    'ผู้รับผิดชอบคือ Schulverein des Gymnasiums Heidberg e.V., Fritz-Schumacher-Allee 200, 22417 Hamburg, schulverein@gymnasium-heidberg.de',
  privacy2:
    'เราประมวลผลชื่อเจ้าของบัญชี อีเมล เงินสมทบ IBAN และ BIC เมื่อการหักบัญชีต้องการ ข้อมูลนี้จำเป็นต่อการเป็นสมาชิกและการเรียกเก็บเงินสมทบ (ข้อ 6(1)(b) GDPR) หากไม่ยืนยัน คำขอจะถูกลบหลัง 48 ชั่วโมง สมาชิกภาพถูกเก็บตลอดระยะเวลาที่เป็นสมาชิก เอกสารการชำระเงินถูกเก็บสิบปีเพราะมาตรา 147 ของประมวลรัษฎากรเยอรมันกำหนดไว้ (ข้อ 6(1)(c) GDPR) เพื่อป้องกันการใช้ในทางที่ผิด ที่อยู่ IP ถูกเก็บเพียงเป็นค่าตรวจสอบ (ข้อ 6(1)(f) GDPR) เพื่อดูว่าหน้าสมัครถูกใช้อย่างไร เรานับการเข้าชม ภาษาที่เลือก ประเทศของการเชื่อมต่อ และการดาวน์โหลดโปสเตอร์และใบปลิว เราไม่เก็บที่อยู่ IP เพื่อการนี้ ตัวเลขเหล่านี้จะถูกลบหลังสิบสองเดือน (ข้อ 6(1)(f) GDPR) เราใช้ประเทศของการเชื่อมต่อด้วย เพื่อให้หน้าสมัครใช้ได้เฉพาะจากเยอรมนี เราไม่เก็บที่อยู่ IP เพื่อการนี้ คุณสามารถคัดค้านการประมวลผลนี้ได้',
  privacy3:
    'ผู้รับคือฝ่ายสมาชิก ธนาคารที่หักบัญชี บริการอีเมล และการทำงานทางเทคนิคของเว็บไซต์ ข้อมูลสมาชิกอยู่บนเซิร์ฟเวอร์ในเยอรมนี รูปแบบและสัญลักษณ์มาจากเว็บไซต์นี้ การตรวจสอบว่ามีคนส่งแบบฟอร์มทำงานบนเซิร์ฟเวอร์ของเว็บไซต์นี้',
  privacy4:
    'คุณมีสิทธิเข้าถึง แก้ไข ลบ จำกัด การพกพาข้อมูล และคัดค้าน ข้อร้องเรียนส่งถึงผู้ตรวจการฮัมบูร์กด้านการคุ้มครองข้อมูลและเสรีภาพในการรับรู้ข้อมูล',
});

export function joinLanguage(value) {
  const id = String(Array.isArray(value) ? value[0] : (value ?? ''));
  return copies[id] ? id : 'de';
}

export function joinCopy(value) {
  return copies[joinLanguage(value)];
}

export function joinMailText(template, fallback, email) {
  const text = String(template ?? '');
  if (!text.includes('{email}')) return text;
  const address = String(email ?? '').trim();
  return text.replaceAll('{email}', address || String(fallback ?? ''));
}

export function joinFont(value) {
  const id = joinLanguage(value);
  if (id === 'hi')
    return {
      text: 'Noto Sans Devanagari',
      bold: 'Noto Sans Devanagari Bold',
      title: 'Noto Sans Devanagari Bold',
    };
  if (id === 'bn')
    return {
      text: 'Noto Sans Bengali',
      bold: 'Noto Sans Bengali Bold',
      title: 'Noto Sans Bengali Bold',
    };
  if (id === 'zh')
    return {
      text: 'WenQuanYi Micro Hei',
      bold: 'WenQuanYi Micro Hei',
      title: 'WenQuanYi Micro Hei',
    };
  if (id === 'th')
    return { text: 'Noto Sans Thai', bold: 'Noto Sans Thai Bold', title: 'Noto Sans Thai Bold' };
  if (id === 'ar')
    return {
      text: 'Noto Sans Arabic',
      bold: 'Noto Sans Arabic Bold',
      title: 'Noto Sans Arabic Bold',
    };
  return { text: 'Noto Sans', bold: 'Noto Sans Bold', title: 'Patrick Hand' };
}
