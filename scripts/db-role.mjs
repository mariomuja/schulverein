export function roleFromDatabaseUrl(url) {
  if (!url) return null;
  try {
    return decodeURIComponent(new URL(url).username);
  } catch {
    return null;
  }
}
