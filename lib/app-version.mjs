export function appVersion() {
  const published = String(process.env.NEXT_PUBLIC_APP_VERSION ?? '').trim();
  const commit = String(process.env.VERCEL_GIT_COMMIT_SHA ?? '').trim();
  return published || commit || 'local';
}
