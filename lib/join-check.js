// Eine bereits gespeicherte E-Mail, IBAN oder ein bereits gespeicherter
// Kontoinhaber lehnt den Beitritt ab. Diese Einstellung wird nur im Code geändert.
export const joinDuplicateCheck = true;

export function joinDuplicateCheckEnabled() {
  return joinDuplicateCheck;
}
