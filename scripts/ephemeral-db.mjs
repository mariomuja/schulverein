// The join integration tests write rows. They run only when CI points them at
// the throwaway Postgres on localhost, never at a remote production URL.
export function ephemeralDatabase() {
  if (process.env.SCHULVEREIN_INTEGRATION !== '1') return false;
  try {
    const url = new URL(process.env.DATABASE_URL ?? '');
    return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}
