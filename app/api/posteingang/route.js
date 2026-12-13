import { inboxAuthorized, readInbox } from '../../../lib/inbox.mjs';

export const dynamic = 'force-dynamic';

function missing() {
  return new Response(null, {
    status: 404,
    headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

export async function GET(request) {
  if (!inboxAuthorized(request.headers.get('authorization'))) return missing();
  const loaded = await readInbox(20);
  return Response.json(loaded, {
    headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

export function POST() {
  return missing();
}

export function PUT() {
  return missing();
}

export function PATCH() {
  return missing();
}

export function DELETE() {
  return missing();
}

export function HEAD() {
  return missing();
}

export function OPTIONS() {
  return missing();
}
