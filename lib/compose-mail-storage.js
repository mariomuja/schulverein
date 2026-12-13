const composeKey = 'sv-compose-request';

export function storeComposeRequest(to) {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(
    composeKey,
    JSON.stringify({ to: String(to ?? '').trim(), at: Date.now() })
  );
}

export function takeComposeRequest() {
  if (typeof sessionStorage === 'undefined') return null;
  const raw = sessionStorage.getItem(composeKey);
  sessionStorage.removeItem(composeKey);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (Date.now() - Number(parsed.at) > 10 * 60 * 1000) return null;
    return { to: String(parsed.to ?? '').trim() };
  } catch {
    return null;
  }
}
