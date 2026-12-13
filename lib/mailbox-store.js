const storageKey = 'sv-mailbox';

function navigationType() {
  try {
    return performance.getEntriesByType('navigation')[0]?.type ?? '';
  } catch {
    return '';
  }
}

export function storedMailbox() {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    if (navigationType() === 'reload') return null;
    const parsed = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    if (!parsed || typeof parsed !== 'object' || !parsed.sent || !parsed.inbox) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeStoredMailbox(snapshot) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(storageKey, JSON.stringify(snapshot));
  } catch {
    // Der Zwischenspeicher ist voll oder gesperrt.
  }
}

export function clearStoredMailbox() {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(storageKey);
  } catch {
    // Der Zwischenspeicher ist gesperrt.
  }
}
