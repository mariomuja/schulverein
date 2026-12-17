import type { BoardLanguage } from '../types/schulverein';

export const boardLanguages = [
  { id: 'de' as const, label: 'Deutsch' },
  { id: 'en' as const, label: 'English' },
];

export function normalizeBoardLanguage(value: unknown): BoardLanguage {
  return value === 'en' ? 'en' : 'de';
}

const flashDe: Record<string, string> = {
  recht: 'Dafür fehlt das Recht.',
  datum: 'Das Datum fehlt oder ist ungültig.',
  antrag: 'Der Antrag konnte nicht gespeichert werden.',
  adresse: 'Die Angaben sind unvollständig.',
  geschlossen: 'Die Abstimmung ist geschlossen.',
  beschlossen: 'Die Abstimmung ist abgeschlossen.',
  schatzmeister: 'Nur der Schatzmeister darf das.',
  benutzer: 'Der Benutzer konnte nicht gespeichert werden.',
  stimme: 'Die Stimme konnte nicht gespeichert werden.',
  stimmen: 'Die Stimmen konnten nicht gespeichert werden.',
  geaendert: 'Gespeichert.',
  betrag: 'Der Betrag ist ungültig.',
  versiegelt: 'Der Datensatz ist festgeschrieben.',
  ohnebeleg: 'Ohne Beleg kann nicht abgeschlossen werden.',
  zeitraum: 'Der Zeitraum ist ungültig.',
  beleg: 'Der Beleg konnte nicht gespeichert werden.',
  ocr: 'Der Beleg konnte nicht gelesen werden.',
  datei: 'Die Datei konnte nicht gespeichert werden.',
  mitglied: 'Das Mitglied wurde gespeichert.',
  zustellung: 'Die Nachricht wurde versendet.',
  'austritt-mail': 'Die Austrittsmail wurde versendet.',
  'keine-mail': 'Es liegt keine E-Mail-Adresse vor.',
  schluessel: 'Der Schlüssel fehlt.',
  link: 'Der Link wurde erzeugt.',
  bestaetigung: 'Die Bestätigung wurde versendet.',
  rate: 'Zu viele Versuche. Bitte später erneut.',
  gespeichert: 'Gespeichert.',
  vorlage: 'Betreff und Text werden zum Speichern benötigt.',
  'backup-ok': 'Snapshot wurde gespeichert.',
  'backup-restored':
    'Verlorene Daten aus dem Snapshot wurden ergänzt. Bestehende Daten blieben unverändert.',
  'backup-fail': 'Backup oder Wiederherstellung ist fehlgeschlagen.',
  'backup-blob': 'Vercel Blob ist nicht konfiguriert.',
  'backup-zip-password':
    'BACKUP_ZIP_PASSWORD fehlt. Ohne Passwort können keine Snapshots erstellt oder entschlüsselt werden.',
};

const flashEn: Record<string, string> = {
  recht: 'You do not have permission for that.',
  datum: 'The date is missing or invalid.',
  antrag: 'The application could not be saved.',
  adresse: 'The details are incomplete.',
  geschlossen: 'Voting is closed.',
  beschlossen: 'Voting has been completed.',
  schatzmeister: 'Only the treasurer may do that.',
  benutzer: 'The user could not be saved.',
  stimme: 'The vote could not be saved.',
  stimmen: 'The votes could not be saved.',
  geaendert: 'Saved.',
  betrag: 'The amount is invalid.',
  versiegelt: 'The record is sealed.',
  ohnebeleg: 'Cannot close without a receipt.',
  zeitraum: 'The period is invalid.',
  beleg: 'The receipt could not be saved.',
  ocr: 'The receipt could not be read.',
  datei: 'The file could not be saved.',
  mitglied: 'The member was saved.',
  zustellung: 'The message was sent.',
  'austritt-mail': 'The resignation email was sent.',
  'keine-mail': 'No email address is available.',
  schluessel: 'The key is missing.',
  link: 'The link was created.',
  bestaetigung: 'The confirmation was sent.',
  rate: 'Too many attempts. Please try again later.',
  gespeichert: 'Saved.',
  vorlage: 'Subject and body are required to save.',
  'backup-ok': 'Snapshot saved.',
  'backup-restored':
    'Missing rows from the snapshot were restored. Existing data was left unchanged.',
  'backup-fail': 'Backup or restore failed.',
  'backup-blob': 'Vercel Blob is not configured.',
  'backup-zip-password':
    'BACKUP_ZIP_PASSWORD is missing. Snapshots cannot be created or decrypted without a password.',
};

export function boardFlashMessage(lang: BoardLanguage, key: string): string {
  const table = lang === 'en' ? flashEn : flashDe;
  return table[key] || key;
}

export const boardUi = {
  de: {
    language: 'Sprache',
  },
  en: {
    language: 'Language',
  },
} as const;

export function boardCopy(lang: BoardLanguage) {
  return boardUi[lang];
}
